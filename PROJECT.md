# Liftlings — Project Vision & Roadmap

A full-screen, mobile-first, Gen-1 / Gen-4–5 pixel-art monster RPG and real-world gym tracker. Built with Vite + React on branch `overhaul/v2-gen5-rpg`.

---

## Core Architecture: The 3-Wing Spawn Hub

The app runs as a true full-screen handheld game (`100dvw × 100dvh`, zero webpage chrome/scrollbars). Players spawn in a walkable **Spawn Hub (Plaza)** with three distinct wings so every system has one clear job:

1. **West Wing — Workout Lab (Real Gym Tracker)**
   - Create, edit, and run custom workout programs (`Push/Pull/Legs`, `Upper/Lower`, `Full Body`, `Cardio`, or custom splits).
   - Log exercises (`Sets × Reps × Weight`) and cardio (`Activity`, `Minutes`, `Distance/Calories`) with anti-cheat sanity caps and session history.
   - Logging automatically posts daily totals to active **Fitathlon** lobbies and grants bonus perks/items for Story Mode.

2. **North Wing — Story Mode: Road to Mr. Olympia (Gen-1 Journey)**
   - Full standalone campaign playable on rest days or during cardio.
   - Start as a beginner aiming to become a pro bodybuilder and defeat the reigning **Champion / Mr. Olympia**, racing alongside a customizable **Rival**.
   - Catch wild **"Exercise" creatures** (living gym gear & movements) across themed gyms, level them up, and battle fitness trainers using the turn-based PokéRogue-style battle engine.
   - **~100 Exercise Creatures:** Decoupled via `public/sprites/liftlings/manifest.json` (starting from the 36 working Tuxemon placeholder slots, expanding to ~100 with workout movesets and abilities).
   - **8 Fitness Types:** `Iron` (Strength/Steel), `Burn` (Metabolic/Fire), `Hydro` (Endurance/Water), `Flow` (Mobility/Grass), `Volt` (Explosive/Electric), `Grit` (Heavy/Ground), `Zen` (Mind-Muscle/Psychic), `Core` (Foundation/Normal).
   - **8 Fitness Gyms → 8 Certificates (Badges) → Wardrobe Gear Unlocks:**
     1. **Yoga** (*Flow Certificate*) — Headbands & athletic wraps
     2. **Swimming** (*Hydro Certificate*) — Tech gear & goggles
     3. **Track & Athletics** (*Volt Certificate*) — Runners & track jackets
     4. **Calisthenics** (*Zen Certificate*) — Wrist wraps & sleeveless hoodies
     5. **HYROX** (*Burn Certificate*) — Race vests & chalk bags
     6. **Powerlifting** (*Iron Certificate*) — Lever lifting belts & knee sleeves
     7. **Strongman** (*Grit Certificate*) — Heavy lifting straps & rugged gym gear
     8. **Classic Bodybuilding** (*Aesthetics Certificate*) — Posing trunks & championship hoodies
   - **Endgame:** Final Rival showdown → **Mr. Olympia Stage** vs. the World Champion.

3. **East Wing — Multiplayer Plaza (Fitathlon + Creature Versus)**
   - **Fitathlon (Pokéathlon-Style Workout PvP):**
     - **Waiting Room:** Share a Lobby Code with signed-in trainers. Formats support 1v1, 2v2, 3v3, or up to eight players. The leader can edit rules until everyone is ready or the leader confirms the roster and starts with at least two players. Local Dev Mode can supply a test opponent.
     - **Power:** Score the sum of the best estimated one-rep max for each selected lift with 2019 DOTS. Choose the Powerlifting Big 3, Olympic lifts, or one preset lift. Actual singles count as entered, and sets of 2–8 use Epley. Trainer enrollment, Settings, and Trainer Card accept 66–550 lbs or 30–250 kg and a DOTS division. Match start freezes both values for each player.
     - **Volume:** Score eligible weighted sets as kilograms divided by 35 in Open Weight or DOTS-scaled kilograms divided by 25. All Equipment credits machines and sleds at 0.6×. Free Weights Only accepts barbell, dumbbell, and other free-weight lifts. The logger rejects loads over 1,200 lbs (200 lbs per dumbbell hand), over 50 reps, over 12 sets per exercise, over 35 daily working sets, and over 15,000 lbs per set.
     - **Cardio:** Select treadmill, cycling, rowing or SkiErg, StairMaster, or swimming. Multiply duration by an intensity factor for the selected template. The logger checks the 240-minute, 15 mph and 30% ceilings and rejects impossible sustained paces.
     - **Formats and timers:** Single Event scores one course. Tri-Event Cup ranks Power, Volume and Cardio separately with 100/80/65/50/40/30/20/10 placement points. Unlogged courses score zero. Each trainer who logs all three courses earns 25 All-Rounder points. Overall ties use combined course scores normalized against 500 Power, 500 Volume and 240 Cardio points. Players begin at 0–0 and earn match points from eligible logs at or after Start Match. Windows last exactly 3h (Single Session), 24h (Today’s Battle), 72h (3-Day Clash), and 168h (7-Day Cup). Single Session also settles when everyone locks in.
     - **Chat and Inspector:** Lobby chat shows status notices and player messages with Mana Seed avatars. Chat blocks slurs and hate speech and masks general profanity. Player Inspector shows Trainer Card details and up to four Story Mode Liftlings. Shared lobbies receive match aggregates and profile fields. Private workout notes and exercise rows stay in Workout Lab saves.
     - **Rewards:** The podium pays 300 / 120 / 60 Fitathlon Points. Eligible Workout Lab sessions still award 20 FP, up to two sessions per local day. The winner wears the pixel Gold Crown for 24 hours. The Plaza houses the Daily Rotating Prize Shop, Trophy Case, and Record Board.
   - **Creature Versus Arena (1v1 & 2v2):**
     - Battle friends using Story-collected Exercise creatures in **1v1 Singles** and **2v2 Doubles** on the PokéRogue battle engine.

---

## Controls & Game HUD
- **Full-Screen Viewport:** Edge-to-edge pixel canvas (`imageSmoothingEnabled = false`, safe-area aware, smooth Trainer camera tracking).
- **3 Switchable Touch Control Modes** (persisted in settings) + full Keyboard (`WASD`/Arrows/`Space`/`Esc`) and HTML5 Gamepad API parity:
  - `Tap` (tap-to-move BFS pathfinding + tap-to-interact)
  - `D-Pad` (translucent 4-way D-Pad + `A`/`B`)
  - `Joystick` (translucent thumbstick + `A`/`B`)
- **Floating RPG HUD:** Top-left Trainer Pill (opens **Trainer Card**), top-right icon buttons (**Workout**, **Pause Menu**, **Settings**, **Fullscreen**).

---

## Preserved Engine Foundation (Do Not Rewrite)
All new milestones reuse these completed `overhaul/v2-gen5-rpg` systems:
- **6A–6C:** Region data, Supabase auth & cloud auto-sync, Trainer & Rival creator.
- **6D.1:** Gen 4/5 overworld & offline-baked Mana Seed Demo 2.0 human sprites (4-way facing).
- **6D.2:** 36-slot decoupled `manifest.json` sprite pipeline, full-body Following Partner, `"???"` silhouettes, Evolution Cutscene (auto-play, mid-cancel, `preventEvolution`), centered dialogue portraits, `Space`-to-close dialogue, Reset controls, Dev Mode QA drawer (`?dev=1` / `Cmd+Shift+D`).
- **6E:** PokéRogue-style animated battle engine, strict sequential turns, single-fire faint lifecycle, switch/befriend/retreat animations, full-HP/no-status item guards, responsive mobile battle HUD.

---

## Build Milestones

- [x] **Milestone 1 — Full-Screen Shell, Controls, 3-Wing Spawn Hub & Workout Lab**
  - `100dvw × 100dvh` live canvas, `Tap / D-Pad / Joystick` controls, floating RPG HUD + Trainer Card, walkable 3-wing Spawn Hub, and Workout Lab (custom programs + exercise/cardio logger).
- [x] **Milestone 2 — Fitathlon Multiplayer v1**
  - Milestone 2B Final adds the real-player Waiting Room, one- or three-course formats, exact match countdowns, course-locked validation, DOTS weigh-ins, filtered chat, and Player Inspector. Install the additive Fitathlon SQL in `supabase/schema.sql` for shared lobbies. Local saves migrate to v17 and keep prior workout history, rewards, and Crown progress.
- [ ] **Milestone 3 — Road to Mr. Olympia Story Mode**
  - Rename types & movesets to fitness themes, wire the 8 Fitness Gyms → Certificates → Wardrobe gear unlocks → Rival → Mr. Olympia campaign, and prepare the 100-creature Dex schema (starting with the 36 active slots).
- [ ] **Milestone 4 — Creature Versus (1v1 & 2v2)**
  - Connect the Multiplayer Versus counter to Story-collected squads for 1v1 Singles and 2v2 Doubles battles.
- [ ] **Milestone 5 — 100-Creature Dex Expansion, Custom Art Swap & Production Ship**
  - Expand roster to ~100 Exercise creatures, replace Tuxemon placeholders via `manifest.json`, and merge `overhaul/v2-gen5-rpg` → `main`.
