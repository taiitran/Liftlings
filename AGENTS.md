# Liftlings — Master Project Rules & Architecture

Keep the app playable on every commit. Push or deploy only with explicit permission. Verify changes with automated tests and mobile/desktop browser checks.

Liftlings is a full-screen, mobile-first pixel-art monster RPG & real-world gym tracker structured around a walkable **3-Wing Spawn Hub**: **Workout Lab** (real training programs & logging), **Story Mode** (Gen-1–inspired *Road to Mr. Olympia* campaign catching & battling "Exercise" creatures across 8 fitness gyms), and **Multiplayer Plaza** (**Fitathlon** workout PvP + **1v1/2v2 Creature Versus**).

## 1. Active Roadmap & Reuse Discipline
- **Full Product Roadmap:** Read [PROJECT.md](PROJECT.md) for the complete 3-Wing Hub design, Story Mode gym/certificate progression, 100-creature Dex plan, and Fitathlon rules before starting any new milestone.
- **Current Milestone:** **Milestone 3 — Road to Mr. Olympia Story Mode** (8 Fitness Types, 8 Gyms → Certificates → Wardrobe gear unlocks, Rival showdown, Mr. Olympia Champion, 100-creature Dex schema).
- **Upcoming Milestones:**
  - **Milestone 4:** Multiplayer Creature Versus (1v1 Singles & 2v2 Doubles using Story-collected squads).
  - **Milestone 5:** 100-Creature Dex Expansion, custom Exercise sprite swap via `manifest.json`, and production merge to `main`.
- **Reuse First (Mandatory):** Always inspect `src/` before writing code. Wrap, extend, and rewire existing modules (`src/world/doll.js`, `src/world/partnerArt.js`, `src/battle/`, `src/training/workoutLog.js`, `src/training/versusPower.js`, `src/ui/colosseum.js`, `src/ui/devMode.js`, `src/net/sync.js`) instead of rewriting working features.

## 2. Core Design Pillars (Non-Negotiable)
- **Original IP Only:** All creatures, NPCs, gyms, badges/certificates, UI assets, and audio must remain original (Tuxemon sprites in `public/sprites/liftlings/` are strictly temporary CC BY-SA placeholders decoupled via `manifest.json`). Never copy copyrighted franchise artwork or characters.
- **Clear Mode Separation:**
  - **Workout Lab:** Fast, practical gym tracker supporting preset/custom programs, weighted lifts (`Sets × Reps × Weight`), bodyweight/cardio logging, and anti-cheat sanity caps.
  - **Story Mode (Rest-Day & Cardio Friendly):** Standalone RPG campaign playable anytime without punishing missed workout days or decaying levels. Existing Region 1 data/starters stay intact and playable until Milestone 3 migrates them into the 8-Gym *Road to Mr. Olympia* circuit.
  - **Multiplayer Plaza (Fitathlon & Creature PvP):** Fitathlon explicitly rewards real workouts, weight lifted, total volume, and cardio across customizable rulesets (with an optional *Relative PR* fair-play toggle alongside *Open Weight*).
- **Save Safety (`liftlings.v1`):** Preserve 100% backward compatibility with `liftlings.v1` (currently `schemaVersion: 17`) and Supabase cloud sync. Every schema addition requires a versioned migration, cloud merge handling, and automated fixture tests. Never commit real workout logs, personal backups, or secrets.
- **Full-Screen, Mobile-First & Zero Canvas Readbacks:** Design for edge-to-edge full-screen play (`100dvw × 100dvh`, safe-area aware, `imageSmoothingEnabled = false`), large touch targets, `prefers-reduced-motion` support, and **ZERO runtime `ctx.getImageData()` calls** anywhere in the codebase (keeps Brave Shields canvas farbling safe).

## 3. Engineering & Verification Loop
- Keep detailed game design, lore, and milestone checklists in `PROJECT.md` and `docs/`; keep `AGENTS.md` focused on active rules and live architecture.
- After every change, run `npm test` and `npm run build` and verify zero errors. For UI/sprite changes, verify Desktop (`1440×900`), Mobile Landscape (`844×390`), and Mobile Portrait (`390×844`) viewports, and delete any temporary screenshots before finishing.

## 4. Human Sprites & Creator (Mana Seed Demo 2.0 — Phase 6D.1)
- **No AI-drawn or procedural human character art:** All human sprites (Trainer, Rival, Professor Tansy, Dojo Master, Captain) must be built from real, human-drawn **Mana Seed "Character Base" Free Demo 2.0** assets imported via `node scripts/import_mana_seed.mjs` (raw source `assets/mana-seed-raw/`, gitignored — never serve or copy raw files into `public/`). Never call `ctx.getImageData()` in `src/world/doll.js` or `src/data/humanSprites.js`.
- **Imported asset structure:** `scripts/import_mana_seed.mjs` crops `512×512` `char_a_p1/` sheets into compact `252×144` RGBA PNG strips (`36×36` cells, stand `col 0` + 6 walk frames `cols 1–6`, 4 directions `down=0, up=1, right=2, left=3`, `feetAnchor: { x: 18, y: 34 }`) under `public/sprites/mana-seed/`, bakes all Liftlings palette swaps offline, generates `public/sprites/mana-seed/manifest.json` + `src/data/manaSeedManifest.json`, and preserves attribution in `public/sprites/mana-seed/CREDITS.txt`.
- **Pure layered rendering:** `src/world/doll.js` sorts active layers by `zPos` and draws via `ctx.drawImage()` (`imageSmoothingEnabled = false`). Never horizontally mirror human directions and never cache incomplete composites; trigger redraws via `onDollLoad()`.
- **Color groups, UI & NPC facing:** Preserve all steppers (`Skin`, `Hair`, `Outfit`, `Hat`, `Face`, `Acc.`), color bars (`Eyes`, `Hair`, `Shirt`, `Pants`, `Acc. Color`), 5 Boy / 5 Girl cuts (`bg` + `fg` + `z=42` hair ties), split `top`/`bottom` outfits (never fusing feet), `Face` overlays at `z=45` (`liftlings.v1` migrates `bandage -> blush` and `round -> glasses`), `♂ Boy`/`♀ Girl` toggle, Rival chips (`Koa`, `Milo`, `Sable`, `Maya`), and `Style` (`Sprinter`, `Powerhouse`, `Dojo Monk`). Keep Professor Tansy, Dojo Master, and Captain on the same Mana Seed skeleton, facing the player tile on adjacent/dialogue interaction (`east -> right`, `west -> left`, `south -> down`, `north -> up`).

## 5. Creatures, Following Partner, Silhouettes & Evolution Cutscene (Phase 6D.2)
- **Swappable decoupled sprite pack:** Creature sprites live under `public/sprites/liftlings/` (`<id>_front.png`, `<id>_back.png`, `<id>_menu.png`, `<id>_silhouette.png`, `manifest.json`, `CREDITS.txt`), bundled via `src/data/liftlingsManifest.json` and `src/data/liftlingSprites.js`. Imported via `node scripts/import_liftlings_tuxemon.mjs` strictly as **swappable placeholders** (preserve `CREDITS.txt`). Keep species IDs, names, types, stats, movesets, and lore 100% decoupled from Tuxemon slugs so custom Exercise artwork drops in via PNGs + `manifest.json` with zero code rewrites.
- **Zero runtime readbacks & motion profiles:** Never call `ctx.getImageData()`. Offline-baked `<id>_silhouette.png` masks and `src/world/partnerArt.js` draw exclusively via `ctx.drawImage()` (`imageSmoothingEnabled = false`). Preserve per-species `motionProfile` (`bouncy`, `float`, `grounded`, `flutter`, `stride`), anchored `paintPartner` accessories, and `onLiftlingLoad()` redraw callbacks.
- **HGSS-style Following Partner:** `src/world/followerTrail.js` maintains a breadcrumb trail 1 tile behind the Trainer, snaps safely on spawn/teleport/leash overflow, renders in the same Y-sorted entity pass using full-body `_front.png` across all 4 directions (horizontally flipped for `right`, reserving `_back.png` strictly for battles — or `overworld` when supplied in `manifest.json`), responds to Interact with a turn-to-player hop + emote bubble + status line, and syncs live via `overworld.setPartner()`.
- **Spoiler-free `"???"` & evolution cutscene:** `liftlings.v1` tracks `discoveredSpecies`, `pendingEvolutions`, and per-creature `preventEvolution`. `src/ui/evolution.js` auto-plays `setup -> flash (or reduced-motion crossfade) -> reveal -> done` on threshold crossings unless `preventEvolution` is enabled, supports mid-evolution cancel (`Esc` / `B` / button), and persists pending evolutions across refreshes. Dialogue portraits stay centered on X/Y and advance/close cleanly on `Space` without re-triggering.

## 6. Reset Controls & Dev Mode QA Drawer
- **Reset & Save Data:** Preserve both guarded actions in Settings / Trainer Menu:
  - **Choose New Partner (Keep Trainer & Rival):** Resets starter slot, preserves Trainer, Rival, and Wardrobe unlocks, and opens Starter Selection.
  - **Full Reset (Start Over):** Clears `liftlings.v1`, `liftlings.cloudSync`, and `liftlings.recoveryUser`, resets store defaults, and returns to Guild Enrollment Step 1.
- **Dev Mode QA Drawer (`src/ui/devMode.js`, hidden by default):** Activate via `?dev=1`, `Ctrl/Cmd + Shift + D`, or the Settings toggle (`localhost` or 5-tap version label). Persists in `sessionStorage` (`liftlings.devMode`). Retain existing one-click QA tools (Levels, Evo Cutscene, `Prevent Evolution`, 36-species swap, Emote, `Discover All 36`/`Reset Discovery`, Wardrobe unlock, Map/Screen jumps, Dialogue tests, Battle QA, Colosseum QA, Training & Versus QA, Full Reset) and extend rather than replace when adding new Milestone QA controls.

## 7. PokéRogue-Style Battle Engine & Mobile HUD (Phase 6E)
- **Architecture:** `src/battle/stage.js` renders a crisp `480×270` (16:9, `imageSmoothingEnabled = false`) pixel-art battle canvas with 4 biome palettes (`grove`, `dojo`, `coast`, `shrine`), shadows, `motionProfile` idle motion, intro slide-in, lunge attacks, elemental particle bursts, hit shake/blink, single-fire faint drop/fade, recall/send-out switch animations, parabolic `Treat` befriend animation, and dash-out retreat animation. **Enemy** renders `<id>_front.png`; **Player** renders `<id>_back.png` (fallback `_front.png` only if missing). Zero `ctx.getImageData()`.
- **Strict sequential state machine & guards:** `src/battle/controller.js` enforces sequential individual turns (locking commands during resolution; KO skips counterattack) and explicit single-fire faint lifecycles (`'alive' -> 'fainting' -> 'fainted'`, always resetting to `'alive'` on switch-in/send-out). Guard full-HP heals, no-status cleansers, and `Treat` on Trainer/Colosseum battles without consuming items or wasting turns.
- **HUD & unified inputs:** `src/ui/battle.js` mounts `#battle-overlay` with angled dark-slate nameplates, party-slot pips (`.prb-dots`), red-bordered charcoal split command bar, dark sub-menus, keyboard parity (`Arrow`/`WASD`, `Space`/`Enter`/`Z` = `A`, `Escape`/`X`/`B` = `B`, `M` = `Menu`), and reusable translucent virtual gamepad controls (`D-Pad` + `A`/`B`/`Menu` + `Pad` toggle) across Desktop, Mobile Landscape (`844×390`), and Mobile Portrait (`390×844`).

## 8. Versus Colosseum & Existing Workout Tracker (Phase 6F / 6F.2)
- **Reusable Training & Versus Modules:**
  - `src/training/workoutLog.js` + `src/ui/workoutLogger.js`: Existing split/exercise/cardio logger (`Sets × Reps × Weight`, sanity caps: `1,500 lbs`/set, `100 reps`/set, `2` counted sessions/day, rolling 7-day summaries). **Extend these in place for Milestone 1's Workout Lab** (adding custom program CRUD + presets + history) rather than creating duplicate trackers.
  - `src/training/versusPower.js`: Rolling 7-day power/volume scaling (`Open Weight` vs. `Consistency League`, split bonuses, `PR Surge`, public Plaza snapshot builder).
  - `src/data/colosseum.js` + `src/ui/colosseum.js`: Multi-creature enemy switching (`enemy-sendout`), tabbed Colosseum Lobby (**Versus Players** Tale of the Tape + **5-Round Gauntlet**), Supabase `profiles` challenger fetching with offline Guild Challenger fallbacks.
- **Save & Supabase Schema:** `liftlings.v1` stores `colosseum`, `workoutLogs[]`, `trainingSnapshot`, and `versusRecords` with legacy migration and cloud merge. `supabase/schema.sql` and `src/net/sync.js` sync nullable `profiles.training_snapshot jsonb` (never syncing private raw workout notes/drafts publicly).

## 9. Milestone 1 Shell, Hub & Workout Lab

- Use only the top-layer contextual interaction pill for world prompts on every map. Show it at valid interaction spots and clear it on walk-away or menu open. Never draw static walk-over text plaques.
- Counter NPCs require permanently locked staff gates, strictly aligned eye-to-eye interaction tiles with no corner triggers, and RPG dialogue before any feature opens.

- `src/ui/gameShell.js` wraps the full-screen camera and reuses the battle pad for D-Pad and Joystick modes. The Pause Menu opens existing overlays. `src/world/maps.js` defines Spawn Hub entrances and Grove Camp's return gate. Legacy saves keep their saved zone. `public/landmark-variants.png` contains offline terrain palettes in map palette order (tree, pine, shrub columns) and raid shrine tints in the final row.
- Schema v14 adds the control preference and private custom routines. Merge routines by ID and edit timestamp, retaining deletion records so a stale device cannot restore a deleted routine. Workout Lab uses existing workout logs and preserves history for lifetime totals. Public profiles carry training aggregates.
- Milestone 1.5 adds `workout_lab_interior` and `multiplayer_plaza_interior`. Define exact doorway thresholds and southbound Exit Mats in `src/world/maps.js`. The overworld drives movement and follower placement, and `src/world/transitions.js` handles the iris and Story warp. Keep arrival tiles outside thresholds and respect reduced motion.
- Schema v15 stores the last safe Story position and facing, active Workout Lab program, and Story squad condition. Merge each by its own edit timestamp. Physical lab stations and the HUD shortcut share the existing workout logger. Recovery clears HP loss and status for the active squad.



## 10. Milestone 2B Final — Fitathlon

- Preserve the Announcer’s Fitathlon Hub, Shopkeeper’s Daily Rotating Prize Shop, Trophy Case kiosk, locked counter gates, night-stadium interior, Trainer Crown and right-counter Creature Versus dialogue.
- Fitathlon has three courses. Power uses the 2019 DOTS formula with a frozen weigh-in and the best eligible set per selected preset lift. Volume scores weighted strength tonnage using DOTS or Open Weight, with All Equipment (machines and sleds at 0.6×) or Free Weights Only. Cardio uses duration and intensity from five prescribed templates. Validate course inputs before saving. The HUD and Workout Lab stations keep their ordinary logging modes.
- A Lobby Code joins a signed-in multiplayer waiting room. Every participant starts at zero, and only the waiting-room leader can edit rules or start with at least two players and readiness or explicit roster confirmation. Score eligible logs at or after the match start and within the exact 3h, 24h, 72h or 168h timer. Single Session also settles when everyone locks in. Tri-Event Cup adds 100/80/65/50/40/30/20/10 placement points and 25 All-Rounder points per qualifying trainer.
- Schema v17 stores trainer weigh-ins with an independent edit timestamp and keeps v16 rewards, history, Crown and purchase receipts. Synthetic v16 lobbies retire on import. Supabase owns shared lobby membership, rules, match timestamps and chat. Publish score aggregates and the inspector’s Trainer Card and Story Party projection. Keep workout notes and exercise rows in the private save.
- Filter chat on send and render. Use Mana Seed portraits and existing Liftling sprites. Fitathlon Dev Mode retains Crown and warp controls and can add or ready one local test player. A test player never enters a shared lobby.

<!-- agy-fast:swarm-cli:start -->
## agy-fast Worker CLI (only when `mcp_agy-fast_fast_*` tools are absent)
If `mcp_agy-fast_fast_*` MCP tools are NOT mounted (e.g., Swarm workers / subagents), batch multi-op calls via `run_command` instead of serial `rg`/`find`/multi-`edit_file` turns (keep parallel `read_file` for `<=3` known-small files or known line ranges):
- `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli search --path <dir> --text "foo" --git "status --short"` (per-query modifiers precede each query)
- `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli outline --skeleton a.ts b.ts` (before reading `>800`-line or `>=3` unknown files)
- `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli slice a.ts:1-60 b.ts::Sym` | `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli edit --best-effort --stdin` (omit `startLine`/`endLine` on unique blocks) | `node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli check --compact "c1" "c2"`
If `mcp_agy-fast_fast_*` IS mounted, follow plugin rules instead (`node "/Users/yaki/.gemini/config/plugins/agy-fast/dist/mcp-server.mjs" --cli --help` for full flags).
<!-- agy-fast:swarm-cli:end -->
