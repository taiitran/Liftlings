# Liftlings — Master Project Rules & Vision

Keep the app playable on every commit. Push or deploy only with explicit permission. Verify changes with automated tests and mobile and desktop browser checks.

Liftlings is a mobile-first, interactive pixel-art creature-collecting RPG & cozy MMORPG powered by real-world workouts. It plays like a classic trainer-and-badge video game (explorable 2D world, rival & badge circuit, 4-creature squad, rest-day tactical trials, and multiplayer hub) backed by a flexible workout logger with premade programs, focus-based quick workouts, and a custom program builder.

## 1. Core Design Pillars (Non-Negotiable)
- **Original IP Only:** All creatures, NPCs, regions, badges, UI, and audio must be 100% original. Never copy franchise artwork, characters, layouts, battle menus, or catching mechanics.
- **Anti-Burnout Fitness Rules:**
  - Full visits, Short visits (1 working set of the first 3 lifts), Focus Quick-Picks, and Custom Program sessions all earn **equal** core progression (`+100 XP` / `+1 Level` per unique visit, plus equal Raid Strike power).
  - Never tie XP, evolutions, or badges to heavier weights, extra sets, or unbroken streaks. Never decay levels or punish missed visits.
  - Preserve rest-day guidance, warm-up tips, exercise swapping, and reflections. Rest days remain fun via overworld exploration, camp decor, NPC dialogue, and tactical trials (rewarding Hearts, Stickers, Cosmetics, and Lore—never workout XP).
- **Save Safety:** Preserve full compatibility with the `liftlings.v1` localStorage save format. Any schema change requires a versioned migration (`schemaVersion`), rollback safety, and automated fixture tests. Never commit real workout logs, personal backups, or secrets.
- **Mobile-First & Accessible:** Large touch targets, opt-in Web Audio, tap + keyboard (WASD/Arrows) controls, and `prefers-reduced-motion` support. Keep the app playable at the end of every phase.

## 2. Multi-Region Trainer & Badge Journey (Replayable Story)
- **Formula:** `1 Workout Program = 1 Playable Region`.
  - **Region 1 — The Verdant Archipelago** (`back-to-bodybuilding-v1`, 6 weeks): Daisy Lake (*Dewdrop Badge*, Master Lin), Bramble Pass (*Briar Badge*, Master Rowan), Sunpool (*Sunburst Badge*, Master Sol), Stonefruit Hill (*Orchard Badge*, Master Bould), Cloudberry Wood (*Canopy Badge*, Master Fern), Starlit Shore (*Starlight Badge*, Champion Mira).
  - **Additional Premade Regions:** Support pluggable Plan Cartridges (e.g., *Cinderforge Peaks* Push/Pull/Legs, *Gale Coast* Upper/Lower, *Timber Trail* Bodyweight/Travel).
  - **Custom Regions:** Player-created workout programs auto-generate their own Region Name, weekly Dojo milestones, and Badge Case.
  - **Master Circuits (Replayability):** Replaying any cleared Region keeps all levels, creatures, and history while upgrading Badge borders (*Bronze -> Silver -> Gold -> Starlight*) and unlocking rare color variants.
  - **The Wild Frontier:** Standalone Focus Quick-Pick workouts earn standard XP, Frontier Stamps, and Raid Strikes without disrupting an active Region.
- **Persistent Hub & Recurring Rival:**
  - **Grove Camp** is the player's permanent home base; cleared Regions add trophy landmarks and new tabs to the interactive **Trainer Card & Badge Case**.
  - **Rival Koa** starts Region 1 overtraining and chasing heavy numbers, learns steady pacing from the player, and returns in future Regions and Master Circuits as a sparring partner.

## 3. Workout Database, Focus Quick-Picks & Custom Builder
- **Plan Cartridge Schema:** Every workout program (premade or custom) follows one unified JSON schema (`id`, `title`, `regionName`, `theme`, `weightUnit`, `weeklyGoal`, `shortVersion`, `weeks[]`, `badges[]`). `dist/plan.js` (or `src/data/plans/verdant-archipelago.js` post-migration) remains the canonical Region 1 cartridge.
- **Local Exercise Database:** Bundle a clean, offline-ready JSON exercise library (seeded/curated from public-domain data) tagged by `primaryMuscle`, `secondaryMuscles`, `equipment`, `pattern` (push/pull/hinge/squat/carry/core), and `swapTags` for instant search and smart lift swaps.
- **Focus Quick-Pick Library:** Provide ready-to-run single workouts filterable by goal/muscle focus (*Full Body*, *Push*, *Pull*, *Legs & Glutes*, *Arms & Delts*, *Core & Mobility*, *Home/Bodyweight*) and length (*Full* or *Short*).
- **Custom Program Builder:** Let players create, edit, duplicate, and export/import custom multi-week or rotating workout programs by selecting exercises from the database or entering custom movements.

## 4. Creatures & Gameplay Loop
- **Starter Lines:** Leaf (`Mossby -> Mossbell -> Grovecrest`), Fire (`Cinder -> Flintuff -> Solram`), Water (`Ripplet -> Tideroll -> Oceara`). Evolutions at Lv. 5 and Lv. 11.
- **Wild Liftlings & Party:** Each Region has original recruitable wild Liftlings. Players build a **4-slot Party** and can switch their **Lead Partner** (walks behind the Trainer in the overworld and cheers in the Training Hall).
- **Workout Loop:** Workout A clears the island trail (story/Rival Koa encounter & wild Liftling route); Workout B unlocks that week's Dojo Master battle to earn the Badge. Optional Workout C unlocks bonus spars/cosmetics without locking badges or evolutions.
- **Turn-Based Monster Combat & Move Bench:** Follow `docs/CREATURES.md` — 6-type effectiveness chart (`Leaf`/`Fire`/`Water`/`Stone`/`Gale`/`Glow`) with STAB, 6 scaled stats (`HP`/`ATK`/`DEF`/`SP.ATK`/`SP.DEF`/`SPD`), signature passive Abilities, 4-move active movesets, level-up move learning prompts, and a Move Bench at Grove Camp to freely add, remove, or swap unlocked moves. Rest-day Arena spars earn Hearts, Move Manuals, Stickers, and Cosmetics (never workout XP).

## 5. Phased Roadmap
Work in small, reviewable phases. Do not skip ahead or push/deploy without explicit permission:
- **Phase 0 (Baseline & Design Docs):** Convert `dist/20.jpg`–`22.jpg` to clean transparent PNGs (`20.png`–`22.png`), fix edit validation, multi-tab storage safety, and Stage 2 XP bar; author `docs/STORY.md`, `docs/CREATURES.md`, and `docs/WORKOUT_DB.md`.
- **Phase 1 (Workout Database, Focus Quick-Picks & Custom Builder):** Upgrade to modular Vite app (preserving `liftlings.v1` migration + validated JSON backup/restore), bundle the searchable Exercise Database, add Premade Regions, Focus Quick-Picks, and the Custom Region Builder.
- **Phase 2 (Interactive 2D Overworld, Story & Badge Case):** Build the walkable pixel overworld (Grove Camp + Island Dojos, Trainer + follower Liftling), NPC/Rival Koa dialogue, interactive Trainer Card & Badge Case, and RPG Training Hall.
- **Phase 3 (Expanded Roster, Party, Camp Decor & Rest-Day Trials):** Add regional wild Liftlings, 4-slot Party manager, Heart-purchased Camp Decorations, and turn-based Shrine Trials + Journal Stickers.
- **Phase 4 (Offline PWA):** Add icons, manifest, and safe Service Worker offline caching that never interrupts an active workout.
- **Phase 5 (MMORPG Layer):** Add optional cloud accounts + Postgres saves + Supabase Realtime **Grove Plaza** (live wandering Trainers, Trainer Card inspection, emotes) and weekly **Co-op World Bosses**.

## 6. Engineering & Verification Loop
- Keep detailed lore, creature tables, and schemas inside `docs/` alongside these project rules.
- After every phase, run automated tests (`node test.cjs` or `npm test`) and verify mobile (`360px`, `390px`) and desktop (`1440px`) viewports in Antigravity's built-in browser. Report exact commands run, results, and any untested environments.

## 7. Human sprites and creator

- Author original Liftlings sprites as explicit 32×32 ASCII pixel matrices in `scripts/human/`. Run `node scripts/build_hgss_style_sprites.mjs` to build transparent indexed PNGs under `public/sprites/human/` and compile exact runtime token indices into `src/data/humanLayers.json`. Compose the generated indices directly and write RGBA with `putImageData()` to avoid canvas readbacks. Keep the silhouette centered around x=16 and the feet on rows 29–30. Use Front, Back and Left art with `idle`, `stepL` and `stepR` poses. Mirror Left for Right. The world and creator render the native grid with nearest-neighbor integer scaling.
- Each material token has its own indexed RGB key. Recolor only the selected group in `src/world/doll.js`. `Ssd` is Skin, `Ee` is Eyes, `Hhm` is Hair, `Ttu` is Shirt, `Ppq` is Pants and `Aav` is Acc. Color. Keep `K` outlines, `W` highlights and `Ll` leather fixed. Palette isolation applies even when two controls use the same display color.
- Boys have Short Spikes, Side Part and Buzz Cut. Girls have Long Straight, Bob and Ponytail. A gender toggle switches the body, hair pool and outfit art and labels together. Keep Wardrobe gear IDs and unlocks stable. Save schema v10 maps older hair IDs into the selected gender’s pool and uses Accent Color for legacy saves that have no Shirt Color. Apply the same appearance normalization to Supabase Plaza profiles and Presence.
- Keep the creator’s Eyes, Hair, Shirt, Pants and Acc. Color swatches in five aligned rows. The Rival’s Style control selects Sprinter, Powerhouse or Dojo Monk and stores the corresponding archetype. Remove the separate Archetype dropdown. Put Koa, Milo, Sable and Maya in one four-column row directly below the full-width Rival name input.
- Draw Bandage on Front and Left only. Keep the Right and Back faces clear. Keep Partner accessories on the `paintPartner` path.
- Draw Professor Tansy, Dojo Master and Captain from the same native grid as the Trainer and Rival. While adjacent or in conversation, point every human NPC from its tile toward the player’s tile. A player east of the NPC yields Right, west yields Left, south yields Down and north yields Up.
- For sprite changes, render a temporary 4× nearest-neighbor browser contact sheet covering both Trainers, every cut, both versions of each Rival style, the three NPCs, and palette swaps in all four directions. Inspect it and remove the temporary preview. Run `npm test` and `npm run build`, and verify the creator and overworld at mobile and desktop sizes.

<!-- agy-fast:swarm-cli:start -->
## agy-fast Worker CLI (only when `mcp_agy-fast_fast_*` tools are absent)
If `mcp_agy-fast_fast_*` MCP tools are NOT mounted (e.g., Swarm workers / subagents), batch multi-op calls via `run_command` instead of serial `rg`/`find`/multi-`edit_file` turns (keep parallel `read_file` for `<=3` known-small files or known line ranges):
- `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli search --path <dir> --text "foo" --git "status --short"` (per-query modifiers precede each query)
- `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli outline --skeleton a.ts b.ts` (before reading `>800`-line or `>=3` unknown files)
- `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli slice a.ts:1-60 b.ts::Sym` | `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli edit --best-effort --stdin` (omit `startLine`/`endLine` on unique blocks) | `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli check --compact "c1" "c2"`
If `mcp_agy-fast_fast_*` IS mounted, follow plugin rules instead (`node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli --help` for full flags).
<!-- agy-fast:swarm-cli:end -->
