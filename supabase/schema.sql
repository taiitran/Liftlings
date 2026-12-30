-- Liftlings Phase 5 — Optional MMORPG & Cloud Save Schema (PostgreSQL / Supabase)
-- Security rules:
--   • Never expose the Supabase service_role key in the client.
--   • Private saves (cloud_saves) are strictly readable & writable by auth.uid() = user_id.
--   • Raid Strike damage is hardcoded server-side (flat 100 HP per unique visit)
--     to enforce anti-burnout parity across Full, Short, Frontier, and Custom sessions.
--   • Run this script inside the Supabase SQL Editor on a fresh project.

-- 1. Public-to-authenticated Trainer Profiles (shown in Grove Plaza Trainer Cards)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  trainer_name text not null default 'Trainer' check (char_length(trainer_name) between 1 and 24),
  trainer_rank text not null default 'Rookie' check (char_length(trainer_rank) between 1 and 32),
  plaza_title text not null default 'Newcomer' check (char_length(plaza_title) between 1 and 32),
  lead_species_id text not null default 'mossby' check (char_length(lead_species_id) between 1 and 32),
  lead_stage smallint not null default 0 check (lead_stage between 0 and 2),
  lead_variant text not null default 'default' check (char_length(lead_variant) between 1 and 24),
  badge_count integer not null default 0 check (badge_count >= 0),
  total_visits integer not null default 0 check (total_visits >= 0),
  active_region_id text not null default 'back-to-bodybuilding-v1' check (char_length(active_region_id) between 1 and 64),
  updated_at timestamptz not null default now()
);

-- Phase 6D.1. Existing profiles and clients may omit both fields.
alter table public.profiles
  add column if not exists appearance jsonb,
  add column if not exists partner_accessory text;

-- Phase 6F.2. Rolling 7-day public training snapshot (no raw exercise logs).
alter table public.profiles
  add column if not exists training_snapshot jsonb;

alter table public.profiles enable row level security;

drop policy if exists "Authenticated users can read Plaza profiles" on public.profiles;
create policy "Authenticated users can read Plaza profiles"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own profile" on public.profiles;
create policy "Users delete own profile"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2. Strictly Private Cloud Saves (mirrors liftlings.v1 JSON)
create table if not exists public.cloud_saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  schema_version integer not null default 5 check (schema_version >= 1),
  save_json jsonb not null,
  updated_at timestamptz not null default now()
);


alter table public.cloud_saves enable row level security;

drop policy if exists "Owner reads own cloud save" on public.cloud_saves;
create policy "Owner reads own cloud save"
  on public.cloud_saves for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Owner inserts own cloud save" on public.cloud_saves;
create policy "Owner inserts own cloud save"
  on public.cloud_saves for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Owner updates own cloud save" on public.cloud_saves;
create policy "Owner updates own cloud save"
  on public.cloud_saves for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner deletes own cloud save" on public.cloud_saves;
create policy "Owner deletes own cloud save"
  on public.cloud_saves for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3. Weekly Co-op World Boss State (shared across the Guild)
create table if not exists public.world_boss_weeks (
  week_key text primary key check (week_key ~ '^\d{4}-W\d{2}$'),
  boss_id text not null check (char_length(boss_id) between 1 and 40),
  boss_name text not null check (char_length(boss_name) between 1 and 48),
  boss_type text not null check (boss_type in ('Leaf', 'Fire', 'Water', 'Stone', 'Gale', 'Glow')),
  max_hp integer not null default 1200 check (max_hp > 0),
  current_hp integer not null default 1200 check (current_hp >= 0),
  defeats integer not null default 0 check (defeats >= 0),
  updated_at timestamptz not null default now()
);

alter table public.world_boss_weeks enable row level security;

drop policy if exists "Authenticated users can read world boss weeks" on public.world_boss_weeks;
create policy "Authenticated users can read world boss weeks"
  on public.world_boss_weeks for select
  to authenticated
  using (true);

-- Direct client inserts/updates are intentionally omitted; mutations go through record_raid_strike RPC.

-- 4. World Boss Strikes Log (idempotent per user + week + visit_fingerprint)
create table if not exists public.world_boss_strikes (
  id bigint generated always as identity primary key,
  week_key text not null references public.world_boss_weeks (week_key) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  visit_fingerprint text not null check (char_length(visit_fingerprint) between 4 and 120),
  trainer_name text not null default 'Trainer' check (char_length(trainer_name) between 1 and 24),
  damage integer not null default 100 check (damage = 100),
  created_at timestamptz not null default now(),
  constraint world_boss_strikes_unique_visit unique (week_key, user_id, visit_fingerprint)
);

create index if not exists world_boss_strikes_week_created_idx
  on public.world_boss_strikes (week_key, created_at desc);

alter table public.world_boss_strikes enable row level security;

drop policy if exists "Authenticated users can read guild strikes" on public.world_boss_strikes;
create policy "Authenticated users can read guild strikes"
  on public.world_boss_strikes for select
  to authenticated
  using (true);

-- 5. Shared updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists cloud_saves_set_updated_at on public.cloud_saves;
create trigger cloud_saves_set_updated_at
  before update on public.cloud_saves
  for each row execute function public.set_updated_at();

-- 6. Atomic, Idempotent Raid Strike RPC
-- Always applies fixed FLAT 100 damage per unique workout visit (Full, Short, Frontier, or Custom).
create or replace function public.record_raid_strike(
  p_week_key text,
  p_visit_fingerprint text,
  p_trainer_name text default 'Trainer'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_flat_damage constant integer := 100;
  v_default_hp constant integer := 1200;
  v_clean_name text;
  v_iso_week integer;
  v_boss_idx integer;
  v_boss_id text;
  v_boss_name text;
  v_boss_type text;
  v_inserted_id bigint;
  v_boss public.world_boss_weeks%rowtype;
  v_defeated boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_week_key is null or p_week_key !~ '^\d{4}-W\d{2}$' then
    raise exception 'Invalid week_key format';
  end if;

  if p_visit_fingerprint is null or char_length(trim(p_visit_fingerprint)) < 4 or char_length(trim(p_visit_fingerprint)) > 120 then
    raise exception 'Invalid visit_fingerprint';
  end if;

  v_clean_name := coalesce(nullif(left(trim(regexp_replace(coalesce(p_trainer_name, ''), '\s+', ' ', 'g')), 24), ''), 'Trainer');

  -- Deterministic weekly Titan matching src/data/raids.js
  v_iso_week := cast(substring(p_week_key from 7 for 2) as integer) + (cast(substring(p_week_key from 1 for 4) as integer) * 53);
  v_boss_idx := abs(v_iso_week) % 6;

  case v_boss_idx
    when 0 then v_boss_id := 'mossback-colossus'; v_boss_name := 'Mossback Colossus'; v_boss_type := 'Leaf';
    when 1 then v_boss_id := 'cinderhorn-titan'; v_boss_name := 'Cinderhorn Titan'; v_boss_type := 'Fire';
    when 2 then v_boss_id := 'tidecrest-leviathan'; v_boss_name := 'Tidecrest Leviathan'; v_boss_type := 'Water';
    when 3 then v_boss_id := 'orchard-golem'; v_boss_name := 'Orchard Golem'; v_boss_type := 'Stone';
    when 4 then v_boss_id := 'tempest-roc'; v_boss_name := 'Tempest Roc'; v_boss_type := 'Gale';
    else        v_boss_id := 'astral-monarch'; v_boss_name := 'Astral Monarch'; v_boss_type := 'Glow';
  end case;

  insert into public.world_boss_weeks (week_key, boss_id, boss_name, boss_type, max_hp, current_hp, defeats)
  values (p_week_key, v_boss_id, v_boss_name, v_boss_type, v_default_hp, v_default_hp, 0)
  on conflict (week_key) do nothing;

  insert into public.world_boss_strikes (week_key, user_id, visit_fingerprint, trainer_name, damage)
  values (p_week_key, v_uid, trim(p_visit_fingerprint), v_clean_name, v_flat_damage)
  on conflict (week_key, user_id, visit_fingerprint) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is null then
    select * into v_boss from public.world_boss_weeks where week_key = p_week_key;
    return jsonb_build_object(
      'applied', false,
      'duplicate', true,
      'damage', 0,
      'defeated', false,
      'boss', to_jsonb(v_boss)
    );
  end if;

  update public.world_boss_weeks
  set
    defeats = case when current_hp - v_flat_damage <= 0 then defeats + 1 else defeats end,
    current_hp = case when current_hp - v_flat_damage <= 0 then max_hp else current_hp - v_flat_damage end,
    updated_at = now()
  where week_key = p_week_key
  returning * into v_boss;

  v_defeated := (v_boss.current_hp = v_boss.max_hp and v_boss.defeats > 0);

  return jsonb_build_object(
    'applied', true,
    'duplicate', false,
    'damage', v_flat_damage,
    'defeated', v_defeated,
    'strike_id', v_inserted_id,
    'boss', to_jsonb(v_boss)
  );
end;
$$;

revoke all on function public.record_raid_strike(text, text, text) from public;
grant execute on function public.record_raid_strike(text, text, text) to authenticated;

-- Table-level grants required for PostgREST (Row Level Security still enforces per-user access)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cloud_saves TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;
GRANT SELECT ON TABLE public.world_boss_weeks, public.world_boss_strikes TO anon, authenticated;
