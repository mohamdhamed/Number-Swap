# Number Swap — Game Design & Physics Specification (V2 Strategic Edition)

## 1. Visual Identity ("Jewel on Slate")
- **Base canvas:** Deep Slate (`#0B1120`) with subtle recessed grid cells (`#131C31`).
- **Digits `1..6` Palette:** Six maximally distinct Jewel-on-Slate hues (`cyan`, `emerald`, `amber`, `orange`, `rose`, `violet`) mapped 1:1 to digits `1..6`.
- **Chapter Ambient Glow:** Soft radial background tint shifts per chapter (`cyan`, `emerald`, `amber`, `violet`).
- **High-DPI & OLED-friendly:** Rendered 100% on Canvas 2D with `devicePixelRatio` scaling.

## 2. Why `1..6` (Instead of `1..9`)?
With digits `1..9`, every single digit has a trivial 2-tile complement summing to `10`. Narrowing to **`1..6`** removes instant pairs for `1`, `2`, and `3`, forcing **3–5 tile Snake Paths**, spatial planning, and real tactical use of **Swap**.

## 3. Physics & Game Feel
- **Grid Logic + Spring/Gravity Physics:**
  - Accelerated gravity (`vy += 3200 * dt`) with staggered column drops (`25ms` per column).
  - **Squash & Stretch + Bounce** on landing.
  - **Elastic Neon Ribbon** rendered in two layers (under-tile glow aura + over-tile translucent ribbon and glowing node rings).
  - **Pentatonic Web Audio SFX** + subtle mobile haptics (`navigator.vibrate`), plus V2 cues for Golden clears, Key collection, Defuse relief, and Countdown alarms.
  - **Hit-Stop (`35ms`)**, non-drifting micro-shake, particles, beams, shockwaves, and score popups.

## 4. Input & Selection (4-Directional Snake Path + Loop)
- **Orthogonal only** (up, down, left, right).
- **Backtracking** pops the last tile (or uncloses a locked loop).
- **Closed Loop:** Returning to an earlier cell on a path of length `4+` closes a loop (`isLoop = true`) without duplicating the anchor tile.

## 5. Dynamic Escalator (relative to active `targetSum`, default `10`)

| Move | Classification | Multiplier | Special Spawn | Swap Progress | Endless Move Bonus |
|---|---|---|---|---|---|
| `sum === target` (2 tiles) | `pair` | `1.0×` | — | `+0` | `+0` (`-1` net) |
| `sum === target` (3+ tiles) | `precision` | `1.5×` | — | `+1` | `+0` (`-1` net) |
| `sum >= target * 2` | `double_ten` | `2.0×` | `line_clear` (row/col) | `+2` | `+1` (`0` net / free) |
| `sum >= target * 3` | `overdrive` | `3.0×` | `bomb` (`3×3`) | `+2` | `+2` (`+1` net) |
| Closed Loop (`sum % target === 0`) | `loop_burst` | `3.0×` | Clears all matching digit | `+2` | `+2` (`+1` net) |

> **Swap Charge Conversion:** Every `2` points of `swapProgress` grants `+1` tactical Swap charge (capped at `5`).

## 6. V2 Strategic Mechanics
- **Golden Cells (`clear_golden`):** Specific board coordinates glow gold; clearing a numbered tile on a Golden Cell (not merely thawing ice) clears it.
- **Drop Keys (`drop_keys`):** Unselectable brushed-gold keys immune to `bomb`/`line_clear` blasts. They fall with gravity, **can be swapped**, and collect automatically when reaching the bottom row (`+40` bonus).
- **Countdown Tiles:** Numbered tiles with a turn counter. Clearing them defuses the bomb (`+25` bonus). If the counter hits `0`, the tile locks into a `'stone'` block and applies a **`-2` moves** penalty.
- **Clear-the-Board Chess Puzzles (`clear_board` + `noRefill: true`):** Seeded serpentine generator partitions every cell into exact-`10` chunks (`2..4` tiles using `1..6`). Zero new tiles spawn from above, and deadlock triggers no auto-shuffle (use Swap or Restart).
- **Tactical Swap:** Exchanges any two orthogonally adjacent **swappable** tiles (numbers and/or keys; stones and empty slots blocked).

## 7. Game Modes
- **Journey (8 tight strategic levels):**
  1. **L1 — Golden Cross** (`5×5`, 10 moves, `GOLDEN`, 5 Golden Cells)
  2. **L2 — Corner Siege** (`6×6`, 12 moves, `GOLDEN`, 8 Golden Cells)
  3. **L3 — Chess Clear I** (`5×5`, 11 moves, `PUZZLE`, `noRefill`, seed `1031`)
  4. **L4 — Key Drop** (`6×6`, 12 moves, `KEYS`, 2 Keys)
  5. **L5 — Ticking Clock** (`6×6`, 13 moves, `BOMB`, 6 Golden Cells + 2 Countdowns)
  6. **L6 — Frozen Keys** (`6×6`, 14 moves, `KEYS`, 2 Keys + 4 Ice)
  7. **L7 — Chess Clear II** (`6×6`, 16 moves, `PUZZLE`, `noRefill`, seed `2077` + 2 Ice)
  8. **L8 — Vault Master** (`6×6`, 15 moves, `VAULT`, 8 Golden Cells + 2 Stones + 2 Ice + 2 Countdowns)
- **Endless Target Queue:** `6×6` board, starts with `10` moves and a visible 3-item `Target Queue` drawn from `[9..15]`. Spawns a `6`-turn Countdown Bomb every 5 moves (capped at 2 active on board).
