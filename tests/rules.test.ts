import { describe, expect, it } from 'vitest';
import { CHAPTERS, LEVELS, getLevelById, getLevelsByChapter } from '../src/core/levels';
import { DIGIT_PALETTE, getDigitStyle } from '../src/core/palette';
import {
  MOVES_BONUS_PER_MOVE,
  applyEndlessScore,
  applyLevelCompletion,
  calculateFinalLevelScore,
  calculateStars,
  classifyMove,
  createEmptySelection,
  isObjectiveComplete,
  isOrthogonalAdjacent,
  isValidMove,
  stepSelection,
} from '../src/core/rules';
import type { Digit, PathOperand } from '../src/core/types';
import { createDefaultProgress, isLevelUnlocked } from '../src/storage/progress';

const addOps = (values: number[]): PathOperand[] => values.map((value) => ({ value, operator: '+' }));

describe('palette (1..6)', () => {
  it('assigns a unique colorId to every digit 1..6', () => {
    const digits: Digit[] = [1, 2, 3, 4, 5, 6];
    const colorIds = digits.map((digit) => DIGIT_PALETTE[digit]);
    expect(new Set(colorIds).size).toBe(6);
    expect(getDigitStyle(1).label).not.toBe(getDigitStyle(6).label);
  });
});

describe('V3 Journey chapters & 12 levels configuration', () => {
  it('organizes 12 valid levels across 4 chapters with operator ratio strictly capped at <= 30%', () => {
    expect(CHAPTERS.length).toBe(4);
    expect(LEVELS.length).toBe(12);

    for (const chapter of CHAPTERS) {
      expect(getLevelsByChapter(chapter.id)).toHaveLength(3);
    }

    for (const level of LEVELS) {
      expect(level.gridSize).toBeGreaterThanOrEqual(5);
      expect(level.moves).toBeGreaterThan(0);
      expect(level.initialSwaps).toBeGreaterThanOrEqual(2);

      // Addition must always be allowed; nonAddRatio must be 0 or strictly inside [0.20, 0.30].
      expect(level.operatorConfig.allowed).toContain('+');
      const r = level.operatorConfig.nonAddRatio;
      expect(r === 0 || (r >= 0.2 && r <= 0.3)).toBe(true);

      const [s1, s2, s3] = level.starThresholds;
      expect(s1).toBeGreaterThan(0);
      expect(s2).toBeGreaterThan(s1);
      expect(s3).toBeGreaterThan(s2);

      for (const cell of level.goldenCells ?? []) {
        expect(cell.col).toBeGreaterThanOrEqual(0);
        expect(cell.col).toBeLessThan(level.gridSize);
        expect(cell.row).toBeGreaterThanOrEqual(0);
        expect(cell.row).toBeLessThan(level.gridSize);
      }
      for (const obs of level.obstacles ?? []) {
        expect(obs.col).toBeGreaterThanOrEqual(0);
        expect(obs.col).toBeLessThan(level.gridSize);
        expect(obs.row).toBeGreaterThanOrEqual(0);
        expect(obs.row).toBeLessThan(level.gridSize);
      }
      for (const cs of level.countdownSpawns ?? []) {
        expect(cs.col).toBeGreaterThanOrEqual(0);
        expect(cs.col).toBeLessThan(level.gridSize);
        expect(cs.row).toBeGreaterThanOrEqual(0);
        expect(cs.row).toBeLessThan(level.gridSize);
        expect(cs.turns).toBeGreaterThanOrEqual(3);
      }

      if (level.objective.type === 'clear_golden') {
        expect(level.goldenCells?.length).toBe(level.objective.targetCount);
      } else if (level.objective.type === 'drop_keys') {
        const keyCount = (level.obstacles ?? []).filter((o) => o.type === 'key').length;
        expect(keyCount).toBe(level.objective.targetCount);
      } else if (level.objective.type === 'clear_board') {
        expect(level.noRefill).toBe(true);
        expect(level.seed).toBeDefined();
      }
    }
  });
});

describe('4-directional snake path and closed loops', () => {
  it('accepts orthogonal neighbors only and rejects diagonals', () => {
    expect(isOrthogonalAdjacent({ col: 2, row: 2 }, { col: 3, row: 2 })).toBe(true);
    expect(isOrthogonalAdjacent({ col: 2, row: 2 }, { col: 2, row: 1 })).toBe(true);
    expect(isOrthogonalAdjacent({ col: 2, row: 2 }, { col: 3, row: 3 })).toBe(false);
    expect(isOrthogonalAdjacent({ col: 2, row: 2 }, { col: 2, row: 2 })).toBe(false);
  });

  it('supports bending orthogonally, backtracking, and closing/unclosing loops', () => {
    let sel = createEmptySelection();
    sel = stepSelection(sel, { col: 0, row: 0 }).next;
    expect(stepSelection(sel, { col: 1, row: 1 }).action).toBe('noop');

    sel = stepSelection(sel, { col: 1, row: 0 }).next;
    sel = stepSelection(sel, { col: 1, row: 1 }).next;
    sel = stepSelection(sel, { col: 0, row: 1 }).next;

    const closed = stepSelection(sel, { col: 0, row: 0 });
    expect(closed.action).toBe('close_loop');
    expect(closed.next.isLoop).toBe(true);
    expect(closed.next.path).toHaveLength(4);

    const unclosed = stepSelection(closed.next, { col: 1, row: 1 });
    expect(unclosed.action).toBe('unclose_loop');
    expect(unclosed.next.isLoop).toBe(false);
  });
});

describe('Unified Escalator across all 4 theorems', () => {
  it('validates and classifies multiples(7) moves', () => {
    const rule = { kind: 'multiples' as const, base: 7 };
    expect(isValidMove(addOps([3, 4]), rule)).toBe(true);
    expect(isValidMove(addOps([3, 5]), rule)).toBe(false);
    expect(classifyMove(addOps([3, 4]), false, rule)).toMatchObject({ valid: true, tier: 'pair', score: 7 });
    expect(classifyMove(addOps([2, 2, 3]), false, rule)).toMatchObject({
      valid: true,
      tier: 'precision',
      score: 11,
      swapChargeGain: 1,
    });
    expect(
      classifyMove(
        [
          { value: 5, operator: '+' },
          { value: 3, operator: '*' },
          { value: 1, operator: '-' },
        ],
        false,
        rule,
      ),
    ).toMatchObject({
      valid: true,
      sum: 14,
      tier: 'double_ten',
      spawnSpecial: 'line_clear',
      endlessMoveBonus: 1,
    });
    expect(
      classifyMove(
        [
          { value: 4, operator: '+' },
          { value: 6, operator: '*' },
          { value: 3, operator: '-' },
        ],
        false,
        rule,
      ),
    ).toMatchObject({
      valid: true,
      sum: 21,
      tier: 'overdrive',
      spawnSpecial: 'bomb',
      endlessMoveBonus: 2,
    });
  });

  it('classifies Fibonacci, Squares, Primes, and Loop Burst tiers', () => {
    const fib = { kind: 'fibonacci' as const, minVal: 8 };
    expect(classifyMove(addOps([3, 5]), false, fib)).toMatchObject({ valid: true, tier: 'pair', sum: 8 });
    expect(classifyMove(addOps([6, 7]), false, fib)).toMatchObject({ valid: true, tier: 'precision', sum: 13 });
    expect(
      classifyMove(
        [
          { value: 4, operator: '+' },
          { value: 5, operator: '*' },
          { value: 1, operator: '+' },
        ],
        false,
        fib,
      ),
    ).toMatchObject({ valid: true, sum: 21, tier: 'double_ten', spawnSpecial: 'line_clear' });
    expect(
      classifyMove(
        [
          { value: 6, operator: '+' },
          { value: 6, operator: '*' },
          { value: 2, operator: '-' },
        ],
        false,
        fib,
      ),
    ).toMatchObject({ valid: true, sum: 34, tier: 'overdrive', spawnSpecial: 'bomb' });

    const sq = { kind: 'squares' as const, minVal: 9 };
    expect(classifyMove(addOps([4, 5]), false, sq)).toMatchObject({ valid: true, tier: 'pair', sum: 9 });
    expect(classifyMove([{ value: 4, operator: '+' }, { value: 4, operator: '*' }], false, sq)).toMatchObject({
      valid: true,
      tier: 'precision',
      sum: 16,
    });
    expect(
      classifyMove(
        [
          { value: 4, operator: '+' },
          { value: 6, operator: '*' },
          { value: 1, operator: '+' },
        ],
        false,
        sq,
      ),
    ).toMatchObject({ valid: true, sum: 25, tier: 'double_ten', spawnSpecial: 'line_clear' });
    expect(classifyMove([{ value: 6, operator: '+' }, { value: 6, operator: '*' }], false, sq)).toMatchObject({
      valid: true,
      sum: 36,
      tier: 'overdrive',
      spawnSpecial: 'bomb',
    });

    const prime = { kind: 'primes' as const, minVal: 11 };
    expect(classifyMove(addOps([5, 6]), false, prime)).toMatchObject({ valid: true, tier: 'pair', sum: 11 });
    expect(
      classifyMove(
        [
          { value: 4, operator: '+' },
          { value: 5, operator: '*' },
          { value: 3, operator: '-' },
        ],
        false,
        prime,
      ),
    ).toMatchObject({ valid: true, sum: 17, tier: 'double_ten', spawnSpecial: 'line_clear' });
    expect(
      classifyMove(
        [
          { value: 5, operator: '+' },
          { value: 6, operator: '*' },
          { value: 1, operator: '-' },
        ],
        false,
        prime,
      ),
    ).toMatchObject({ valid: true, sum: 29, tier: 'overdrive', spawnSpecial: 'bomb' });

    // Closed Loop Burst overrides any valid theorem move.
    expect(classifyMove(addOps([2, 2, 2, 2]), true, fib)).toMatchObject({
      valid: true,
      tier: 'loop_burst',
      multiplier: 3.0,
      endlessMoveBonus: 2,
    });
  });
});

describe('V3 objectives and progress tracking', () => {
  const baseStats = {
    score: 0,
    colorsCleared: {},
    goldenCleared: 0,
    keysCollected: 0,
    remainingTiles: 10,
  };

  it('evaluates clear_golden, drop_keys, and clear_board objectives', () => {
    expect(isObjectiveComplete({ type: 'clear_golden', targetCount: 5 }, { ...baseStats, goldenCleared: 4 })).toBe(false);
    expect(isObjectiveComplete({ type: 'clear_golden', targetCount: 5 }, { ...baseStats, goldenCleared: 5 })).toBe(true);
    expect(isObjectiveComplete({ type: 'drop_keys', targetCount: 2 }, { ...baseStats, keysCollected: 2 })).toBe(true);
    expect(isObjectiveComplete({ type: 'clear_board' }, { ...baseStats, remainingTiles: 0 })).toBe(true);
  });

  it('computes final score with leftover moves bonus and star progression accurately', () => {
    expect(calculateFinalLevelScore(90, 4)).toBe(90 + 4 * MOVES_BONUS_PER_MOVE);
    expect(calculateStars(160, [90, 160, 230])).toBe(2);

    const level1 = getLevelById(1);
    expect(level1).toBeDefined();
    if (!level1) return;

    const afterTwo = applyLevelCompletion(createDefaultProgress(), level1, 160, 160);
    expect(afterTwo.totalStars).toBe(2);
    expect(isLevelUnlocked(afterTwo, 2)).toBe(true);

    const afterThree = applyLevelCompletion(afterTwo, level1, 240, 240);
    expect(afterThree.totalStars).toBe(3);

    const afterWorse = applyLevelCompletion(afterThree, level1, 100, 100);
    expect(afterWorse.totalStars).toBe(3);
    expect(afterWorse.highestScore).toBe(240);
  });

  it('tracks endlessHighScore monotonically', () => {
    const run1 = applyEndlessScore(createDefaultProgress(), 510);
    expect(run1.endlessHighScore).toBe(510);
    expect(applyEndlessScore(run1, 220).endlessHighScore).toBe(510);
  });
});
