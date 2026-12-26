# Liftlings — Workout Database, Cartridges & Builder

> **Save Safety First:** Legacy `liftlings.v1` localStorage saves and `dist/plan.js` (`back-to-bodybuilding-v1`) remain canonical and fully backward compatible. Any future schema update requires a `schemaVersion` bump, versioned migration, rollback safety, and automated fixture tests.

---

## 1. Unified Plan Cartridge JSON Schema

Every workout program — premade Region, Focus Quick-Pick, or player-created Custom Region — uses one unified JSON cartridge format:

```json
{
  "schemaVersion": 1,
  "id": "back-to-bodybuilding-v1",
  "title": "Back to Bodybuilding",
  "regionName": "The Verdant Archipelago",
  "kind": "region",
  "theme": "verdant",
  "weightUnit": "lb",
  "defaultStart": "2026-12-28",
  "weeklyGoal": ["A", "B"],
  "shortVersion": {
    "workouts": ["A", "B"],
    "exerciseCount": 3,
    "setsPerExercise": 1
  },
  "badges": [
    { "week": 1, "id": "dewdrop", "name": "Dewdrop Badge", "island": "Daisy Lake", "master": "Master Lin" }
  ],
  "weeks": [
    {
      "week": 1,
      "tab": "12.28-1.3",
      "year": "2026–27",
      "focus": "Find an easy starting weight",
      "effort": "Ignore your old numbers. Finish each set with about 4 clean reps left.",
      "warmup": "Warm up for 5–10 minutes and do light practice sets.",
      "reflection": "What felt fun this week?",
      "sessions": [
        {
          "id": "A",
          "name": "Full body",
          "optional": false,
          "date": "2026-12-28",
          "exercises": [
            {
              "id": "incline-machine-press",
              "name": "Incline machine press",
              "sets": 1,
              "repRange": [8, 12],
              "swapOrNote": "Try an incline cable press."
            }
          ]
        }
      ],
      "notes": [["Short session", "One set of the first three exercises counts equally."]]
    }
  ]
}
```

### Field Rules
- `kind`: `"region"` (multi-week journey) or `"frontier"` (standalone Focus Quick-Pick).
- `shortVersion`: Always defaults to 1 set of the first 3 exercises on core workouts; earns identical `+100 XP` / `+1 Level` and equal Raid Strike power.
- `badges[]`: Optional for `"frontier"` packs; auto-generated for Custom Regions when omitted.
- **Migration note:** Existing `dist/plan.js` lacks `schemaVersion`, `regionName`, `theme`, `kind`, and `badges[]`. Runtime normalization injects those defaults for `back-to-bodybuilding-v1` without breaking `liftlings.v1` logs or drafts.

---

## 2. Exercise Database JSON Schema

An offline-ready local JSON bundle powers instant search, filtering, and smart lift swaps (no network required).

```json
{
  "schemaVersion": 1,
  "exercises": [
    {
      "id": "incline-machine-press",
      "name": "Incline machine press",
      "primaryMuscle": "chest",
      "secondaryMuscles": ["front-delts", "triceps"],
      "equipment": "machine",
      "pattern": "push",
      "bodyweight": false,
      "defaultRepRange": [8, 12],
      "swapTags": ["horizontal-press", "incline-press", "upper-chest", "joint-friendly"],
      "cue": "Control the lower and keep shoulders tucked comfortably."
    },
    {
      "id": "chest-supported-t-bar-row",
      "name": "Chest-supported T-bar row",
      "primaryMuscle": "back",
      "secondaryMuscles": ["biceps", "rear-delts"],
      "equipment": "machine",
      "pattern": "pull",
      "bodyweight": false,
      "defaultRepRange": [8, 12],
      "swapTags": ["horizontal-row", "chest-supported", "upper-back"],
      "cue": "Lead with elbows; pause briefly at the chest."
    },
    {
      "id": "dumbbell-romanian-deadlift",
      "name": "Dumbbell Romanian deadlift",
      "primaryMuscle": "hamstrings",
      "secondaryMuscles": ["glutes", "lower-back"],
      "equipment": "dumbbell",
      "pattern": "hinge",
      "bodyweight": false,
      "defaultRepRange": [8, 12],
      "swapTags": ["hip-hinge", "posterior-chain", "free-weight"],
      "cue": "Hinge hips back with soft knees until a comfortable hamstring stretch."
    }
  ]
}
```

### Controlled Vocabularies
- `pattern`: `"push"` | `"pull"` | `"hinge"` | `"squat"` | `"carry"` | `"core"` | `"mobility"`
- `equipment`: `"machine"` | `"cable"` | `"dumbbell"` | `"barbell"` | `"band"` | `"bodyweight"` | `"kettlebell"`
- **Smart Swap Logic:** Clicking *Swap* during a workout suggests exercises sharing at least one `swapTag` (falling back to same `primaryMuscle` + `pattern`), plus a free-text custom lift field.

---

## 3. Initial Premade Regions (4 Cartridges)

| Cartridge ID | Region Name | Split / Style | Structure |
| :--- | :--- | :--- | :--- |
| `back-to-bodybuilding-v1` | **The Verdant Archipelago** | Full Body A/B (+ optional C) | 6 weeks, canonical starter cartridge (`dist/plan.js`) |
| `cinderforge-ppl-v1` | **Cinderforge Peaks** | Push / Pull / Legs | 6-week rotating circuit, flexible rest spacing |
| `gale-coast-ul-v1` | **Gale Coast** | Upper / Lower | 6 weeks, 2 core + optional 2 bonus sessions/week |
| `timber-trail-bw-v1` | **Timber Trail** | Bodyweight / Travel | 6 weeks, zero-machine home/hotel-friendly lifts |

---

## 4. Initial Focus Quick-Picks (7 Wild Frontier Workouts)

Every Quick-Pick is filterable by **focus** and **length** (`Full` or `Short` = 1 set of the first 3 lifts) and grants equal `+100 XP`, a Frontier Stamp, and equal Raid Strike power.

1. **Full Body** — Balanced compound circuit (press, row, squat, hinge, optional finisher).
2. **Push** — Chest, shoulders, and triceps focus with joint-friendly machine/cable defaults.
3. **Pull** — Lats, upper back, rear delts, and biceps with chest-supported options.
4. **Legs & Glutes** — Squat, hinge, knee flexion/extension, and optional calves.
5. **Arms & Delts** — Lateral raises, curls, and triceps extensions (great low-fatigue day).
6. **Core & Mobility** — Bracing, carries, anti-rotation, and gentle thoracic/hip mobility.
7. **Home / Bodyweight** — Push-up progressions, towel/band rows, split squats, glute bridges, and planks.

---

## 5. Custom Region Builder UX Flow

Mobile-first flow letting players author, edit, duplicate, and export/import custom Regions safely:

1. **Start or Clone:** Choose *New Region* (blank template) or *Duplicate existing* (premade or custom) — optionally pick a `theme` palette and auto-generated **Region Name** (editable anytime).
2. **Structure & Schedule:** Pick length (1–12 weeks or rotating loop), weight unit (`lb`/`kg`), and weekly core sessions (`A/B`, `A/B/C`, etc.) plus optional bonus sessions.
3. **Pick Exercises:** Search the offline Exercise Database by muscle, equipment, or pattern — tap to add, reorder, adjust sets/rep ranges, or enter a **custom movement** name directly.
4. **Anti-Burnout Defaults:** Builder automatically generates `shortVersion` rules (1 set of the first 3 lifts), rest-day reminders, and weekly **Dojo Milestones & Badge Case** icons.
5. **Preview, Save & Share:** Validate cartridge schema before saving locally; provide one-tap **Export JSON** and **Import JSON** (validated with clear errors, never overwriting `liftlings.v1` workout history).
