# Number Swap — Game Design & Physics Specification

## 1. Visual Identity ("Jewel on Slate")
- **Base canvas:** Deep Slate (`#0B1120`) with subtle recessed grid cells (`#131C31`).
- **Tiles:** Rounded jewel-toned cards with a unique 1:1 color mapping for digits `1..9`, subtle top glossy highlight, bold high-contrast digit, and crisp outer glow when selected.
- **Chapter Ambient Glow:** Soft radial background tint shifts cleanly per chapter (`cyan`, `emerald`, `amber`, `violet`) instead of busy background bitmaps.
- **High-DPI & OLED-friendly:** Rendered 100% on Canvas 2D with `devicePixelRatio` scaling and minimal battery usage.

## 2. Physics & Game Feel
- **Grid Logic + Spring/Gravity Physics:** Gameplay invariants remain strictly grid-based (`6×6` or `7×7`) for crisp touch targeting and guaranteed solvability, while motion feels tactile and physical:
  - **Accelerated gravity:** `vy += 3200 * dt` (CSS px/s²) with staggered column drops (`25ms` per column).
  - **Squash & Stretch + Bounce:** Landing tiles compress (`scaleX = 1.15, scaleY = 0.85`) and spring back to `1.0`.
  - **Elastic Neon Ribbon:** Connects selected tile centers (and closes onto the loop anchor for loops) with a live color shift:
    - Building: white/cyan
    - Sum `10`: emerald (`#34d399`)
    - Sum `20` / `30+`: gold (`#fbbf24`)
    - Valid Loop Burst: magenta (`#e879f9`)
  - **Pentatonic Audio Feedback:** Each added tile steps up a C-major pentatonic scale via procedural Web Audio API synthesis, paired with subtle mobile haptics (`navigator.vibrate`).
  - **Impact Juice:** `35ms` hit-stop on `overdrive` / `loop_burst`, non-drifting micro-shake around `(0, 0)`, colored burst particles, expanding shockwave rings, and floating score/tier popups.

## 3. Input & Selection (4-Directional Snake Path + Loop)
- **Orthogonal only** (up, down, left, right) for mobile precision and spatial puzzle depth.
- **Backtracking:** Dragging back onto the immediately preceding tile smoothly pops the last tile (or uncloses a locked loop).
- **Closed Loop:** Returning to any earlier tile on a path of length `4+` closes the loop (`isLoop = true`, `loopAnchor = candidate`) without duplicating the tile in the path.
- **Zero-penalty cancel:** Releasing an invalid chain cancels cleanly with no move lost.

## 4. Rule-of-10 Escalator

| Move | Classification | Score Multiplier | Special Spawn | Swap Progress | Endless Move Bonus |
|---|---|---|---|---|---|
| `sum === 10` (2 tiles) | `pair` | `1.0×` | — | `+0` | `+0` (`-1` net) |
| `sum === 10` (3+ tiles) | `precision` | `1.5×` | — | `+1` | `+0` (`-1` net) |
| `20 <= sum < 30` | `double_ten` | `2.0×` | `line_clear` (row/col) | `+2` | `+1` (`0` net / free) |
| `sum >= 30` | `overdrive` | `3.0×` | `bomb` (`3×3`) | `+2` | `+2` (`+1` net) |
| Closed Loop (`sum % 10 === 0`) | `loop_burst` | `3.0×` | Clears all matching digit | `+2` | `+2` (`+1` net) |

> **Swap Charge Conversion:** Every `2` points of `swapProgress` grants `+1` tactical Swap charge (capped at `5`).

## 5. Tactical Swap
- Toggle Swap mode from the bottom action bar to swap any **2 orthogonally adjacent non-stone tiles**.
- Used strategically to assemble **Closed Loops** or **Overdrive (`30+`)** chains.
- Consumes `1` charge on execution; starts with `2` charges (`3` on Level 6) and refills via `precision` / `double_ten` / `overdrive` / `loop_burst`.

## 6. Special Pieces & Obstacles
- **`line_clear`:** Clears the entire row or column matching the last drag direction when included in a valid move or caught in another blast.
- **`bomb`:** Clears a `3×3` area centered on the bomb tile.
- **Chain Detonation:** Special blasts trigger any other specials they hit in BFS waves (with cycle prevention) and award `+10` bonus points per extra cleared tile.
- **`ice`:** Selectable numbered tile encased in frost. Its first hit **thaws** the ice (tile stays on the board and is NOT counted as cleared until subsequently cleared).
- **`stone`:** Unselectable, unswappable obsidian block that falls with gravity. Shatters when orthogonally adjacent to any cleared numbered tile or hit directly by a special blast.

## 7. Game Modes
- **Journey (Levels 1–6):** Quick `16–24` move puzzles progressing across chapters:
  1. *First Tens* (`6×6`, score `120`)
  2. *Chain Craft* (`6×6`, score `220`)
  3. *Emerald Hunt* (`7×7`, clear `16` Green)
  4. *Dual Spectrum* (`7×7`, clear `10` Red + `10` Cyan)
  5. *Frozen Vault* (`7×7`, score `340`, 4 `ice`)
  6. *Obsidian Core* (`7×7`, score `420`, 3 `stone` + 2 `ice`)
- **Endless (`Move Bank`):** Starts with `15` moves on a `7×7` board. Smart Spawner scales difficulty upward as score rises (`easy` → `medium` → `hard`, plus occasional `ice` drops capped at 4 on board). Rewards `double_ten` (free move) and `overdrive`/`loop_burst` (`+1` net move).

## 8. Safety & Fair Play
- **Deadlock Detection & Auto-Shuffle:** Bounded orthogonal DFS verifies at least one valid chain of length `2..4` summing to a multiple of `10`. If none exists after a refill, non-stone digits reshuffle automatically (with deterministic fallback pair placement).
- **Local Persistence:** Progress, stars, Endless high score, and master volume are persisted in `localStorage`.
