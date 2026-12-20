import { DIGIT_PALETTE } from './palette';
import { classifyMove, isOrthogonalAdjacent, posEquals } from './rules';
import { applyOperator, matchesRule } from './theorems';
import type {
  CountdownSpawn,
  Digit,
  GridPos,
  LineOrientation,
  MoveClassification,
  NumberTheoryRule,
  ObstaclePlacement,
  OperatorConfig,
  PathOperand,
  SelectionState,
  SpecialPieceType,
  Tile,
  TileColorId,
  TileOperator,
} from './types';

export type BoardGrid = (Tile | null)[][];

export type Difficulty = 'easy' | 'medium' | 'hard';

/** Default addition-only operator config for helpers & pure puzzles. */
export const ADD_ONLY_OPERATORS: OperatorConfig = { allowed: ['+'], nonAddRatio: 0 };

/** Visual drop animation record emitted for each falling or newly spawned tile. */
export interface TileMoveAnimationMeta {
  tileId: number;
  fromRow: number;
  toRow: number;
  col: number;
  isNew: boolean;
}

/** Records one wave of special-piece or loop-burst clearing for visual FX. */
export interface DetonationWave {
  wave: number;
  source: GridPos;
  type: SpecialPieceType | 'loop_burst';
  lineOrientation?: LineOrientation;
  cleared: GridPos[];
}

/** Complete immutable summary of a resolved move. */
export interface MoveResolution {
  classification: MoveClassification;
  /** Snapshot of all cleared tiles captured BEFORE removing them from the grid. */
  clearedTiles: Tile[];
  thawedPositions: GridPos[];
  shatteredStones: GridPos[];
  clearedGoldenCells: GridPos[];
  collectedKeys: GridPos[];
  defusedCountdowns: GridPos[];
  expiredCountdowns: GridPos[];
  countdownPenaltyMoves: number;
  spawnedSpecial?: {
    pos: GridPos;
    type: SpecialPieceType;
    lineOrientation?: LineOrientation;
  };
  detonationWaves: DetonationWave[];
  colorsClearedDelta: Partial<Record<TileColorId, number>>;
  /** Total score earned including extra-tile, golden-cell, key, and defuse bonuses. */
  totalScore: number;
  falls: TileMoveAnimationMeta[];
  didShuffle: boolean;
  /** True on `noRefill` puzzle boards when tiles remain but no valid move exists. */
  noValidMovesLeft: boolean;
}

export interface ResolveMoveOptions {
  difficulty: Difficulty;
  nextTileId: number;
  rule: NumberTheoryRule;
  operatorConfig: OperatorConfig;
  noRefill?: boolean;
  goldenCells?: Set<string>;
  spawnIceChance?: number;
  spawnCountdownTurns?: number;
  allowedSpecialPieces?: readonly SpecialPieceType[];
  rng?: () => number;
}

export interface CollectKeysOptions {
  difficulty: Difficulty;
  nextTileId: number;
  operatorConfig?: OperatorConfig;
  noRefill?: boolean;
  rng?: () => number;
}

export interface CollectKeysResult {
  collectedPositions: GridPos[];
  falls: TileMoveAnimationMeta[];
  nextTileId: number;
}

const ORTHOGONAL_DIRS: readonly GridPos[] = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
];

const EXTRA_TILE_BONUS = 10;
const DEFUSE_BONUS = 25;
const KEY_COLLECT_BONUS = 40;
const MAX_ENDLESS_ICE = 4;
const MAX_ACTIVE_COUNTDOWNS = 2;

const ENDLESS_TARGETS: readonly number[] = [7, 8, 9, 10, 11, 12, 13, 14, 15];

/** Weighted digit tables for 1..6. */
const DIGIT_WEIGHTS: Readonly<Record<Difficulty, readonly number[]>> = {
  // Digits:  1,  2,  3,  4,  5,  6
  easy: [14, 16, 17, 18, 16, 19],
  medium: [15, 17, 18, 18, 14, 18],
  hard: [16, 17, 18, 17, 13, 19],
};

/** Non-addition operator weights when all three (`-`, `*`, `/`) are allowed. */
const NON_ADD_WEIGHTS: Readonly<Record<Exclude<TileOperator, '+'>, number>> = {
  '-': 45,
  '*': 35,
  '/': 20,
};

/** Exact chunk tables grouped by length (2..4) for solvable no-refill Clear-the-Board puzzles. */
const CHUNKS_BY_SUM: Readonly<Record<number, Readonly<Record<2 | 3 | 4, readonly (readonly Digit[])[]>>>> = {
  7: {
    2: [
      [1, 6],
      [2, 5],
      [3, 4],
    ],
    3: [
      [1, 1, 5],
      [1, 2, 4],
      [1, 3, 3],
      [2, 2, 3],
    ],
    4: [
      [1, 1, 1, 4],
      [1, 1, 2, 3],
      [1, 2, 2, 2],
    ],
  },
  8: {
    2: [
      [2, 6],
      [3, 5],
      [4, 4],
    ],
    3: [
      [1, 1, 6],
      [1, 2, 5],
      [1, 3, 4],
      [2, 2, 4],
      [2, 3, 3],
    ],
    4: [
      [1, 1, 1, 5],
      [1, 1, 2, 4],
      [1, 1, 3, 3],
      [1, 2, 2, 3],
      [2, 2, 2, 2],
    ],
  },
  9: {
    2: [
      [3, 6],
      [4, 5],
    ],
    3: [
      [1, 2, 6],
      [1, 3, 5],
      [1, 4, 4],
      [2, 2, 5],
      [2, 3, 4],
      [3, 3, 3],
    ],
    4: [
      [1, 1, 1, 6],
      [1, 1, 2, 5],
      [1, 1, 3, 4],
      [1, 2, 2, 4],
      [1, 2, 3, 3],
      [2, 2, 2, 3],
    ],
  },
  10: {
    2: [
      [4, 6],
      [5, 5],
    ],
    3: [
      [1, 3, 6],
      [1, 4, 5],
      [2, 2, 6],
      [2, 3, 5],
      [2, 4, 4],
      [3, 3, 4],
    ],
    4: [
      [1, 1, 2, 6],
      [1, 1, 3, 5],
      [1, 1, 4, 4],
      [1, 2, 2, 5],
      [1, 2, 3, 4],
      [2, 2, 2, 4],
      [2, 2, 3, 3],
    ],
  },
  11: {
    2: [[5, 6]],
    3: [
      [1, 4, 6],
      [1, 5, 5],
      [2, 3, 6],
      [2, 4, 5],
      [3, 3, 5],
      [3, 4, 4],
    ],
    4: [
      [1, 1, 3, 6],
      [1, 1, 4, 5],
      [1, 2, 2, 6],
      [1, 2, 3, 5],
      [1, 2, 4, 4],
      [2, 2, 2, 5],
      [2, 2, 3, 4],
    ],
  },
  13: {
    2: [[6, 6]], // unused placeholder (only used for length 3..4)
    3: [
      [1, 6, 6],
      [2, 5, 6],
      [3, 4, 6],
      [3, 5, 5],
      [4, 4, 5],
    ],
    4: [
      [1, 2, 4, 6],
      [1, 3, 3, 6],
      [1, 3, 4, 5],
      [2, 2, 3, 6],
      [2, 3, 3, 5],
      [2, 3, 4, 4],
    ],
  },
};

export function posKey(col: number, row: number): string {
  return `${col},${row}`;
}

/** Deterministic Mulberry32 PRNG for solvable seeded puzzle boards. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isInBounds(grid: BoardGrid, col: number, row: number): boolean {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  return row >= 0 && row < height && col >= 0 && col < width;
}

/** Pick a digit (1..6) using difficulty-tuned weights. */
export function pickSmartDigit(difficulty: Difficulty, rng: () => number = Math.random): Digit {
  const weights = DIGIT_WEIGHTS[difficulty];
  let totalWeight = 0;
  for (const w of weights) {
    totalWeight += w;
  }

  let roll = rng() * totalWeight;
  for (let i = 0; i < weights.length; i++) {
    const w = weights[i] ?? 0;
    roll -= w;
    if (roll <= 0) {
      return (i + 1) as Digit;
    }
  }
  return 3;
}

/**
 * Pick a weighted non-addition operator eligible for `digit`, or `'+'` if none are eligible.
 * Smart constraints:
 * - Never puts `*` on `1`
 * - Never puts `/` on `1, 5, 6` (only `2, 3, 4` so exact divisions happen frequently)
 */
function pickWeightedNonAddOperator(
  digit: Digit,
  operatorConfig: OperatorConfig,
  rng: () => number = Math.random,
): TileOperator {
  const eligible = operatorConfig.allowed.filter((op): op is Exclude<TileOperator, '+'> => {
    if (op === '+') return false;
    if (op === '*' && digit === 1) return false;
    if (op === '/' && (digit === 1 || digit >= 5)) return false;
    return true;
  });

  if (eligible.length === 0) {
    return '+';
  }

  let totalWeight = 0;
  for (const op of eligible) {
    totalWeight += NON_ADD_WEIGHTS[op];
  }
  let roll = rng() * totalWeight;
  for (const op of eligible) {
    roll -= NON_ADD_WEIGHTS[op];
    if (roll <= 0) {
      return op;
    }
  }

  return eligible[0] ?? '+';
}

/**
 * Pick a tile operator respecting `nonAddRatio` (0..0.30).
 */
export function pickTileOperator(
  digit: Digit,
  operatorConfig: OperatorConfig,
  rng: () => number = Math.random,
): TileOperator {
  if (operatorConfig.nonAddRatio <= 0 || rng() >= operatorConfig.nonAddRatio) {
    return '+';
  }

  return pickWeightedNonAddOperator(digit, operatorConfig, rng);
}

/** Safely fetch a tile at `pos`. */
export function getTile(grid: BoardGrid, pos: GridPos): Tile | null {
  if (!isInBounds(grid, pos.col, pos.row)) {
    return null;
  }
  return grid[pos.row]?.[pos.col] ?? null;
}

/** Safely assign a tile (or null) at `pos`. */
export function setTile(grid: BoardGrid, pos: GridPos, tile: Tile | null): void {
  const row = grid[pos.row];
  if (!row || pos.col < 0 || pos.col >= row.length) {
    return;
  }
  row[pos.col] = tile;
  if (tile) {
    tile.col = pos.col;
    tile.row = pos.row;
  }
}

/** Create a numbered tile with consistent 1:1 color mapping and optional operator badge. */
export function createNumberTile(
  id: number,
  col: number,
  row: number,
  value: Digit,
  options?: {
    operator?: TileOperator;
    obstacle?: 'ice';
    special?: SpecialPieceType;
    lineOrientation?: LineOrientation;
    countdown?: number;
  },
): Tile {
  const tile: Tile = {
    id,
    value,
    colorId: DIGIT_PALETTE[value],
    operator: options?.operator ?? '+',
    col,
    row,
  };
  if (options?.obstacle) {
    tile.obstacle = options.obstacle;
  }
  if (options?.special) {
    tile.special = options.special;
  }
  if (options?.lineOrientation) {
    tile.lineOrientation = options.lineOrientation;
  }
  if (options?.countdown !== undefined) {
    tile.countdown = options.countdown;
  }
  return tile;
}

/** Create an unselectable obsidian stone tile. */
export function createStoneTile(id: number, col: number, row: number): Tile {
  return {
    id,
    value: null,
    colorId: null,
    operator: '+',
    col,
    row,
    obstacle: 'stone',
  };
}

/** Create an unselectable, blast-immune Key tile that can be swapped and drops with gravity. */
export function createKeyTile(id: number, col: number, row: number): Tile {
  return {
    id,
    value: null,
    colorId: null,
    operator: '+',
    col,
    row,
    obstacle: 'key',
  };
}

/** Return true if a tile can be dragged as part of a number chain. */
export function isSelectableTile(tile: Tile | null): tile is Tile & { value: Digit; colorId: TileColorId } {
  return (
    tile !== null &&
    tile.obstacle !== 'stone' &&
    tile.obstacle !== 'key' &&
    tile.value !== null &&
    tile.colorId !== null
  );
}

/** Return true if a tile can be picked/exchanged using Tactical Swap (numbers and keys). */
export function isSwappableTile(tile: Tile | null): tile is Tile {
  return tile !== null && tile.obstacle !== 'stone';
}

/** Count remaining numbered tiles on the board (used by `clear_board` puzzles). */
export function countRemainingNumberTiles(grid: BoardGrid): number {
  let count = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (isSelectableTile(tile)) {
        count++;
      }
    }
  }
  return count;
}

/**
 * Count distinct valid orthogonal paths (length 2..4) satisfying `rule`, stopping early at `maxToCount`.
 * Uses incremental sequential evaluation and prunes invalid non-integer divisions immediately.
 */
export function countValidMoves(
  grid: BoardGrid,
  rule: NumberTheoryRule,
  maxToCount = 3,
): number {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const visited = new Set<string>();
  const foundSets = new Set<string>();
  const pathKeys: string[] = [];
  let found = 0;

  function dfs(col: number, row: number, depth: number, acc: number): void {
    if (found >= maxToCount) return;

    if (depth >= 2 && matchesRule(acc, rule)) {
      const sig = [...pathKeys].sort().join('|');
      if (!foundSets.has(sig)) {
        foundSets.add(sig);
        found++;
        if (found >= maxToCount) return;
      }
    }
    if (depth >= 4) return;

    for (const dir of ORTHOGONAL_DIRS) {
      const nc = col + dir.col;
      const nr = row + dir.row;
      if (!isInBounds(grid, nc, nr)) continue;

      const key = posKey(nc, nr);
      if (visited.has(key)) continue;

      const nextTile = grid[nr]?.[nc] ?? null;
      if (!isSelectableTile(nextTile)) continue;

      const step = applyOperator(acc, nextTile.operator, nextTile.value);
      if (!step.validExpression) continue;

      visited.add(key);
      pathKeys.push(key);
      dfs(nc, nr, depth + 1, step.result);
      pathKeys.pop();
      visited.delete(key);

      if (found >= maxToCount) return;
    }
  }

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const tile = grid[row]?.[col] ?? null;
      if (!isSelectableTile(tile)) continue;

      const startKey = posKey(col, row);
      visited.clear();
      visited.add(startKey);
      pathKeys.length = 0;
      pathKeys.push(startKey);
      dfs(col, row, 1, tile.value);
      if (found >= maxToCount) return found;
    }
  }

  return found;
}

/** Return true if at least one valid move satisfying `rule` exists on the board. */
export function hasValidMove(grid: BoardGrid, rule: NumberTheoryRule): boolean {
  return countValidMoves(grid, rule, 1) > 0;
}

/** Return a concrete additive digit pair or triple (using 1..6) matching `rule`. */
function getFallbackChainForRule(rule: NumberTheoryRule): readonly Digit[] {
  switch (rule.kind) {
    case 'multiples': {
      const target = rule.base;
      if (target <= 1) {
        return [1, 1];
      }
      if (target <= 12) {
        const a = Math.min(6, Math.max(1, Math.floor(target / 2))) as Digit;
        const b = (target - a) as Digit;
        if (b >= 1 && b <= 6) return [a, b];
      }
      if (target <= 18) {
        const a = Math.floor(target / 3) as Digit;
        const b = Math.floor((target - a) / 2) as Digit;
        const c = (target - a - b) as Digit;
        if (a >= 1 && a <= 6 && b >= 1 && b <= 6 && c >= 1 && c <= 6) {
          return [a, b, c];
        }
      }
      return [5, 5, 5]; // fallback for unusual base > 18
    }
    case 'fibonacci':
      return [3, 5]; // 8
    case 'squares':
      return [4, 5]; // 9
    case 'primes':
      return [5, 6]; // 11
  }
}

/** Deterministically inject up to `desiredSolutions` disjoint valid `+` chains matching `rule`. */
function injectValidMovesForRule(
  grid: BoardGrid,
  rule: NumberTheoryRule,
  desiredSolutions: number,
): boolean {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const chain = getFallbackChainForRule(rule);
  const used = new Set<string>();
  let injected = 0;

  for (let r = 0; r < height && injected < desiredSolutions; r++) {
    for (let c = 0; c < width && injected < desiredSolutions; c++) {
      const start = getTile(grid, { col: c, row: r });
      if (!isSelectableTile(start) || used.has(posKey(c, r))) continue;

      // Try placing chain horizontally or vertically.
      for (const dir of ORTHOGONAL_DIRS) {
        const positions: GridPos[] = [];
        let ok = true;
        for (let i = 0; i < chain.length; i++) {
          const nc = c + dir.col * i;
          const nr = r + dir.row * i;
          const t = getTile(grid, { col: nc, row: nr });
          if (!isSelectableTile(t) || used.has(posKey(nc, nr))) {
            ok = false;
            break;
          }
          positions.push({ col: nc, row: nr });
        }
        if (!ok) continue;

        for (let i = 0; i < positions.length; i++) {
          const p = positions[i];
          const digit = chain[i];
          if (!p || digit === undefined) continue;
          const tile = getTile(grid, p);
          if (tile && isSelectableTile(tile)) {
            tile.value = digit;
            tile.colorId = DIGIT_PALETTE[digit];
            tile.operator = '+';
            used.add(posKey(p.col, p.row));
          }
        }
        injected++;
        break;
      }
    }
  }

  return injected > 0;
}

/**
 * Pick an achievable Endless target base from `[7..15]`,
 * preferring one different from `excludeTarget` with at least 2 valid moves.
 */
export function pickEndlessTarget(
  grid: BoardGrid,
  excludeTarget?: number,
  rng: () => number = Math.random,
): number {
  const candidates = [...ENDLESS_TARGETS];
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = candidates[i];
    const b = candidates[j];
    if (a !== undefined && b !== undefined) {
      candidates[i] = b;
      candidates[j] = a;
    }
  }

  const preferred = candidates.filter((t) => t !== excludeTarget);
  for (const target of preferred) {
    if (countValidMoves(grid, { kind: 'multiples', base: target }, 2) >= 2) {
      return target;
    }
  }
  for (const target of preferred) {
    if (hasValidMove(grid, { kind: 'multiples', base: target })) {
      return target;
    }
  }
  for (const target of candidates) {
    if (hasValidMove(grid, { kind: 'multiples', base: target })) {
      return target;
    }
  }
  return 10;
}

/**
 * Reshuffle selectable tiles' `(value, operator)` pairs until at least `minSolutions` valid moves exist.
 * Falls back to theorem-aware chain injection if random shuffles fall short.
 */
export function shuffleBoard(
  grid: BoardGrid,
  rule: NumberTheoryRule,
  rng: () => number = Math.random,
  minSolutions = 2,
): boolean {
  const selectable: Array<Tile & { value: Digit; colorId: TileColorId }> = [];
  for (const row of grid) {
    for (const tile of row) {
      if (isSelectableTile(tile)) {
        selectable.push(tile);
      }
    }
  }

  if (selectable.length < 2) {
    return false;
  }

  for (let attempt = 0; attempt < 30; attempt++) {
    const payload = selectable.map((t) => ({ value: t.value, operator: t.operator }));
    for (let i = payload.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = payload[i];
      const swapVal = payload[j];
      if (tmp !== undefined && swapVal !== undefined) {
        payload[i] = swapVal;
        payload[j] = tmp;
      }
    }

    for (let i = 0; i < selectable.length; i++) {
      const tile = selectable[i];
      const entry = payload[i];
      if (tile && entry) {
        tile.value = entry.value;
        tile.colorId = DIGIT_PALETTE[entry.value];
        tile.operator = entry.operator;
      }
    }

    if (countValidMoves(grid, rule, minSolutions) >= minSolutions) {
      return true;
    }
  }

  return injectValidMovesForRule(grid, rule, minSolutions);
}

/**
 * Create a playable board with progressive operators, guaranteeing at least 3 valid moves for `rule`.
 */
export function createBoard(
  gridSize: number,
  difficulty: Difficulty,
  rule: NumberTheoryRule = { kind: 'multiples', base: 10 },
  operatorConfig: OperatorConfig = ADD_ONLY_OPERATORS,
  obstacles: readonly ObstaclePlacement[] = [],
  rng: () => number = Math.random,
  startingTileId = 1,
  countdownSpawns: readonly CountdownSpawn[] = [],
): { grid: BoardGrid; nextTileId: number } {
  const obstacleMap = new Map<string, ObstaclePlacement['type']>();
  for (const obs of obstacles) {
    obstacleMap.set(posKey(obs.col, obs.row), obs.type);
  }
  const countdownMap = new Map<string, number>();
  for (const cs of countdownSpawns) {
    countdownMap.set(posKey(cs.col, cs.row), cs.turns);
  }

  let nextTileId = startingTileId;
  const grid: BoardGrid = [];

  for (let row = 0; row < gridSize; row++) {
    const rowTiles: (Tile | null)[] = [];
    for (let col = 0; col < gridSize; col++) {
      const key = posKey(col, row);
      const obstacle = obstacleMap.get(key);
      if (obstacle === 'stone') {
        rowTiles.push(createStoneTile(nextTileId++, col, row));
      } else if (obstacle === 'key') {
        rowTiles.push(createKeyTile(nextTileId++, col, row));
      } else {
        const digit = pickSmartDigit(difficulty, rng);
        const countdown = countdownMap.get(key);
        rowTiles.push(
          createNumberTile(nextTileId++, col, row, digit, {
            operator: '+',
            ...(obstacle === 'ice' ? { obstacle: 'ice' as const } : {}),
            ...(countdown !== undefined ? { countdown } : {}),
          }),
        );
      }
    }
    grid.push(rowTiles);
  }

  if (operatorConfig.nonAddRatio > 0) {
    const selectable: Array<Tile & { value: Digit; colorId: TileColorId }> = [];
    for (const row of grid) {
      for (const tile of row) {
        if (isSelectableTile(tile)) {
          selectable.push(tile);
        }
      }
    }

    const targetNonAdd = Math.round(selectable.length * Math.min(0.3, operatorConfig.nonAddRatio));
    const shuffled = [...selectable];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const a = shuffled[i];
      const b = shuffled[j];
      if (a !== undefined && b !== undefined) {
        shuffled[i] = b;
        shuffled[j] = a;
      }
    }

    const assignedTiles = new Set<Tile>();
    let assigned = 0;

    // First pass: guarantee at least one tile for each allowed non-addition operator when possible.
    const allowedNonAdd = operatorConfig.allowed.filter(
      (op): op is Exclude<TileOperator, '+'> => op !== '+',
    );
    for (const op of allowedNonAdd) {
      if (assigned >= targetNonAdd) break;
      const candidate = shuffled.find((tile) => {
        if (assignedTiles.has(tile)) return false;
        if (op === '*' && tile.value < 2) return false;
        if (op === '/' && (tile.value < 2 || tile.value > 4)) return false;
        return true;
      });
      if (candidate) {
        candidate.operator = op;
        assignedTiles.add(candidate);
        assigned++;
      }
    }

    // Second pass: fill remaining target slots using weighted eligible operators.
    for (const tile of shuffled) {
      if (assigned >= targetNonAdd) break;
      if (assignedTiles.has(tile)) continue;
      const op = pickWeightedNonAddOperator(tile.value, operatorConfig, rng);
      if (op !== '+') {
        tile.operator = op;
        assignedTiles.add(tile);
        assigned++;
      }
    }
  }

  if (countValidMoves(grid, rule, 3) < 3) {
    shuffleBoard(grid, rule, rng, 3);
  }

  return { grid, nextTileId };
}

function getAllowedChunkSumsForRule(rule: NumberTheoryRule): readonly number[] {
  switch (rule.kind) {
    case 'fibonacci':
      return [8, 13];
    case 'primes':
      return [11, 13];
    case 'squares':
      return [9];
    case 'multiples':
      return CHUNKS_BY_SUM[rule.base] ? [rule.base] : [10];
  }
}

/**
 * Deterministically generate a 100% solvable `noRefill` Clear-the-Board puzzle for any theorem rule.
 * Walks a serpentine Hamiltonian path and partitions every cell into exact additive chunks (`2..4` tiles).
 */
export function createSolvableClearBoard(
  gridSize: number,
  seed: number,
  rule: NumberTheoryRule = { kind: 'multiples', base: 10 },
  icePositions: readonly GridPos[] = [],
  startingTileId = 1,
): { grid: BoardGrid; nextTileId: number } {
  const rng = createSeededRng(seed);
  const path: GridPos[] = [];
  for (let row = 0; row < gridSize; row++) {
    if (row % 2 === 0) {
      for (let col = 0; col < gridSize; col++) {
        path.push({ col, row });
      }
    } else {
      for (let col = gridSize - 1; col >= 0; col--) {
        path.push({ col, row });
      }
    }
  }

  const sums = getAllowedChunkSumsForRule(rule);
  const iceSet = new Set<string>(icePositions.map((p) => posKey(p.col, p.row)));
  const grid: BoardGrid = Array.from({ length: gridSize }, () =>
    Array.from({ length: gridSize }, () => null),
  );

  let nextTileId = startingTileId;
  let index = 0;

  while (index < path.length) {
    const remaining = path.length - index;
    let chunkLen: 2 | 3 | 4;

    if (remaining <= 4) {
      chunkLen = remaining as 2 | 3 | 4;
    } else if (remaining === 5) {
      chunkLen = rng() < 0.5 ? 3 : 2;
    } else if (remaining === 6) {
      chunkLen = rng() < 0.6 ? 3 : 4;
    } else {
      const roll = rng();
      if (roll < 0.45) chunkLen = 3;
      else if (roll < 0.85) chunkLen = 4;
      else chunkLen = 2;
    }

    // Choose a target sum compatible with chunkLen (13 only works for lengths 3..4 with digits 1..6).
    const compatibleSums = sums.filter((s) => !(s === 13 && chunkLen === 2));
    const chosenSum = compatibleSums[Math.floor(rng() * compatibleSums.length)] ?? compatibleSums[0] ?? 10;
    const table = CHUNKS_BY_SUM[chosenSum] ?? CHUNKS_BY_SUM[10];
    const combos = table?.[chunkLen] ?? [[5, 5]];
    const combo = combos[Math.floor(rng() * combos.length)] ?? combos[0];
    const shuffledCombo: Digit[] = combo ? [...combo] : [];

    for (let i = shuffledCombo.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const a = shuffledCombo[i];
      const b = shuffledCombo[j];
      if (a !== undefined && b !== undefined) {
        shuffledCombo[i] = b;
        shuffledCombo[j] = a;
      }
    }

    for (let offset = 0; offset < chunkLen; offset++) {
      const pos = path[index + offset];
      const digit = shuffledCombo[offset] ?? 5;
      if (!pos) continue;
      const isIce = iceSet.has(posKey(pos.col, pos.row));
      setTile(
        grid,
        pos,
        createNumberTile(nextTileId++, pos.col, pos.row, digit, {
          operator: '+',
          ...(isIce ? { obstacle: 'ice' as const } : {}),
        }),
      );
    }

    index += chunkLen;
  }

  return { grid, nextTileId };
}

/** Return true if two positions can be exchanged with Tactical Swap. */
export function canSwapTiles(grid: BoardGrid, a: GridPos, b: GridPos): boolean {
  if (!isOrthogonalAdjacent(a, b)) {
    return false;
  }
  const tileA = getTile(grid, a);
  const tileB = getTile(grid, b);
  return isSwappableTile(tileA) && isSwappableTile(tileB);
}

/** Swap two orthogonally adjacent swappable tiles (numbers and/or keys). */
export function executeTacticalSwap(grid: BoardGrid, a: GridPos, b: GridPos): boolean {
  if (!canSwapTiles(grid, a, b)) {
    return false;
  }
  const tileA = getTile(grid, a);
  const tileB = getTile(grid, b);
  if (!tileA || !tileB) {
    return false;
  }

  setTile(grid, a, tileB);
  setTile(grid, b, tileA);
  return true;
}

function compactAndRefill(
  grid: BoardGrid,
  options: {
    difficulty: Difficulty;
    nextTileId: number;
    operatorConfig: OperatorConfig;
    noRefill: boolean;
    spawnIceChance: number;
    spawnCountdownTurns?: number;
    rng: () => number;
  },
): { falls: TileMoveAnimationMeta[]; nextTileId: number; spawnedIds: Set<number> } {
  const falls: TileMoveAnimationMeta[] = [];
  const spawnedIds = new Set<number>();
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  let nextTileId = options.nextTileId;
  let iceCount = countIceTiles(grid);
  let activeCountdowns = countCountdownTiles(grid);
  let countdownToSpawn =
    !options.noRefill &&
    options.spawnCountdownTurns !== undefined &&
    options.spawnCountdownTurns > 0 &&
    activeCountdowns < MAX_ACTIVE_COUNTDOWNS;

  for (let col = 0; col < width; col++) {
    let writeRow = height - 1;
    for (let readRow = height - 1; readRow >= 0; readRow--) {
      const tile = grid[readRow]?.[col] ?? null;
      if (tile !== null) {
        if (writeRow !== readRow) {
          setTile(grid, { col, row: writeRow }, tile);
          setTile(grid, { col, row: readRow }, null);
          falls.push({
            tileId: tile.id,
            fromRow: readRow,
            toRow: writeRow,
            col,
            isNew: false,
          });
        }
        writeRow--;
      }
    }

    if (options.noRefill) {
      continue;
    }

    const emptyCount = writeRow + 1;
    for (let row = writeRow; row >= 0; row--) {
      let countdown: number | undefined;
      if (countdownToSpawn && activeCountdowns < MAX_ACTIVE_COUNTDOWNS) {
        countdown = options.spawnCountdownTurns;
        activeCountdowns++;
        countdownToSpawn = false;
      }

      const shouldSpawnIce =
        countdown === undefined &&
        options.spawnIceChance > 0 &&
        iceCount < MAX_ENDLESS_ICE &&
        options.rng() < options.spawnIceChance;
      if (shouldSpawnIce) {
        iceCount++;
      }

      const digit = pickSmartDigit(options.difficulty, options.rng);
      const operator = pickTileOperator(digit, options.operatorConfig, options.rng);
      const newTile = createNumberTile(nextTileId++, col, row, digit, {
        operator,
        ...(shouldSpawnIce ? { obstacle: 'ice' as const } : {}),
        ...(countdown !== undefined ? { countdown } : {}),
      });
      setTile(grid, { col, row }, newTile);
      spawnedIds.add(newTile.id);
      falls.push({
        tileId: newTile.id,
        fromRow: row - emptyCount - 0.5,
        toRow: row,
        col,
        isNew: true,
      });
    }
  }

  return { falls, nextTileId, spawnedIds };
}

/**
 * Collect any `'key'` tiles resting on the bottom row, compacting/refilling repeatedly
 * in case another key drops straight onto the bottom row.
 */
export function collectBottomRowKeys(
  grid: BoardGrid,
  options: CollectKeysOptions,
): CollectKeysResult {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const bottomRow = height - 1;
  const collectedPositions: GridPos[] = [];
  const allFalls: TileMoveAnimationMeta[] = [];
  let nextTileId = options.nextTileId;
  const rng = options.rng ?? Math.random;

  if (bottomRow < 0) {
    return { collectedPositions, falls: allFalls, nextTileId };
  }

  while (true) {
    const found: GridPos[] = [];
    for (let col = 0; col < width; col++) {
      const tile = grid[bottomRow]?.[col] ?? null;
      if (tile?.obstacle === 'key') {
        found.push({ col, row: bottomRow });
      }
    }

    if (found.length === 0) {
      break;
    }

    for (const pos of found) {
      setTile(grid, pos, null);
      collectedPositions.push(pos);
    }

    const step = compactAndRefill(grid, {
      difficulty: options.difficulty,
      nextTileId,
      operatorConfig: options.operatorConfig ?? ADD_ONLY_OPERATORS,
      noRefill: options.noRefill ?? false,
      spawnIceChance: 0,
      rng,
    });
    nextTileId = step.nextTileId;
    allFalls.push(...step.falls);
  }

  return { collectedPositions, falls: allFalls, nextTileId };
}

/** Convenience wrapper used right after Tactical Swap in case a Key was swapped to the bottom row. */
export function collectKeysAfterSwap(
  grid: BoardGrid,
  options: CollectKeysOptions,
): CollectKeysResult {
  return collectBottomRowKeys(grid, options);
}

function countIceTiles(grid: BoardGrid): number {
  let count = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (tile?.obstacle === 'ice') {
        count++;
      }
    }
  }
  return count;
}

function countCountdownTiles(grid: BoardGrid): number {
  let count = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (tile && tile.countdown !== undefined) {
        count++;
      }
    }
  }
  return count;
}

function getSpecialTargets(grid: BoardGrid, tile: Tile): GridPos[] {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const targets: GridPos[] = [];

  if (tile.special === 'line_clear') {
    if (tile.lineOrientation === 'col') {
      for (let r = 0; r < height; r++) {
        targets.push({ col: tile.col, row: r });
      }
    } else {
      for (let c = 0; c < width; c++) {
        targets.push({ col: c, row: tile.row });
      }
    }
  } else if (tile.special === 'bomb') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nc = tile.col + dc;
        const nr = tile.row + dr;
        if (isInBounds(grid, nc, nr)) {
          targets.push({ col: nc, row: nr });
        }
      }
    }
  }

  return targets;
}

/**
 * Resolve a player selection against `grid` using the active NumberTheoryRule and sequential operators.
 */
export function resolveMove(
  grid: BoardGrid,
  selection: SelectionState,
  options: ResolveMoveOptions,
): { resolution: MoveResolution | null; nextTileId: number } {
  const { path, isLoop, loopAnchor } = selection;
  const rng = options.rng ?? Math.random;
  const noRefill = options.noRefill ?? false;
  let nextTileId = options.nextTileId;

  if (path.length < 2) {
    return { resolution: null, nextTileId };
  }

  const operands: PathOperand[] = [];
  const pathKeySet = new Set<string>();
  for (const pos of path) {
    const tile = getTile(grid, pos);
    if (!isSelectableTile(tile)) {
      return { resolution: null, nextTileId };
    }
    const key = posKey(pos.col, pos.row);
    if (pathKeySet.has(key)) {
      return { resolution: null, nextTileId };
    }
    pathKeySet.add(key);
    operands.push({ value: tile.value, operator: tile.operator });
  }

  const classification = classifyMove(operands, isLoop, options.rule);
  if (!classification.valid) {
    return { resolution: null, nextTileId };
  }

  const clearSet = new Set<string>();
  const thawSet = new Set<string>();
  const stoneShatterSet = new Set<string>();
  const detonationWaves: DetonationWave[] = [];
  const detonatedKeys = new Set<string>();
  const blastQueue: Array<{ pos: GridPos; wave: number; fromSpecial: boolean }> = [];

  const markHit = (pos: GridPos, fromSpecial: boolean): boolean => {
    const tile = getTile(grid, pos);
    if (!tile || tile.obstacle === 'key') return false;
    const key = posKey(pos.col, pos.row);

    if (tile.obstacle === 'stone') {
      if (fromSpecial && !stoneShatterSet.has(key)) {
        stoneShatterSet.add(key);
        clearSet.add(key);
        return true;
      }
      return false;
    }

    if (tile.obstacle === 'ice') {
      if (!thawSet.has(key) && !clearSet.has(key)) {
        thawSet.add(key);
        return true;
      }
      return false;
    }

    const newlyCleared = !clearSet.has(key);
    if (newlyCleared) {
      clearSet.add(key);
    }

    if (tile.special && !detonatedKeys.has(key)) {
      detonatedKeys.add(key);
      blastQueue.push({ pos: { col: tile.col, row: tile.row }, wave: 1, fromSpecial: true });
    }

    return newlyCleared;
  };

  // 1. Direct path tiles.
  for (const pos of path) {
    markHit(pos, false);
  }

  // 2. Closed Loop Burst: hit every selectable tile matching loopAnchor's digit.
  if (isLoop && loopAnchor) {
    const anchorTile = getTile(grid, loopAnchor);
    if (isSelectableTile(anchorTile)) {
      const targetDigit = anchorTile.value;
      const loopCleared: GridPos[] = [];
      for (let r = 0; r < grid.length; r++) {
        const row = grid[r];
        if (!row) continue;
        for (let c = 0; c < row.length; c++) {
          const tile = row[c];
          if (tile && tile.obstacle !== 'stone' && tile.obstacle !== 'key' && tile.value === targetDigit) {
            const p = { col: c, row: r };
            if (markHit(p, false)) {
              loopCleared.push(p);
            }
          }
        }
      }
      detonationWaves.push({
        wave: 0,
        source: { col: loopAnchor.col, row: loopAnchor.row },
        type: 'loop_burst',
        cleared: loopCleared,
      });
    }
  }

  // 3. BFS chain detonations for special pieces (keys are immune).
  let queueIndex = 0;
  while (queueIndex < blastQueue.length) {
    const item = blastQueue[queueIndex++];
    if (!item) break;
    const sourceTile = getTile(grid, item.pos);
    if (!sourceTile || !sourceTile.special) continue;

    const waveCleared: GridPos[] = [];
    const targets = getSpecialTargets(grid, sourceTile);
    for (const target of targets) {
      const targetTile = getTile(grid, target);
      if (!targetTile || targetTile.obstacle === 'key') continue;
      const tKey = posKey(target.col, target.row);
      const alreadyQueued = detonatedKeys.has(tKey);

      if (targetTile.obstacle === 'stone') {
        if (!stoneShatterSet.has(tKey)) {
          stoneShatterSet.add(tKey);
          clearSet.add(tKey);
          waveCleared.push(target);
        }
      } else if (targetTile.obstacle === 'ice') {
        if (!thawSet.has(tKey) && !clearSet.has(tKey)) {
          thawSet.add(tKey);
          waveCleared.push(target);
        }
      } else {
        if (!clearSet.has(tKey)) {
          clearSet.add(tKey);
          waveCleared.push(target);
        }
        if (targetTile.special && !alreadyQueued) {
          detonatedKeys.add(tKey);
          blastQueue.push({
            pos: { col: target.col, row: target.row },
            wave: item.wave + 1,
            fromSpecial: true,
          });
        }
      }
    }

    detonationWaves.push({
      wave: item.wave,
      source: item.pos,
      type: sourceTile.special,
      ...(sourceTile.special === 'line_clear'
        ? { lineOrientation: sourceTile.lineOrientation ?? 'row' }
        : {}),
      cleared: waveCleared,
    });
  }

  // 4. Shatter stones orthogonally adjacent to any cleared numbered tile.
  const snapshotClearedKeys = Array.from(clearSet);
  for (const key of snapshotClearedKeys) {
    const tile = findByKey(grid, key);
    if (!tile || tile.obstacle === 'stone' || tile.obstacle === 'key') continue;

    for (const dir of ORTHOGONAL_DIRS) {
      const np = { col: tile.col + dir.col, row: tile.row + dir.row };
      const neighbor = getTile(grid, np);
      if (neighbor?.obstacle === 'stone') {
        const nKey = posKey(np.col, np.row);
        if (!stoneShatterSet.has(nKey)) {
          stoneShatterSet.add(nKey);
          clearSet.add(nKey);
        }
      }
    }
  }

  // 5. Snapshot cleared tiles, colorsClearedDelta, golden clears, and defused countdowns BEFORE deletion.
  const clearedTiles: Tile[] = [];
  const colorsClearedDelta: Partial<Record<TileColorId, number>> = {};
  const clearedGoldenCells: GridPos[] = [];
  const defusedCountdowns: GridPos[] = [];

  for (const key of clearSet) {
    const tile = findByKey(grid, key);
    if (!tile) continue;
    clearedTiles.push({ ...tile });

    if (tile.colorId !== null) {
      colorsClearedDelta[tile.colorId] = (colorsClearedDelta[tile.colorId] ?? 0) + 1;

      if (options.goldenCells?.has(key)) {
        options.goldenCells.delete(key);
        clearedGoldenCells.push({ col: tile.col, row: tile.row });
      }
    }

    if (tile.countdown !== undefined) {
      defusedCountdowns.push({ col: tile.col, row: tile.row });
    }
  }

  // Thaw ice tiles (keep tile on board, do NOT count as cleared or golden cleared).
  const thawedPositions: GridPos[] = [];
  for (const key of thawSet) {
    const tile = findByKey(grid, key);
    if (!tile) continue;
    delete tile.obstacle;
    thawedPositions.push({ col: tile.col, row: tile.row });
  }

  const shatteredStones: GridPos[] = [];
  for (const key of stoneShatterSet) {
    const tile = findByKey(grid, key);
    if (!tile) continue;
    shatteredStones.push({ col: tile.col, row: tile.row });
  }

  // 6. Delete cleared tiles from grid.
  for (const tile of clearedTiles) {
    setTile(grid, { col: tile.col, row: tile.row }, null);
  }

  // 7. Spawn earned special piece at the last position of the drag path.
  let spawnedSpecial: MoveResolution['spawnedSpecial'];
  const specialAllowed =
    !noRefill &&
    classification.spawnSpecial !== undefined &&
    (!options.allowedSpecialPieces || options.allowedSpecialPieces.includes(classification.spawnSpecial));
  if (classification.spawnSpecial && specialAllowed) {
    const lastPos = path[path.length - 1];
    const prevPos = path[path.length - 2];
    if (lastPos) {
      const lineOrientation: LineOrientation | undefined =
        classification.spawnSpecial === 'line_clear'
          ? prevPos && lastPos.col !== prevPos.col
            ? 'row'
            : 'col'
          : undefined;

      const existing = getTile(grid, lastPos);
      if (existing && isSelectableTile(existing)) {
        existing.special = classification.spawnSpecial;
        if (lineOrientation) {
          existing.lineOrientation = lineOrientation;
        } else {
          delete existing.lineOrientation;
        }
      } else {
        const lastSnapshot = clearedTiles.find((t) => posEquals(t, lastPos) && t.value !== null);
        const digit: Digit =
          lastSnapshot && lastSnapshot.value !== null
            ? lastSnapshot.value
            : pickSmartDigit(options.difficulty, rng);

        const created = createNumberTile(nextTileId++, lastPos.col, lastPos.row, digit, {
          operator: '+',
          special: classification.spawnSpecial,
          ...(lineOrientation ? { lineOrientation } : {}),
        });
        setTile(grid, lastPos, created);
      }

      spawnedSpecial = {
        pos: { col: lastPos.col, row: lastPos.row },
        type: classification.spawnSpecial,
        ...(lineOrientation ? { lineOrientation } : {}),
      };
    }
  }

  // 8. Gravity compaction + top refills (skipped when noRefill is true).
  const firstCompact = compactAndRefill(grid, {
    difficulty: options.difficulty,
    nextTileId,
    operatorConfig: options.operatorConfig,
    noRefill,
    spawnIceChance: options.spawnIceChance ?? 0,
    ...(options.spawnCountdownTurns !== undefined
      ? { spawnCountdownTurns: options.spawnCountdownTurns }
      : {}),
    rng,
  });
  nextTileId = firstCompact.nextTileId;
  const falls: TileMoveAnimationMeta[] = [...firstCompact.falls];

  // 9. Collect any keys resting on the bottom row.
  const keyResult = collectBottomRowKeys(grid, {
    difficulty: options.difficulty,
    nextTileId,
    operatorConfig: options.operatorConfig,
    noRefill,
    rng,
  });
  nextTileId = keyResult.nextTileId;
  falls.push(...keyResult.falls);

  // 10. Tick all surviving countdown tiles (skipping newly spawned ones from this turn).
  const expiredCountdowns: GridPos[] = [];
  for (const row of grid) {
    for (const tile of row) {
      if (!tile || tile.countdown === undefined || firstCompact.spawnedIds.has(tile.id)) {
        continue;
      }
      tile.countdown -= 1;
      if (tile.countdown <= 0) {
        tile.value = null;
        tile.colorId = null;
        tile.operator = '+';
        tile.obstacle = 'stone';
        delete tile.countdown;
        delete tile.special;
        delete tile.lineOrientation;
        expiredCountdowns.push({ col: tile.col, row: tile.row });
      }
    }
  }
  const countdownPenaltyMoves = expiredCountdowns.length * 2;

  // Score calculation.
  const extraClearedCount = Math.max(0, clearedTiles.length - path.length);
  const totalScore =
    classification.score +
    extraClearedCount * EXTRA_TILE_BONUS +
    defusedCountdowns.length * DEFUSE_BONUS +
    keyResult.collectedPositions.length * KEY_COLLECT_BONUS;

  // 11. Deadlock check: auto-shuffle only on refilling boards.
  let didShuffle = false;
  let noValidMovesLeft = false;
  if (noRefill) {
    noValidMovesLeft = countRemainingNumberTiles(grid) > 0 && !hasValidMove(grid, options.rule);
  } else if (!hasValidMove(grid, options.rule)) {
    didShuffle = shuffleBoard(grid, options.rule, rng, 2);
  }

  return {
    resolution: {
      classification,
      clearedTiles,
      thawedPositions,
      shatteredStones,
      clearedGoldenCells,
      collectedKeys: keyResult.collectedPositions,
      defusedCountdowns,
      expiredCountdowns,
      countdownPenaltyMoves,
      ...(spawnedSpecial ? { spawnedSpecial } : {}),
      detonationWaves,
      colorsClearedDelta,
      totalScore,
      falls,
      didShuffle,
      noValidMovesLeft,
    },
    nextTileId,
  };
}

function findByKey(grid: BoardGrid, key: string): Tile | null {
  const [colStr, rowStr] = key.split(',');
  const col = Number(colStr);
  const row = Number(rowStr);
  if (Number.isNaN(col) || Number.isNaN(row)) {
    return null;
  }
  return getTile(grid, { col, row });
}
