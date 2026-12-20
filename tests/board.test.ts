import { describe, expect, it } from 'vitest';
import {
  canSwapTiles,
  collectKeysAfterSwap,
  countRemainingNumberTiles,
  createBoard,
  createKeyTile,
  createNumberTile,
  createSolvableClearBoard,
  createStoneTile,
  executeTacticalSwap,
  getTile,
  hasValidMove,
  pickEndlessTarget,
  posKey,
  resolveMove,
  setTile,
  shuffleBoard,
  type BoardGrid,
} from '../src/core/board';
import { DIGIT_PALETTE } from '../src/core/palette';
import type { Digit } from '../src/core/types';

function makeGrid(digits: Digit[][]): BoardGrid {
  let id = 1;
  return digits.map((row, r) => row.map((val, c) => createNumberTile(id++, c, r, val)));
}

function sumAllDigits(grid: BoardGrid): number {
  let total = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (tile?.value !== null && tile?.value !== undefined) {
        total += tile.value;
      }
    }
  }
  return total;
}

describe('V2 board generation & solvable clear puzzles', () => {
  it('generates solvable seeded no-refill puzzles with total sum divisible by 10', () => {
    for (const [size, seed] of [
      [5, 1031],
      [6, 2077],
    ] as const) {
      const { grid } = createSolvableClearBoard(size, seed);
      expect(countRemainingNumberTiles(grid)).toBe(size * size);
      expect(sumAllDigits(grid) % 10).toBe(0);
      expect(hasValidMove(grid, 10)).toBe(true);
    }
  });

  it('compacts without refilling on noRefill boards and flags deadlock without shuffling', () => {
    const grid = makeGrid([
      [4, 6],
      [1, 1],
    ]);

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // 4
          { col: 1, row: 0 }, // 6 -> sum 10
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, noRefill: true },
    );

    expect(resolution).not.toBeNull();
    // Top row must stay empty (null) on noRefill boards.
    expect(getTile(grid, { col: 0, row: 0 })).toBeNull();
    expect(getTile(grid, { col: 1, row: 0 })).toBeNull();
    expect(countRemainingNumberTiles(grid)).toBe(2);
    expect(resolution?.didShuffle).toBe(false);
    expect(resolution?.noValidMovesLeft).toBe(true);
  });

  it('recovers normal boards from deadlock via shuffleBoard', () => {
    const grid = makeGrid([
      [1, 1],
      [1, 1],
    ]);
    expect(hasValidMove(grid, 10)).toBe(false);
    expect(shuffleBoard(grid, () => 0.5, 10)).toBe(true);
    expect(hasValidMove(grid, 10)).toBe(true);
  });

  it('picks an achievable Endless target from [9..15]', () => {
    const { grid } = createBoard(6, 'medium', [], () => 0.37);
    const target = pickEndlessTarget(grid, 10, () => 0.5);
    expect(target).toBeGreaterThanOrEqual(9);
    expect(target).toBeLessThanOrEqual(15);
    expect(hasValidMove(grid, target)).toBe(true);
  });
});

describe('Golden cells', () => {
  it('clears golden cell only when the numbered tile is cleared (not when ice merely thaws)', () => {
    const grid = makeGrid([
      [4, 6, 1],
      [2, 3, 5],
      [1, 2, 3],
    ]);
    const iceTile = getTile(grid, { col: 0, row: 0 });
    if (iceTile) iceTile.obstacle = 'ice';

    const goldenCells = new Set<string>([posKey(0, 0), posKey(1, 0)]);

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // ice -> thawed only
          { col: 1, row: 0 }, // cleared -> clears golden (1,0)
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, goldenCells, rng: () => 0.4 },
    );

    expect(resolution?.thawedPositions).toEqual([{ col: 0, row: 0 }]);
    expect(resolution?.clearedGoldenCells).toEqual([{ col: 1, row: 0 }]);
    expect(goldenCells.has(posKey(0, 0))).toBe(true);
    expect(goldenCells.has(posKey(1, 0))).toBe(false);
  });
});

describe('Drop Keys', () => {
  it('makes keys unselectable & immune to bombs, allows swapping, and collects on bottom row', () => {
    const grid = makeGrid([
      [1, 2, 1],
      [4, 6, 5],
      [1, 2, 3],
    ]);
    setTile(grid, { col: 1, row: 0 }, createKeyTile(77, 1, 0));
    const bombTile = getTile(grid, { col: 1, row: 1 });
    if (bombTile) bombTile.special = 'bomb';

    // Bomb blast at (1,1) clears (1,2) underneath while leaving the key at (1,0) intact.
    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 1 }, // 4
          { col: 1, row: 1 }, // 6 (bomb)
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.4 },
    );

    expect(resolution).not.toBeNull();
    // Key survived the bomb and dropped straight to the bottom row (1,2) -> auto-collected!
    expect(resolution?.collectedKeys.length).toBe(1);
    expect(resolution?.clearedTiles.some((t) => t.obstacle === 'key')).toBe(false);

    // Also test swapping a key directly onto the bottom row.
    const grid2 = makeGrid([
      [1, 2],
      [3, 4],
    ]);
    setTile(grid2, { col: 0, row: 0 }, createKeyTile(88, 0, 0));
    expect(canSwapTiles(grid2, { col: 0, row: 0 }, { col: 0, row: 1 })).toBe(true);
    expect(executeTacticalSwap(grid2, { col: 0, row: 0 }, { col: 0, row: 1 })).toBe(true);

    const swapCollect = collectKeysAfterSwap(grid2, {
      difficulty: 'easy',
      nextTileId: 200,
      rng: () => 0.4,
    });
    expect(swapCollect.collectedPositions).toEqual([{ col: 0, row: 1 }]);
  });
});

describe('Countdown tiles', () => {
  it('defuses countdown tiles for +25 bonus when cleared', () => {
    const grid = makeGrid([
      [4, 6, 1],
      [2, 3, 5],
      [1, 2, 3],
    ]);
    const cTile = getTile(grid, { col: 0, row: 0 });
    if (cTile) cTile.countdown = 3;

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 },
          { col: 1, row: 0 },
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.4 },
    );

    expect(resolution?.defusedCountdowns).toEqual([{ col: 0, row: 0 }]);
    expect(resolution?.expiredCountdowns).toEqual([]);
    expect(resolution?.totalScore).toBe(10 + 25);
  });

  it('ticks surviving countdowns and locks expired ones into stone with -2 moves penalty', () => {
    const grid = makeGrid([
      [4, 6, 1],
      [2, 3, 5],
      [1, 2, 3],
    ]);
    const expiring = getTile(grid, { col: 2, row: 2 });
    if (expiring) expiring.countdown = 1;

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 },
          { col: 1, row: 0 },
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.4 },
    );

    expect(resolution?.expiredCountdowns).toEqual([{ col: 2, row: 2 }]);
    expect(resolution?.countdownPenaltyMoves).toBe(2);
    expect(getTile(grid, { col: 2, row: 2 })?.obstacle).toBe('stone');
    expect(getTile(grid, { col: 2, row: 2 })?.value).toBeNull();
  });
});

describe('Specials, stone shatter, and loops', () => {
  it('snapshots colorsClearedDelta before deletion and shatters adjacent stones', () => {
    const grid = makeGrid([
      [4, 6, 1],
      [2, 3, 5],
      [1, 2, 3],
    ]);
    setTile(grid, { col: 1, row: 1 }, createStoneTile(99, 1, 1));

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // 4 (orange)
          { col: 1, row: 0 }, // 6 (violet)
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.3 },
    );

    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[4]]).toBe(1);
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[6]]).toBe(1);
    expect(resolution?.shatteredStones).toEqual([{ col: 1, row: 1 }]);
  });

  it('respects allowedSpecialPieces gating when empty', () => {
    const grid = makeGrid([
      [5, 5, 5, 5],
      [1, 2, 3, 4],
      [2, 3, 4, 5],
      [3, 4, 5, 6],
    ]);

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 },
          { col: 1, row: 0 },
          { col: 2, row: 0 },
          { col: 3, row: 0 }, // sum 20 -> would spawn line_clear
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, allowedSpecialPieces: [], rng: () => 0.5 },
    );

    expect(resolution?.classification.spawnSpecial).toBe('line_clear');
    expect(resolution?.spawnedSpecial).toBeUndefined();
  });

  it('clears all matching digits on a closed loop burst', () => {
    const grid = makeGrid([
      [2, 3, 4],
      [3, 2, 2],
      [1, 4, 2],
    ]);

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // 2 (anchor)
          { col: 1, row: 0 }, // 3
          { col: 1, row: 1 }, // 2
          { col: 0, row: 1 }, // 3 -> sum 10
        ],
        isLoop: true,
        loopAnchor: { col: 0, row: 0 },
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.5 },
    );

    expect(resolution?.classification.tier).toBe('loop_burst');
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[2]]).toBe(4);
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[3]]).toBe(2);
  });
});
