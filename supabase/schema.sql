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

-- Fitathlon waiting rooms, match aggregates, and chat. Client access goes through
-- the membership-checked function so start, readiness and scoring update atomically.
create table if not exists public.fitathlon_lobbies (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  leader_id uuid not null,
  state jsonb not null
);

create table if not exists public.fitathlon_messages (
  id bigint generated always as identity primary key,
  lobby_id uuid not null references public.fitathlon_lobbies(id) on delete cascade,
  sender_id uuid not null,
  body text not null check (char_length(body) between 1 and 240),
  system boolean not null default false,
  sent_at bigint not null
);

create index if not exists fitathlon_messages_recent on public.fitathlon_messages(lobby_id, id desc);
alter table public.fitathlon_lobbies enable row level security;
alter table public.fitathlon_messages enable row level security;
revoke insert, update, delete on public.fitathlon_lobbies, public.fitathlon_messages from anon, authenticated;
revoke select on public.fitathlon_lobbies, public.fitathlon_messages from anon;
grant select on public.fitathlon_lobbies, public.fitathlon_messages to authenticated;

drop policy if exists "Fitathlon members see their lobby" on public.fitathlon_lobbies;
create policy "Fitathlon members see their lobby" on public.fitathlon_lobbies for select to authenticated
  using (exists (select 1 from jsonb_array_elements(state->'participants') as member
    where member->>'id' = (select auth.uid())::text and not coalesce((member->>'left')::boolean, false)));

drop policy if exists "Fitathlon members see lobby chat" on public.fitathlon_messages;
create policy "Fitathlon members see lobby chat" on public.fitathlon_messages for select to authenticated
  using (exists (select 1 from public.fitathlon_lobbies l where l.id = lobby_id));

create or replace function public.fitathlon_lobby_action(p_action text, p_code text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  room public.fitathlon_lobbies%rowtype;
  now_ms bigint;
  info jsonb;
  rules jsonb := p_payload->'rules';
  profile jsonb;
  member_count integer;
  roster jsonb;
  player jsonb;
  player_index integer;
  player_name text;
  actor_name text;
  value_map jsonb;
  score_key text;
  score_value numeric;
  log_count integer;
  notice_text text;
  chat jsonb;
  session_length bigint;
  is_system boolean := true;
begin
  if caller is null then raise exception 'Sign in to play Fitathlon.'; end if;
  if p_action is null or p_action not in ('create', 'join', 'read', 'ready', 'edit', 'start', 'leave', 'chat', 'lock') then
    raise exception 'Unknown lobby action.';
  end if;
  if coalesce(octet_length(p_payload::text), 0) > 9000 then raise exception 'Lobby update is too large.'; end if;

  if p_action in ('create', 'edit') then
    if jsonb_typeof(rules) is distinct from 'object' or coalesce(rules->>'size', '') !~ '^[2-8]$'
       or coalesce(rules->>'mode', '') not in ('ffa', 'teams')
       or coalesce(rules->>'window', '') not in ('session', 'today', 'clash', 'cup')
       or coalesce(rules->>'scoring', '') not in ('dots', 'open')
       or coalesce(rules->>'powerFormat', '') not in ('big3', 'olympic', 'single')
       or coalesce(rules->>'singleLift', '') not in ('squat','bench','deadlift','snatch','cleanJerk')
       or coalesce(rules->>'volumeEquipment', '') not in ('all','free')
       or coalesce(rules->'events', 'null'::jsonb) not in
         ('["power"]'::jsonb, '["volume"]'::jsonb, '["stamina"]'::jsonb, '["power","volume","stamina"]'::jsonb)
       or not (case rules->>'format' when 'duel' then rules->>'size' = '2' and rules->>'mode' = 'ffa'
         when 'pairs' then rules->>'size' = '4' when 'trios' then rules->>'size' = '6'
         when 'group' then rules->>'mode' = 'ffa' or rules->>'size' in ('4', '6', '8') else false end)
    then raise exception 'Invalid Fitathlon rules.'; end if;
  end if;

  if p_action in ('create', 'join', 'read', 'ready', 'start') and jsonb_typeof(p_payload->'profile') = 'object' then
    profile := p_payload->'profile';
    player_name := coalesce(nullif(left(btrim(profile->>'name'), 24), ''), 'Trainer');
    profile := jsonb_build_object(
      'id', caller, 'name', player_name, 'appearance', profile->'appearance', 'party', profile->'party',
      'bodyweightKg', case when coalesce(profile->>'bodyweightKg', '') ~ '^[0-9]{1,3}(\.[0-9]+)?$'
        then case when (profile->>'bodyweightKg')::numeric between 29.93709642 and 250 then profile->'bodyweightKg' end end,
      'dotsDivision', case when profile->>'dotsDivision' = 'women' then 'women' else 'men' end,
      'wins', profile->'wins', 'streak', profile->'streak', 'crownUntil', profile->'crownUntil', 'certificates', profile->'certificates');
  end if;

  if p_action = 'create' then
    if profile is null then raise exception 'A Trainer profile is required.'; end if;
    now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
    info := jsonb_build_object('status', 'waiting', 'createdAt', now_ms, 'rules', rules,
      'participants', jsonb_build_array(profile || '{"ready":false}'::jsonb));
    insert into public.fitathlon_lobbies (code, leader_id, state)
      values ('FT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), caller, info) returning * into room;
    notice_text := player_name || ' joined the lobby!';
  else
    select * into room from public.fitathlon_lobbies l where l.code = upper(trim(p_code)) for update;
    if not found then raise exception 'That lobby code was not found.'; end if;
    now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
    info := room.state;
    roster := info->'participants';
    select item, (ordinality - 1)::integer into player, player_index
      from jsonb_array_elements(roster) with ordinality as seat(item, ordinality)
      where item->>'id' = caller::text and not coalesce((item->>'left')::boolean, false);

    if p_action = 'join' and player is null then
      if info->>'status' <> 'waiting' then raise exception 'This match already started.'; end if;
      if jsonb_array_length(roster) >= (info->'rules'->>'size')::integer then raise exception 'This lobby is full.'; end if;
      if profile is null then raise exception 'A Trainer profile is required.'; end if;
      roster := roster || jsonb_build_array(profile || '{"ready":false}'::jsonb);
      notice_text := player_name || ' joined the lobby!';
    elsif player is null then
      return jsonb_build_object('left', true);
    else
      actor_name := player->>'name';
      if info->>'status' = 'active' and now_ms >= (info->>'endsAt')::bigint then
        info := info || jsonb_build_object('status', 'finished', 'finishedAt', info->'endsAt');
      end if;

      if info->>'status' = 'waiting' and profile is not null then
        player := player || profile;
        actor_name := player->>'name';
        roster := jsonb_set(roster, array[player_index::text], player);
      end if;

      case p_action
      when 'ready' then
        if info->>'status' <> 'waiting' then raise exception 'The match already started.'; end if;
        player := player || jsonb_build_object('ready', not coalesce((player->>'ready')::boolean, false));
        roster := jsonb_set(roster, array[player_index::text], player);
        notice_text := actor_name || case when (player->>'ready')::boolean then ' is ready.' else ' is no longer ready.' end;
      when 'edit' then
        if room.leader_id <> caller or info->>'status' <> 'waiting' then raise exception 'Only the Lobby Leader can edit waiting room rules.'; end if;
        if jsonb_array_length(roster) > (rules->>'size')::integer then raise exception 'The format needs room for everyone already in the lobby.'; end if;
        info := jsonb_set(info, '{rules}', rules);
        select jsonb_agg(item || '{"ready":false}'::jsonb order by ordinality) into roster
          from jsonb_array_elements(roster) with ordinality as seat(item, ordinality);
        notice_text := 'Lobby rules updated.';
      when 'start' then
        if room.leader_id <> caller or info->>'status' <> 'waiting' then raise exception 'Only the Lobby Leader can start a waiting match.'; end if;
        rules := info->'rules';
        member_count := jsonb_array_length(roster);
        if member_count < 2 then raise exception 'Waiting for at least 1 other player to join...'; end if;
        if rules->>'mode' = 'teams' and member_count % 2 <> 0 then raise exception 'Teams need an even number of players.'; end if;
        if p_payload->'confirm' is distinct from 'true'::jsonb
          and exists (select 1 from jsonb_array_elements(roster) item where item->'ready' is distinct from 'true'::jsonb)
        then raise exception 'Wait for everyone to be ready or confirm the roster.'; end if;
        if (rules->'events' ? 'power' or (rules->'events' ? 'volume' and rules->>'scoring' = 'dots'))
          and exists (select 1 from jsonb_array_elements(roster) item where item->>'bodyweightKg' is null)
        then raise exception 'Each player needs a weigh-in before this match can start.'; end if;
        session_length := case rules->>'window' when 'session' then 3 when 'today' then 24 when 'clash' then 72 else 168 end;
        info := info || jsonb_build_object('status', 'active', 'startedAt', now_ms, 'endsAt', now_ms + session_length * 3600000);
        notice_text := 'Match started!';
      when 'leave' then
        if info->>'status' = 'waiting' then
          roster := roster - player_index;
          if jsonb_array_length(roster) = 0 then
            delete from public.fitathlon_lobbies where id = room.id;
            return jsonb_build_object('left', true);
          end if;
          if room.leader_id = caller then room.leader_id := (roster->0->>'id')::uuid; end if;
        else
          roster := jsonb_set(roster, array[player_index::text], player || jsonb_build_object('left', true, 'lockedAt', now_ms));
        end if;
        notice_text := actor_name || ' left the lobby.';
      when 'chat' then
        if info->>'status' = 'finished' then raise exception 'This match has ended.'; end if;
        notice_text := nullif(btrim(p_payload->>'message'), '');
        if notice_text is null or char_length(notice_text) > 240 then raise exception 'Enter a message from 1 to 240 characters.'; end if;
        is_system := false;
      else null;
      end case;

      if p_action in ('read', 'lock') and info->>'status' = 'active' and not (player ? 'lockedAt') then
        -- Accept aggregate values only for the current match generation. No notes or exercise rows are sent.
        if p_payload->>'startedAt' = info->>'startedAt' then
          value_map := coalesce(player->'values', '{}'::jsonb);
          foreach score_key in array array['power', 'volume', 'stamina'] loop
            if info->'rules'->'events' ? score_key then
              score_value := case when jsonb_typeof(p_payload->'values'->score_key) = 'number'
                then least(1000000, greatest(0, (p_payload->'values'->>score_key)::numeric)) else 0 end;
              value_map := value_map || jsonb_build_object(score_key, greatest(score_value, coalesce((value_map->>score_key)::numeric, 0)));
            end if;
          end loop;
          log_count := case when coalesce(p_payload->>'count', '') ~ '^[0-9]{1,4}$' then (p_payload->>'count')::integer else 0 end;
          if log_count > coalesce((player->>'logCount')::integer, 0) then
            notice_text := actor_name || ' logged a workout.';
            player := player || jsonb_build_object('logCount', log_count);
          end if;
          player := player || jsonb_build_object('values', value_map);
        end if;
        if p_action = 'lock' and info->'rules'->>'window' = 'session' then
          player := player || jsonb_build_object('lockedAt', now_ms);
          notice_text := concat_ws(' ', notice_text, actor_name || ' locked in their session.');
        end if;
        roster := jsonb_set(roster, array[player_index::text], player);
      end if;

      if info->>'status' = 'active' and info->'rules'->>'window' = 'session'
        and not exists (select 1 from jsonb_array_elements(roster) item where not (item ? 'lockedAt'))
      then info := info || jsonb_build_object('status', 'finished', 'finishedAt', now_ms); end if;
    end if;
    info := jsonb_set(info, '{participants}', roster);
    if room.state is distinct from info or p_action = 'leave' then
      update public.fitathlon_lobbies l set state = info, leader_id = room.leader_id where l.id = room.id;
    end if;
  end if;

  if notice_text is not null then
    insert into public.fitathlon_messages (lobby_id, sender_id, body, system, sent_at)
      values (room.id, caller, notice_text, is_system, now_ms);
  end if;
  if p_action = 'leave' then return jsonb_build_object('left', true); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'senderId', sender_id, 'text', body, 'system', system, 'at', sent_at)
    order by id), '[]'::jsonb) into chat
    from (select * from public.fitathlon_messages m where m.lobby_id = room.id order by id desc limit 80) recent;
  return info || jsonb_build_object('id', room.id, 'code', room.code, 'leaderId', room.leader_id, 'messages', chat);
end;
$$;

revoke execute on function public.fitathlon_lobby_action(text, text, jsonb) from public, anon;
grant execute on function public.fitathlon_lobby_action(text, text, jsonb) to authenticated;
