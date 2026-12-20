import { describe, expect, it } from 'vitest';
import {
  ADD_ONLY_OPERATORS,
  canSwapTiles,
  collectKeysAfterSwap,
  countRemainingNumberTiles,
  countValidMoves,
  createBoard,
  createKeyTile,
  createNumberTile,
  createSeededRng,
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
import type { Digit, NumberTheoryRule, OperatorConfig } from '../src/core/types';

function makeGrid(digits: Digit[][]): BoardGrid {
  let id = 1;
  return digits.map((row, r) => row.map((val, c) => createNumberTile(id++, c, r, val)));
}

const TEN_RULE: NumberTheoryRule = { kind: 'multiples', base: 10 };
const ALL_OPS_30: OperatorConfig = { allowed: ['+', '-', '*', '/'], nonAddRatio: 0.3 };

describe('V3 board generation & sufficient solution guarantees', () => {
  it('guarantees >= 3 valid moves across all 4 theorem kinds with all operators enabled', () => {
    const rules: NumberTheoryRule[] = [
      { kind: 'multiples', base: 7 },
      { kind: 'multiples', base: 11 },
      { kind: 'fibonacci', minVal: 8 },
      { kind: 'squares', minVal: 9 },
      { kind: 'primes', minVal: 11 },
    ];

    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      if (!rule) continue;
      const rng = createSeededRng(700 + i * 31);
      const { grid } = createBoard(6, 'medium', rule, ALL_OPS_30, [], rng);
      expect(countValidMoves(grid, rule, 3)).toBeGreaterThanOrEqual(3);
    }
  });

  it('never places * on digit 1 or / on digits 1, 5, 6', () => {
    const rng = createSeededRng(991);
    const { grid } = createBoard(6, 'hard', { kind: 'squares', minVal: 9 }, ALL_OPS_30, [], rng);

    for (const row of grid) {
      for (const tile of row) {
        if (!tile || tile.value === null) continue;
        if (tile.operator === '*') {
          expect(tile.value).toBeGreaterThanOrEqual(2);
        }
        if (tile.operator === '/') {
          expect(tile.value).toBeGreaterThanOrEqual(2);
          expect(tile.value).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it('generates 100% solvable Clear-the-Board puzzles for Fibonacci (L5) and Primes (L11)', () => {
    const fibRule: NumberTheoryRule = { kind: 'fibonacci', minVal: 8 };
    const { grid: fibGrid } = createSolvableClearBoard(5, 2051, fibRule);
    expect(countRemainingNumberTiles(fibGrid)).toBe(25);
    expect(hasValidMove(fibGrid, fibRule)).toBe(true);

    const primeRule: NumberTheoryRule = { kind: 'primes', minVal: 11 };
    const { grid: primeGrid } = createSolvableClearBoard(5, 4113, primeRule);
    expect(countRemainingNumberTiles(primeGrid)).toBe(25);
    expect(hasValidMove(primeGrid, primeRule)).toBe(true);
  });

  it('compacts without refilling on noRefill boards and flags deadlock without shuffling', () => {
    const grid = makeGrid([
      [4, 6],
      [1, 1],
    ]);

    const { resolution } = resolveMove(
      grid,
      { path: [{ col: 0, row: 0 }, { col: 1, row: 0 }], isLoop: false },
      { difficulty: 'easy', nextTileId: 100, rule: TEN_RULE, operatorConfig: ADD_ONLY_OPERATORS, noRefill: true },
    );

    expect(resolution).not.toBeNull();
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
    expect(hasValidMove(grid, TEN_RULE)).toBe(false);
    expect(shuffleBoard(grid, TEN_RULE, createSeededRng(42), 2)).toBe(true);
    expect(hasValidMove(grid, TEN_RULE)).toBe(true);
  });

  it('picks an achievable Endless target base from [7..15]', () => {
    const rng = createSeededRng(1234);
    const { grid } = createBoard(6, 'medium', TEN_RULE, ALL_OPS_30, [], rng);
    const target = pickEndlessTarget(grid, 10, rng);
    expect(target).toBeGreaterThanOrEqual(7);
    expect(target).toBeLessThanOrEqual(15);
    expect(hasValidMove(grid, { kind: 'multiples', base: target })).toBe(true);
  });

  it('recovers from deadlock for multiples(13) and multiples(14) via exact fallback chains', () => {
    for (const base of [13, 14]) {
      const grid = makeGrid([
        [1, 1, 1],
        [1, 1, 1],
        [1, 1, 1],
      ]);
      const rule: NumberTheoryRule = { kind: 'multiples', base };
      expect(hasValidMove(grid, rule)).toBe(false);
      expect(shuffleBoard(grid, rule, createSeededRng(base * 17), 2)).toBe(true);
      expect(hasValidMove(grid, rule)).toBe(true);
    }
  });

  it('counts a reversed 2-tile pair as 1 distinct valid move in countValidMoves', () => {
    const grid = makeGrid([
      [3, 4],
      [1, 1],
    ]);
    expect(countValidMoves(grid, { kind: 'multiples', base: 7 }, 5)).toBe(1);
  });

  it('keeps initial createBoard non-add operator density within 20%-30% with full operator coverage', () => {
    const rng = createSeededRng(2026);
    const cfg: OperatorConfig = { allowed: ['+', '-', '*', '/'], nonAddRatio: 0.25 };
    const { grid } = createBoard(6, 'medium', { kind: 'primes', minVal: 11 }, cfg, [], rng);
    const seen = new Set<string>();
    let nonAddCount = 0;
    let total = 0;

    for (const row of grid) {
      for (const tile of row) {
        if (!tile || tile.value === null) continue;
        total++;
        if (tile.operator !== '+') {
          nonAddCount++;
          seen.add(tile.operator);
        }
      }
    }

    expect(total).toBe(36);
    expect(nonAddCount).toBeGreaterThanOrEqual(7);
    expect(nonAddCount).toBeLessThanOrEqual(11);
    expect(seen.has('-')).toBe(true);
    expect(seen.has('*')).toBe(true);
    expect(seen.has('/')).toBe(true);
  });

  it('does not spawn replacement special tiles on noRefill boards', () => {
    const grid = makeGrid([
      [6, 6, 5],
      [1, 1, 1],
    ]);
    const t2 = getTile(grid, { col: 1, row: 0 });
    const t3 = getTile(grid, { col: 2, row: 0 });
    if (t2) t2.operator = '+';
    if (t3) t3.operator = '+';

    // Remove row 1 so only the 3-tile prime 17 path exists.
    setTile(grid, { col: 0, row: 1 }, null);
    setTile(grid, { col: 1, row: 1 }, null);
    setTile(grid, { col: 2, row: 1 }, null);

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 },
          { col: 1, row: 0 },
          { col: 2, row: 0 },
        ],
        isLoop: false,
      },
      {
        difficulty: 'easy',
        nextTileId: 100,
        rule: { kind: 'primes', minVal: 11 },
        operatorConfig: ADD_ONLY_OPERATORS,
        noRefill: true,
      },
    );

    expect(resolution).not.toBeNull();
    expect(resolution?.classification.sum).toBe(17);
    expect(resolution?.spawnedSpecial).toBeUndefined();
    expect(countRemainingNumberTiles(grid)).toBe(0);
  });
});

describe('operators in resolveMove', () => {
  it('resolves exact integer division and rejects non-integer division', () => {
    const grid = makeGrid([
      [4, 5, 3],
      [2, 2, 2],
      [1, 1, 1],
    ]);
    const tDiv = getTile(grid, { col: 2, row: 0 });
    const tMul = getTile(grid, { col: 2, row: 1 });
    if (tDiv) tDiv.operator = '/';
    if (tMul) tMul.operator = '*';

    // (4 + 5) / 3 * 2 = 6 — invalid for squares(9), valid for multiples(6)
    const okRes = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 }, // 4
          { col: 1, row: 0 }, // +5 = 9
          { col: 2, row: 0 }, // /3 = 3
          { col: 2, row: 1 }, // *2 = 6
        ],
        isLoop: false,
      },
      {
        difficulty: 'easy',
        nextTileId: 100,
        rule: { kind: 'multiples', base: 6 },
        operatorConfig: ALL_OPS_30,
        rng: createSeededRng(5),
      },
    );
    expect(okRes.resolution?.classification.sum).toBe(6);

    // Non-integer division: 4 / 3 rejected immediately.
    const badGrid = makeGrid([
      [4, 3],
      [1, 2],
    ]);
    const badDiv = getTile(badGrid, { col: 1, row: 0 });
    if (badDiv) badDiv.operator = '/';
    const badRes = resolveMove(
      badGrid,
      { path: [{ col: 0, row: 0 }, { col: 1, row: 0 }], isLoop: false },
      {
        difficulty: 'easy',
        nextTileId: 100,
        rule: { kind: 'multiples', base: 1 },
        operatorConfig: ALL_OPS_30,
      },
    );
    expect(badRes.resolution).toBeNull();
  });
});

describe('Golden cells, Drop Keys, Countdowns, and Specials', () => {
  it('clears golden cell only when numbered tile clears (not when ice merely thaws)', () => {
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
      { path: [{ col: 0, row: 0 }, { col: 1, row: 0 }], isLoop: false },
      {
        difficulty: 'easy',
        nextTileId: 100,
        rule: TEN_RULE,
        operatorConfig: ADD_ONLY_OPERATORS,
        goldenCells,
        rng: createSeededRng(11),
      },
    );

    expect(resolution?.thawedPositions).toEqual([{ col: 0, row: 0 }]);
    expect(resolution?.clearedGoldenCells).toEqual([{ col: 1, row: 0 }]);
    expect(goldenCells.has(posKey(0, 0))).toBe(true);
    expect(goldenCells.has(posKey(1, 0))).toBe(false);
  });

  it('keeps keys immune to bombs, allows swapping, and collects on bottom row', () => {
    const grid = makeGrid([
      [1, 2, 1],
      [4, 6, 5],
      [1, 2, 3],
    ]);
    setTile(grid, { col: 1, row: 0 }, createKeyTile(77, 1, 0));
    const bombTile = getTile(grid, { col: 1, row: 1 });
    if (bombTile) bombTile.special = 'bomb';

    const { resolution } = resolveMove(
      grid,
      { path: [{ col: 0, row: 1 }, { col: 1, row: 1 }], isLoop: false },
      {
        difficulty: 'easy',
        nextTileId: 100,
        rule: TEN_RULE,
        operatorConfig: ADD_ONLY_OPERATORS,
        rng: createSeededRng(13),
      },
    );

    expect(resolution?.collectedKeys.length).toBe(1);
    expect(resolution?.clearedTiles.some((t) => t.obstacle === 'key')).toBe(false);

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
      rng: createSeededRng(15),
    });
    expect(swapCollect.collectedPositions).toEqual([{ col: 0, row: 1 }]);
  });

  it('defuses countdown tiles for +25 and locks expired ones into stone with -2 moves penalty', () => {
    const grid = makeGrid([
      [4, 6, 1],
      [2, 3, 5],
      [1, 2, 3],
    ]);
    const cTile = getTile(grid, { col: 0, row: 0 });
    const expiring = getTile(grid, { col: 2, row: 2 });
    if (cTile) cTile.countdown = 3;
    if (expiring) expiring.countdown = 1;

    const { resolution } = resolveMove(
      grid,
      { path: [{ col: 0, row: 0 }, { col: 1, row: 0 }], isLoop: false },
      {
        difficulty: 'easy',
        nextTileId: 100,
        rule: TEN_RULE,
        operatorConfig: ADD_ONLY_OPERATORS,
        rng: createSeededRng(19),
      },
    );

    expect(resolution?.defusedCountdowns).toEqual([{ col: 0, row: 0 }]);
    expect(resolution?.expiredCountdowns).toEqual([{ col: 2, row: 2 }]);
    expect(resolution?.countdownPenaltyMoves).toBe(2);
    expect(getTile(grid, { col: 2, row: 2 })?.obstacle).toBe('stone');
    expect(resolution?.totalScore).toBe(10 + 25);
  });

  it('clears matching digits on loop burst and shatters adjacent stones', () => {
    const grid = makeGrid([
      [2, 3, 4],
      [3, 2, 2],
      [1, 4, 2],
    ]);
    setTile(grid, { col: 2, row: 0 }, createStoneTile(99, 2, 0));

    const { resolution } = resolveMove(
      grid,
      {
        path: [
          { col: 0, row: 0 },
          { col: 1, row: 0 },
          { col: 1, row: 1 },
          { col: 0, row: 1 },
        ],
        isLoop: true,
        loopAnchor: { col: 0, row: 0 },
      },
      {
        difficulty: 'easy',
        nextTileId: 100,
        rule: TEN_RULE,
        operatorConfig: ADD_ONLY_OPERATORS,
        rng: createSeededRng(23),
      },
    );

    expect(resolution?.classification.tier).toBe('loop_burst');
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[2]]).toBe(4);
    expect(resolution?.colorsClearedDelta[DIGIT_PALETTE[3]]).toBe(2);
    expect(resolution?.shatteredStones).toEqual([{ col: 2, row: 0 }]);
  });
});
