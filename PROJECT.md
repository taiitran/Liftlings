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
     - Supports **1v1, 2v2, 3v3, and up to 8-player** lobbies (free-for-all or teams) with customizable match windows (Single Session, Today, 3-Day, 7-Day Cup).
     - **5 Courses:** `Power` (heaviest lift), `Volume` (total tonnage), `Stamina` (cardio), `Hustle` (sets/consistency), and `Hybrid / Tri-Event` (3-event combined score).
     - **Fair-Play Toggle:** `Open Weight` (raw volume/weight wins) or `Relative PR Mode` (beats your own 30-day baseline).
     - **Rewards & Replayability:** Visible **pixel Gold Crown** worn over the winner's Mana Seed sprite for 24 hours, **Fitathlon Points**, a **Daily Rotating Prize Shop**, and a permanent **Trophy Case & Record Board**.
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
- [ ] **Milestone 2 — Fitathlon Multiplayer v1**
  - Customizable 1v1–8-player rulesets, 5 Fitathlon courses, Open Weight vs. Relative PR scoring, daily Gold Crown overlay on Trainer sprites, Fitathlon Points, Trophy Case, and Daily Rotating Prize Shop.
- [ ] **Milestone 3 — Road to Mr. Olympia Story Mode**
  - Rename types & movesets to fitness themes, wire the 8 Fitness Gyms → Certificates → Wardrobe gear unlocks → Rival → Mr. Olympia campaign, and prepare the 100-creature Dex schema (starting with the 36 active slots).
- [ ] **Milestone 4 — Creature Versus (1v1 & 2v2)**
  - Connect the Multiplayer Versus counter to Story-collected squads for 1v1 Singles and 2v2 Doubles battles.
- [ ] **Milestone 5 — 100-Creature Dex Expansion, Custom Art Swap & Production Ship**
  - Expand roster to ~100 Exercise creatures, replace Tuxemon placeholders via `manifest.json`, and merge `overhaul/v2-gen5-rpg` → `main`.
