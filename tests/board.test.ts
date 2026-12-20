import { describe, expect, it } from 'vitest';
import {
  canSwapTiles,
  createBoard,
  createNumberTile,
  createStoneTile,
  executeTacticalSwap,
  getTile,
  hasValidMove,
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

function assertBoardFull(grid: BoardGrid): void {
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    expect(row).toBeDefined();
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      expect(row[c]).not.toBeNull();
    }
  }
}

describe('board creation and deadlock recovery', () => {
  it('creates a solvable board with accurate ice and stone obstacle placements', () => {
    const { grid } = createBoard(
      6,
      'medium',
      [
        { type: 'ice', col: 1, row: 1 },
        { type: 'stone', col: 4, row: 4 },
      ],
      () => 0.42,
    );

    expect(getTile(grid, { col: 1, row: 1 })?.obstacle).toBe('ice');
    expect(getTile(grid, { col: 4, row: 4 })?.obstacle).toBe('stone');
    expect(getTile(grid, { col: 4, row: 4 })?.value).toBeNull();
    expect(hasValidMove(grid)).toBe(true);
    assertBoardFull(grid);
  });

  it('detects deadlock on a crafted all-1s 2x2 grid and recovers via shuffleBoard fallback', () => {
    const grid = makeGrid([
      [1, 1],
      [1, 1],
    ]);
    expect(hasValidMove(grid)).toBe(false);

    const shuffled = shuffleBoard(grid, () => 0.5);
    expect(shuffled).toBe(true);
    expect(hasValidMove(grid)).toBe(true);
  });
});

describe('tactical swap', () => {
  it('swaps two orthogonally adjacent non-stone tiles and blocks invalid swaps', () => {
    const grid = makeGrid([
      [3, 7, 2],
      [4, 5, 6],
      [1, 8, 9],
    ]);
    setTile(grid, { col: 2, row: 2 }, createStoneTile(99, 2, 2));

    expect(canSwapTiles(grid, { col: 0, row: 0 }, { col: 1, row: 1 })).toBe(false); // diagonal
    expect(canSwapTiles(grid, { col: 1, row: 2 }, { col: 2, row: 2 })).toBe(false); // stone
    expect(canSwapTiles(grid, { col: 0, row: 0 }, { col: 1, row: 0 })).toBe(true);

    const ok = executeTacticalSwap(grid, { col: 0, row: 0 }, { col: 1, row: 0 });
    expect(ok).toBe(true);
    expect(getTile(grid, { col: 0, row: 0 })?.value).toBe(7);
    expect(getTile(grid, { col: 1, row: 0 })?.value).toBe(3);
  });
});

describe('resolveMove mechanics', () => {
  it('snapshots colorsClearedDelta before deletion (regression test for legacy Level 3 bug)', () => {
    const grid = makeGrid([
      [2, 8, 1],
      [3, 4, 5],
      [6, 7, 9],
    ]);

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // digit 2 (emerald)
          { col: 1, row: 0 }, // digit 8 (indigo)
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.3 },
    );

    expect(resolution).not.toBeNull();
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[2]]).toBe(1);
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[8]]).toBe(1);
    expect(resolution?.clearedTiles).toHaveLength(2);
    assertBoardFull(grid);
  });

  it('thaws ice tiles without deleting or counting them as cleared, and shatters adjacent stones', () => {
    const grid = makeGrid([
      [3, 7, 1],
      [4, 2, 5],
      [6, 8, 9],
    ]);

    const iceTile = getTile(grid, { col: 0, row: 0 });
    expect(iceTile).not.toBeNull();
    if (iceTile) iceTile.obstacle = 'ice';

    setTile(grid, { col: 1, row: 1 }, createStoneTile(99, 1, 1));

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // 3 (ice) -> thaw only!
          { col: 1, row: 0 }, // 7 -> cleared, adjacent to stone at (1,1)
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 200, rng: () => 0.2 },
    );

    expect(resolution).not.toBeNull();
    expect(resolution?.thawedPositions).toEqual([{ col: 0, row: 0 }]);
    expect(resolution?.shatteredStones).toEqual([{ col: 1, row: 1 }]);
    // Only digit 7 should be counted in colorsClearedDelta (ice was thawed, stone has null colorId).
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[3]]).toBeUndefined();
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[7]]).toBe(1);
    assertBoardFull(grid);
  });

  it('spawns line_clear on sum 20 and bomb on sum 30+', () => {
    const grid = makeGrid([
      [6, 7, 7],
      [8, 8, 7],
      [1, 2, 7],
    ]);

    const first = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // 6
          { col: 1, row: 0 }, // 7
          { col: 2, row: 0 }, // 7 -> sum 20 (horizontal last step)
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.5 },
    );

    expect(first.resolution?.spawnedSpecial).toMatchObject({
      type: 'line_clear',
      lineOrientation: 'row',
    });

    const grid2 = makeGrid([
      [8, 8, 7, 7],
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [1, 2, 3, 4],
    ]);

    const second = resolveMove(
      grid2,
      {
        path: [
          { col: 0, row: 0 },
          { col: 1, row: 0 },
          { col: 2, row: 0 },
          { col: 3, row: 0 }, // 8+8+7+7 = 30
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.5 },
    );

    expect(second.resolution?.spawnedSpecial?.type).toBe('bomb');
    assertBoardFull(grid2);
  });

  it('suppresses special spawning when allowedSpecialPieces excludes the earned type', () => {
    const grid = makeGrid([
      [6, 7, 7],
      [1, 2, 3],
      [4, 5, 8],
    ]);

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 },
          { col: 1, row: 0 },
          { col: 2, row: 0 }, // sum 20 -> would spawn line_clear
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, allowedSpecialPieces: [], rng: () => 0.5 },
    );

    expect(resolution).not.toBeNull();
    expect(resolution?.classification.spawnSpecial).toBe('line_clear');
    expect(resolution?.spawnedSpecial).toBeUndefined();
    assertBoardFull(grid);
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
          { col: 0, row: 1 }, // 3 -> sum = 10, loop closes on anchor digit 2
        ],
        isLoop: true,
        loopAnchor: { col: 0, row: 0 },
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.5 },
    );

    expect(resolution).not.toBeNull();
    expect(resolution?.classification.tier).toBe('loop_burst');
    // There are four `2` tiles on the board and two `3` tiles in the path -> 6 total cleared.
    expect(resolution?.clearedTiles).toHaveLength(6);
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[2]]).toBe(4);
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[3]]).toBe(2);
    assertBoardFull(grid);
  });

  it('chains special piece detonations safely without infinite loops', () => {
    const grid = makeGrid([
      [3, 7, 1],
      [2, 4, 5],
      [6, 8, 9],
    ]);

    const t1 = getTile(grid, { col: 1, row: 0 });
    const t2 = getTile(grid, { col: 2, row: 0 });
    const t3 = getTile(grid, { col: 2, row: 2 });
    if (t1) {
      t1.special = 'line_clear';
      t1.lineOrientation = 'row';
    }
    if (t2) {
      t2.special = 'line_clear';
      t2.lineOrientation = 'col';
    }
    if (t3) {
      t3.special = 'bomb';
    }

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // 3
          { col: 1, row: 0 }, // 7 (row clear -> hits col clear at (2,0) -> hits bomb at (2,2))
        ],
        isLoop: false,
      },
      { difficulty: 'easy', nextTileId: 100, rng: () => 0.5 },
    );

    expect(resolution).not.toBeNull();
    expect(resolution?.detonationWaves.length).toBe(3);
    assertBoardFull(grid);
  });
});
