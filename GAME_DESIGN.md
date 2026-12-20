# Number Swap — Game Design & Physics Specification (V3 Multi-Theorem Edition)

## 1. Core Identity
A tactile **Number Theory Puzzle** game rendered on **Canvas 2D (*Jewel on Slate*)** where players drag 4-directional Snake Paths across `1..6` digit tiles with progressive arithmetic operators (`+`, `−`, `×`, `÷`) to satisfy real mathematical theorems.

## 2. Progressive Operators (`+`, `−`, `×`, `÷`)
- **Addition (`+`) is always the default** clean tile with no badge.
- Non-addition operators are capped strictly at **`20%–30%`** (`nonAddRatio <= 0.30`) of tiles on multi-operator levels (and `0%` on chapter intro & pure chess puzzle levels).
- **Sequential left-to-right evaluation** (no PEMDAS):
  - The **1st tile** establishes the starting value regardless of its badge (its badge dims softly while selected).
  - Subsequent tiles apply `−`, `×`, or exact integer `÷` (`acc > 0 && v > 0 && acc % v === 0`). Non-integer divisions are rejected immediately during dragging.
- **Smart placement:** `*` is never placed on `1`; `/` is only placed on `2, 3, 4`.
- **Top-left mini badges** distinguish `−` (crimson), `×` (amber), and `÷` (cyan) without colliding with Countdown pills (top-right) or Golden Cell glints (bottom-left).

## 3. Four Number Theory Chapters × 3 Graduated Levels (12 Total)
1. **Chapter 1 — Prime Multiples (`cyan`):**
   - `1-1` **Sevenfold Cross** (`multiples(7)`, `5×5`, `10` moves, `+`, Golden Cross)
   - `1-2` **Minus Seven** (`multiples(7)`, `6×6`, `12` moves, `+ −` 20%, 2 Drop Keys)
   - `1-3` **Eleven Surge** (`multiples(11)`, `6×6`, `13` moves, `+ − ×` 25%, Golden + 2 Countdowns)
2. **Chapter 2 — Fibonacci Spiral (`emerald`):**
   - `2-1` **Golden Ratio** (`fibonacci(8)`, `5×5`, `10` moves, `+`, 5 Golden Cells)
   - `2-2` **Spiral Chess** (`fibonacci(8)`, `5×5`, `11` moves, `+`, No-Refill Solvable Puzzle)
   - `2-3` **Frozen Sequence** (`fibonacci(8)`, `6×6`, `13` moves, `+ − ×` 25%, 2 Keys + 4 Ice)
3. **Chapter 3 — Perfect Squares (`amber`):**
   - `3-1` **Square Roots** (`squares(9)`, `6×6`, `11` moves, `+ ×` 22%, 6 Golden Cells)
   - `3-2` **Exact Division** (`squares(9)`, `6×6`, `13` moves, `+ − × ÷` 26%, Golden + 2 Countdowns)
   - `3-3` **Square Vault** (`squares(9)`, `6×6`, `14` moves, `+ − × ÷` 28%, 2 Keys + 2 Stones + 2 Ice)
4. **Chapter 4 — Prime Forge (`violet`):**
   - `4-1` **Breaking Composites** (`primes(11)`, `6×6`, `12` moves, `+ − ×` 24%, 6 Golden Cells)
   - `4-2` **Prime Chess** (`primes(11)`, `5×5`, `11` moves, `+`, No-Refill Solvable Puzzle)
   - `4-3` **Grand Theorem** (`primes(11)`, `6×6`, `15` moves, `+ − × ÷` 30%, 8 Golden + Stones + Ice + Countdowns)

## 4. Guaranteed Solvability & Theorem Onboarding
- **Pre-Level Theorem Intro Modal** introduces each level's theorem, sequence preview, active operators, concrete example equation, and objective (reopenable anytime via the **`ℹ`** button in the HUD).
- **`countValidMoves`** verifies at least **`3` valid moves** at board generation and **`2+`** after any shuffle using a theorem-aware fallback injector so boards never break logic.
- **Generalized `createSolvableClearBoard`** generates 100% solvable `noRefill` puzzles for `fibonacci(8)`, `primes(11)`, `squares(9)`, and `multiples(base)`.

## 5. Endless Mode Theorem Picker
Players choose their theorem before starting Endless (`6×6`, `10` moves, all `+ − × ÷` at `25%`, Countdown bombs every 5 moves):
- **Target Queue** (multiples `7..15`)
- **Fibonacci** (`8, 13, 21, 34…`)
- **Squares** (`9, 16, 25, 36…`)
- **Primes ≥ 11** (`11, 13, 17, 19, 23, 29…`)
