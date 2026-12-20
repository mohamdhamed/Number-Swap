import { DIGIT_PALETTE } from './palette';
import { classifyMove, isOrthogonalAdjacent, posEquals } from './rules';
import type {
  Digit,
  GridPos,
  LineOrientation,
  MoveClassification,
  ObstaclePlacement,
  SelectionState,
  SpecialPieceType,
  Tile,
  TileColorId,
} from './types';

export type BoardGrid = (Tile | null)[][];

export type Difficulty = 'easy' | 'medium' | 'hard';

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
  spawnedSpecial?: {
    pos: GridPos;
    type: SpecialPieceType;
    lineOrientation?: LineOrientation;
  };
  detonationWaves: DetonationWave[];
  colorsClearedDelta: Partial<Record<TileColorId, number>>;
  /** Total score earned including +10 bonus for each extra tile cleared by blasts/loops/stones. */
  totalScore: number;
  falls: TileMoveAnimationMeta[];
  didShuffle: boolean;
}

export interface ResolveMoveOptions {
  difficulty: Difficulty;
  nextTileId: number;
  spawnIceChance?: number;
  allowedSpecialPieces?: readonly SpecialPieceType[];
  rng?: () => number;
}

const ORTHOGONAL_DIRS: readonly GridPos[] = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
];

const EXTRA_TILE_BONUS = 10;
const MAX_ENDLESS_ICE = 4;

/** Weighted digit tables tuned so harder modes reduce free `5` pairs and reward longer chains. */
const DIGIT_WEIGHTS: Readonly<Record<Difficulty, readonly number[]>> = {
  // Digits:     1,  2,  3,  4,  5,  6,  7,  8,  9
  easy: [10, 12, 13, 13, 14, 12, 10, 8, 8],
  medium: [12, 13, 13, 12, 9, 11, 11, 10, 9],
  hard: [14, 14, 13, 11, 6, 10, 11, 11, 10],
};

function posKey(col: number, row: number): string {
  return `${col},${row}`;
}

function isInBounds(grid: BoardGrid, col: number, row: number): boolean {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  return row >= 0 && row < height && col >= 0 && col < width;
}

/** Pick a digit (1..9) using difficulty-tuned weights. */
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
  return 5;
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

/** Create a numbered tile with consistent 1:1 color mapping. */
export function createNumberTile(
  id: number,
  col: number,
  row: number,
  value: Digit,
  options?: { obstacle?: 'ice'; special?: SpecialPieceType; lineOrientation?: LineOrientation },
): Tile {
  const tile: Tile = {
    id,
    value,
    colorId: DIGIT_PALETTE[value],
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
  return tile;
}

/** Create an unselectable obsidian stone tile. */
export function createStoneTile(id: number, col: number, row: number): Tile {
  return {
    id,
    value: null,
    colorId: null,
    col,
    row,
    obstacle: 'stone',
  };
}

/** Return true if a tile can be dragged or swapped by the player. */
export function isSelectableTile(tile: Tile | null): tile is Tile & { value: Digit; colorId: TileColorId } {
  return tile !== null && tile.obstacle !== 'stone' && tile.value !== null && tile.colorId !== null;
}

/**
 * Bounded orthogonal DFS checking whether at least one valid move (length 2..4, sum % 10 === 0)
 * exists on the board.
 */
export function hasValidMove(grid: BoardGrid): boolean {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;

  const visited = new Set<string>();

  function dfs(col: number, row: number, depth: number, sum: number): boolean {
    if (depth >= 2 && sum > 0 && sum % 10 === 0) {
      return true;
    }
    if (depth >= 4) {
      return false;
    }

    for (const dir of ORTHOGONAL_DIRS) {
      const nc = col + dir.col;
      const nr = row + dir.row;
      if (!isInBounds(grid, nc, nr)) continue;

      const key = posKey(nc, nr);
      if (visited.has(key)) continue;

      const nextTile = grid[nr]?.[nc] ?? null;
      if (!isSelectableTile(nextTile)) continue;

      visited.add(key);
      if (dfs(nc, nr, depth + 1, sum + nextTile.value)) {
        return true;
      }
      visited.delete(key);
    }

    return false;
  }

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const tile = grid[row]?.[col] ?? null;
      if (!isSelectableTile(tile)) continue;

      const key = posKey(col, row);
      visited.clear();
      visited.add(key);
      if (dfs(col, row, 1, tile.value)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Reshuffle digits of all non-stone tiles until at least one valid move exists.
 * Falls back to placing a guaranteed complementary pair summing to 10 on adjacent non-stone tiles.
 */
export function shuffleBoard(grid: BoardGrid, rng: () => number = Math.random): boolean {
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

  for (let attempt = 0; attempt < 25; attempt++) {
    const values = selectable.map((t) => t.value);
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = values[i];
      const swapVal = values[j];
      if (tmp !== undefined && swapVal !== undefined) {
        values[i] = swapVal;
        values[j] = tmp;
      }
    }

    for (let i = 0; i < selectable.length; i++) {
      const tile = selectable[i];
      const val = values[i];
      if (tile && val !== undefined) {
        tile.value = val;
        tile.colorId = DIGIT_PALETTE[val];
      }
    }

    if (hasValidMove(grid)) {
      return true;
    }
  }

  // Deterministic fallback: force two orthogonally adjacent selectable tiles to sum to 10.
  for (const a of selectable) {
    for (const dir of ORTHOGONAL_DIRS) {
      const b = getTile(grid, { col: a.col + dir.col, row: a.row + dir.row });
      if (isSelectableTile(b)) {
        const complement = (10 - a.value) as Digit;
        if (complement >= 1 && complement <= 9) {
          b.value = complement;
          b.colorId = DIGIT_PALETTE[complement];
          return true;
        }
      }
    }
  }

  return false;
}

/** Create a new playable grid with optional obstacle placements, guaranteed to have a valid move. */
export function createBoard(
  gridSize: number,
  difficulty: Difficulty,
  obstacles: readonly ObstaclePlacement[] = [],
  rng: () => number = Math.random,
  startingTileId = 1,
): { grid: BoardGrid; nextTileId: number } {
  const obstacleMap = new Map<string, ObstaclePlacement['type']>();
  for (const obs of obstacles) {
    obstacleMap.set(posKey(obs.col, obs.row), obs.type);
  }

  let nextTileId = startingTileId;
  const grid: BoardGrid = [];

  for (let row = 0; row < gridSize; row++) {
    const rowTiles: (Tile | null)[] = [];
    for (let col = 0; col < gridSize; col++) {
      const obstacle = obstacleMap.get(posKey(col, row));
      if (obstacle === 'stone') {
        rowTiles.push(createStoneTile(nextTileId++, col, row));
      } else {
        const digit = pickSmartDigit(difficulty, rng);
        rowTiles.push(
          createNumberTile(nextTileId++, col, row, digit, obstacle === 'ice' ? { obstacle: 'ice' } : undefined),
        );
      }
    }
    grid.push(rowTiles);
  }

  if (!hasValidMove(grid)) {
    shuffleBoard(grid, rng);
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
  return isSelectableTile(tileA) && isSelectableTile(tileB);
}

/** Swap two orthogonally adjacent non-stone tiles and update their coordinates. */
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
 * Resolve a player selection against `grid`:
 * 1. Validate path and classify move via the Rule-of-10 Escalator.
 * 2. Collect path clears/thaws, optional Loop Burst clears, BFS special-piece chain waves, and stone shatters.
 * 3. Snapshot all cleared tiles and compute `colorsClearedDelta` BEFORE deleting from `grid`.
 * 4. Spawn any earned special piece at the last dragged cell.
 * 5. Apply gravity compaction and spawn top refills (recording animation metadata).
 * 6. Detect deadlock and auto-shuffle if needed.
 */
export function resolveMove(
  grid: BoardGrid,
  selection: SelectionState,
  options: ResolveMoveOptions,
): { resolution: MoveResolution | null; nextTileId: number } {
  const { path, isLoop, loopAnchor } = selection;
  const rng = options.rng ?? Math.random;
  let nextTileId = options.nextTileId;

  if (path.length < 2) {
    return { resolution: null, nextTileId };
  }

  const values: number[] = [];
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
    values.push(tile.value);
  }

  const classification = classifyMove(values, isLoop);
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
    if (!tile) return false;
    const key = posKey(pos.col, pos.row);

    if (tile.obstacle === 'stone') {
      if (fromSpecial) {
        if (!stoneShatterSet.has(key)) {
          stoneShatterSet.add(key);
          clearSet.add(key);
          return true;
        }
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

  // 2. Closed Loop Burst: hit every non-stone tile matching loopAnchor's digit.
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
          if (tile && tile.obstacle !== 'stone' && tile.value === targetDigit) {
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

  // 3. BFS chain detonations for special pieces.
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
      if (!targetTile) continue;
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
    if (!tile || tile.obstacle === 'stone') continue;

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

  // 5. Snapshot cleared tiles & colorsClearedDelta BEFORE mutating grid.
  const clearedTiles: Tile[] = [];
  const colorsClearedDelta: Partial<Record<TileColorId, number>> = {};

  for (const key of clearSet) {
    const tile = findByKey(grid, key);
    if (!tile) continue;
    clearedTiles.push({ ...tile });
    if (tile.colorId !== null) {
      colorsClearedDelta[tile.colorId] = (colorsClearedDelta[tile.colorId] ?? 0) + 1;
    }
  }

  // Thaw ice tiles (keep tile on board, do NOT count as cleared).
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

  // Bonus score for extra tiles cleared beyond the original path tiles.
  const extraClearedCount = Math.max(0, clearedTiles.length - path.length);
  const totalScore = classification.score + extraClearedCount * EXTRA_TILE_BONUS;

  // 8. Gravity compaction + top refills.
  const falls: TileMoveAnimationMeta[] = [];
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  let iceCount = countIceTiles(grid);
  const spawnIceChance = options.spawnIceChance ?? 0;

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

    const emptyCount = writeRow + 1;
    for (let row = writeRow; row >= 0; row--) {
      const shouldSpawnIce =
        spawnIceChance > 0 && iceCount < MAX_ENDLESS_ICE && rng() < spawnIceChance;
      if (shouldSpawnIce) {
        iceCount++;
      }

      const digit = pickSmartDigit(options.difficulty, rng);
      const newTile = createNumberTile(
        nextTileId++,
        col,
        row,
        digit,
        shouldSpawnIce ? { obstacle: 'ice' } : undefined,
      );
      setTile(grid, { col, row }, newTile);
      falls.push({
        tileId: newTile.id,
        fromRow: row - emptyCount - 0.5,
        toRow: row,
        col,
        isNew: true,
      });
    }
  }

  // 9. Deadlock detection & auto-shuffle.
  let didShuffle = false;
  if (!hasValidMove(grid)) {
    didShuffle = shuffleBoard(grid, rng);
  }

  return {
    resolution: {
      classification,
      clearedTiles,
      thawedPositions,
      shatteredStones,
      ...(spawnedSpecial ? { spawnedSpecial } : {}),
      detonationWaves,
      colorsClearedDelta,
      totalScore,
      falls,
      didShuffle,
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
