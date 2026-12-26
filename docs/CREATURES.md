# Liftlings — Creature Roster, Typing, Movesets & Combat System

> **Original IP & Anti-Burnout Design:** Every Liftling, Ability, Move, and UI layout is 100% original. Liftlings gain **XP, Levels, Evolutions, and Level-Up Moves** exclusively from real-world workouts (Full, Short, Focus Quick-Pick, and Custom sessions earn equal `+100 XP` / `+1 Level`). Battles never punish missed gym days or take away XP—they reward **Dojo Badges, Wild Befriends, Hearts, Cosmetics, Move Manuals, and Journal Stickers**.

---

## 1. Elemental Type System & Matchup Chart

Region 1 features 6 balanced elemental types: **`Leaf`**, **`Fire`**, **`Water`**, **`Stone`**, **`Gale`**, and **`Glow`** (future Regions may introduce additional types such as `Volt` or `Frost` and dual-typed Liftlings).

Every core type has **2 offensive strengths (`2×`)**, **2 weaknesses (`2×`)**, and **3 resistances (`0.5×`)**.

| Attacking Type | Super Effective (`2×`) | Resisted By (`0.5×`) | Neutral (`1×`) |
| :--- | :--- | :--- | :--- |
| **Leaf** | Water, Stone | Fire, Gale, Leaf | Glow |
| **Fire** | Leaf, Gale | Water, Stone, Fire | Glow |
| **Water** | Fire, Stone | Leaf, Glow, Water | Gale |
| **Stone** | Fire, Glow | Leaf, Water, Stone | Gale |
| **Gale** | Leaf, Glow | Fire, Stone, Gale | Water |
| **Glow** | Water, Gale | Stone, Gale, Glow | Leaf, Fire |

* **Same-Type Affinity Bonus (STAB):** Moves matching one of the user's elemental types deal **`1.25×` damage**.
* **Dual-Type Ready:** If a future Liftling has two types, multipliers stack cleanly (`4×`, `2×`, `1×`, `0.5×`, `0.25×`).

---

## 2. Turn-Based Combat System

### Core Stats & Scaling
Every Liftling has 6 battle stats driven by **Species Base Stats**, **Evolution Stage**, and **Level** (earned from workouts):
* **`HP`** — Health Points. Reaching `0` knocks the Liftling out for the rest of the match (never permanent; fully healed after battle).
* **`ATK`** — Power for **Physical** moves.
* **`DEF`** — Resistance against **Physical** moves.
* **`SP.ATK`** — Power for **Special** (elemental) moves.
* **`SP.DEF`** — Resistance against **Special** moves.
* **`SPD`** — Determines turn order each round (modified by move priority).

**Deterministic Stat Formulas (No Grindy RNG/EV Farming):**
* `Max HP = Math.floor(((BaseHP * 2) * Level) / 40) + Level + 18`
* `Other Stat = Math.floor(((BaseStat * 2) * Level) / 45) + 6`

### Battle Loop & Actions
Players bring up to a **4-Liftling Party** and choose one action per turn:
1. **`Fight`** — Pick 1 of the active Liftling's **4 equipped moves**. Each move button displays its **Type badge**, **Category (`Physical` / `Special` / `Status`)**, **PP remaining**, and a live effectiveness badge (`Super Effective`, `Neutral`, `Resisted`) once the opponent's type is known.
2. **`Party`** — Swap to another healthy Liftling in your 4-slot squad (uses your turn unless replacing a knocked-out partner).
3. **`Pack`** — Use cozy camp items bought with Hearts (e.g., *Clover Dew* heals 35% HP, *Warm Tea* clears status, *Grove Treat* befriends weakened wild Liftlings). Healing items are capped in Dojo Badge matches to keep strategy meaningful.
4. **`Retreat`** — Step out of wild encounters or practice spars anytime with zero penalty.

### Damage & Stat Stages
* **Base Damage:** `(((0.4 * Level + 2) * MovePower * (AttackStat / DefenseStat)) / 18 + 2) * STAB * TypeMultiplier * CritMultiplier * Variance(0.92–1.00)`
* **Critical Hits:** `6.25%` base chance (higher for select moves) dealing **`1.5×`** damage and ignoring opponent defensive buffs.
* **Stat Modifiers:** Buffs/debuffs scale from `-4` to `+4` stages (`±20%` per stage, capped at `0.5×` min / `2.0×` max).

### Status Conditions
A Liftling can hold one primary status at a time:
* **`Scorched`** — Loses `8%` Max HP at turn end; Physical damage dealt reduced by `20%`.
* **`Soaked`** — `SPD` reduced by `25%`; next `Leaf` or `Glow` hit deals `+20%` bonus damage.
* **`Tangled`** — Drains `8%` Max HP at turn end to heal the opposing active Liftling (clears after 3 turns or on switch).
* **`Dazed`** — `25%` chance to stumble and skip action; automatically wears off after 2–3 turns.
* **`Rallied`** *(Positive State)* — Next damaging move deals `+30%` damage, then clears.

### Battle Modes (Aligned With `STORY.md`)
* **Dojo Badge Matches (Workout B Unlock):** 2v2 or 3v3 tactical battles against each Island Master (e.g., Master Lin, Champion Mira). Losing never revokes your Workout B seal or XP—adjust your 4-move loadout or party order and rematch immediately.
* **Rival Koa Battles:** Story spars on island routes where Koa runs a rival team scaled to your average level.
* **Wild Encounters & Befriending:** Battle wild Liftlings in unlocked habitats; lowering their HP or landing a Status move raises your **Befriend Chance** when tossing a *Grove Treat*.
* **Rest-Day Battle Arena:** Unlimited scaled matches on rest days earning **Hearts, Stickers, Move Manuals, and Cosmetics** (never workout XP).

---

## 3. Moveset Management: Leveling Up, Adding & Removing Moves

Every Liftling equips **1 to 4 Active Moves** (`activeMoves[]`) and keeps a permanent personal library of every move it has ever learned (`unlockedMoves[]`).

1. **Learning Moves on Level-Up:**
   * Logging a workout levels up your active Party. Whenever a Liftling hits a level in its **Learnset**, it unlocks that move.
   * **Open slot (`< 4` active moves):** The new move equips automatically with a banner in the Level-Up celebration screen.
   * **Full slots (`4` active moves):** A **"New Move Unlocked!"** prompt lets you immediately **Swap** it in for an existing move (moving the old move safely to the Bench) or **Send to Move Bench** for later—nothing is ever permanently forgotten.
2. **Move Bench (Add / Remove / Reorder Anytime):**
   * Open any Liftling's **Summary Screen** at Grove Camp (or before a Dojo Match) to freely **Equip**, **Remove** (minimum 1 active move), **Swap**, or **Reorder** moves from its `unlockedMoves[]` pool at zero cost.
3. **Training Manuals (Optional Moves):**
   * Spend Rest-Day Hearts or earn Region Badges to unlock **Training Manuals** (e.g., *Manual: Pebble Shot*, *Manual: Tailwind*) that teach cross-type coverage moves to compatible species and add them permanently to their Move Bench.

**Save Data Shape (Compatible With `liftlings.v1` Migration):**
```json
{
  "uid": "starter-0",
  "speciesId": "mossby",
  "nickname": "Mossby",
  "activeMoves": ["clover-tap", "canopy-tuck", "vine-whip", "sprout-cheer"],
  "unlockedMoves": ["clover-tap", "canopy-tuck", "vine-whip", "sprout-cheer"],
  "abilityId": "chlorophyll-pulse"
}