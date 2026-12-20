import { describe, expect, it } from 'vitest';
import { LEVELS, getLevelById } from '../src/core/levels';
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
import type { Digit, PlayerProgress } from '../src/core/types';
import { createDefaultProgress, isLevelUnlocked } from '../src/storage/progress';

describe('palette (1..6)', () => {
  it('assigns a unique colorId to every digit 1..6', () => {
    const digits: Digit[] = [1, 2, 3, 4, 5, 6];
    const colorIds = digits.map((digit) => DIGIT_PALETTE[digit]);
    expect(new Set(colorIds).size).toBe(6);
    expect(getDigitStyle(1).label).not.toBe(getDigitStyle(6).label);
  });
});

describe('V2 Journey levels configuration', () => {
  it('defines 8 valid strategic levels with ascending stars and in-bounds coordinates', () => {
    expect(LEVELS.length).toBe(8);

    for (const level of LEVELS) {
      expect(level.gridSize).toBeGreaterThanOrEqual(5);
      expect(level.moves).toBeGreaterThan(0);
      expect(level.initialSwaps).toBeGreaterThanOrEqual(2);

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

  it('supports starting, bending orthogonally, rejecting diagonals, and backtracking', () => {
    let sel = createEmptySelection();
    sel = stepSelection(sel, { col: 0, row: 0 }).next;

    const diag = stepSelection(sel, { col: 1, row: 1 });
    expect(diag.action).toBe('noop');

    sel = stepSelection(sel, { col: 1, row: 0 }).next;
    sel = stepSelection(sel, { col: 1, row: 1 }).next;
    expect(sel.path).toHaveLength(3);

    const back = stepSelection(sel, { col: 1, row: 0 });
    expect(back.action).toBe('backtrack');
    expect(back.next.path).toHaveLength(2);
  });

  it('closes a loop on path length >= 4 without duplicating anchor and allows unclosing by backtrack', () => {
    let sel = createEmptySelection();
    sel = stepSelection(sel, { col: 0, row: 0 }).next;
    sel = stepSelection(sel, { col: 1, row: 0 }).next;
    sel = stepSelection(sel, { col: 1, row: 1 }).next;
    sel = stepSelection(sel, { col: 0, row: 1 }).next;

    const closed = stepSelection(sel, { col: 0, row: 0 });
    expect(closed.action).toBe('close_loop');
    expect(closed.next.isLoop).toBe(true);
    expect(closed.next.loopAnchor).toEqual({ col: 0, row: 0 });
    expect(closed.next.path).toHaveLength(4);

    const unclosed = stepSelection(closed.next, { col: 1, row: 1 });
    expect(unclosed.action).toBe('unclose_loop');
    expect(unclosed.next.isLoop).toBe(false);
  });
});

describe('Dynamic targetSum Escalator', () => {
  it('validates moves against default targetSum 10 and custom targets', () => {
    expect(isValidMove([4, 6])).toBe(true);
    expect(isValidMove([4, 5])).toBe(false);
    expect(isValidMove([6, 6], 12)).toBe(true);
    expect(isValidMove([5, 5], 12)).toBe(false);
    expect(isValidMove([4, 5, 5], 14)).toBe(true);
  });

  it('classifies tiers relative to targetSum = 10 and custom Endless targetSum', () => {
    expect(classifyMove([4, 6], false, 10)).toMatchObject({
      valid: true,
      tier: 'pair',
      score: 10,
      swapChargeGain: 0,
      endlessMoveBonus: 0,
    });

    expect(classifyMove([2, 3, 5], false, 10)).toMatchObject({
      valid: true,
      tier: 'precision',
      score: 15,
      swapChargeGain: 1,
      endlessMoveBonus: 0,
    });

    expect(classifyMove([6, 6, 4, 4], false, 10)).toMatchObject({
      valid: true,
      tier: 'double_ten',
      score: 40,
      spawnSpecial: 'line_clear',
      swapChargeGain: 2,
      endlessMoveBonus: 1,
    });

    expect(classifyMove([6, 6, 6, 6, 6], false, 10)).toMatchObject({
      valid: true,
      tier: 'overdrive',
      score: 90,
      spawnSpecial: 'bomb',
      swapChargeGain: 2,
      endlessMoveBonus: 2,
    });

    // Dynamic targetSum = 12 (double = 24, triple = 36)
    expect(classifyMove([6, 6], false, 12)).toMatchObject({
      valid: true,
      tier: 'pair',
      score: 12,
    });
    expect(classifyMove([3, 4, 5], false, 12)).toMatchObject({
      valid: true,
      tier: 'precision',
      score: 18,
    });
    expect(classifyMove([6, 6, 6, 6], false, 12)).toMatchObject({
      valid: true,
      tier: 'double_ten',
      score: 48,
      spawnSpecial: 'line_clear',
      endlessMoveBonus: 1,
    });
    expect(classifyMove([6, 6, 6, 6, 6, 6], false, 12)).toMatchObject({
      valid: true,
      tier: 'overdrive',
      score: 108,
      spawnSpecial: 'bomb',
      endlessMoveBonus: 2,
    });
    expect(classifyMove([3, 3, 3, 3], true, 12)).toMatchObject({
      valid: true,
      tier: 'loop_burst',
      score: 36,
      endlessMoveBonus: 2,
    });
  });
});

describe('V2 objectives and progress tracking', () => {
  const baseStats = {
    score: 0,
    colorsCleared: {},
    goldenCleared: 0,
    keysCollected: 0,
    remainingTiles: 10,
  };

  it('evaluates clear_golden, drop_keys, clear_board, score, and color objectives', () => {
    expect(isObjectiveComplete({ type: 'clear_golden', targetCount: 5 }, { ...baseStats, goldenCleared: 4 })).toBe(false);
    expect(isObjectiveComplete({ type: 'clear_golden', targetCount: 5 }, { ...baseStats, goldenCleared: 5 })).toBe(true);

    expect(isObjectiveComplete({ type: 'drop_keys', targetCount: 2 }, { ...baseStats, keysCollected: 1 })).toBe(false);
    expect(isObjectiveComplete({ type: 'drop_keys', targetCount: 2 }, { ...baseStats, keysCollected: 2 })).toBe(true);

    expect(isObjectiveComplete({ type: 'clear_board' }, { ...baseStats, remainingTiles: 1 })).toBe(false);
    expect(isObjectiveComplete({ type: 'clear_board' }, { ...baseStats, remainingTiles: 0 })).toBe(true);

    expect(isObjectiveComplete({ type: 'score', targetScore: 100 }, { ...baseStats, score: 100 })).toBe(true);
    expect(
      isObjectiveComplete(
        { type: 'clear_color', colorId: 'emerald', targetCount: 3 },
        { ...baseStats, colorsCleared: { emerald: 3 } },
      ),
    ).toBe(true);
  });

  it('computes final score with leftover moves bonus and star progression accurately', () => {
    expect(calculateFinalLevelScore(120, 4)).toBe(120 + 4 * MOVES_BONUS_PER_MOVE);
    expect(calculateStars(200, [120, 200, 280])).toBe(2);

    const level1 = getLevelById(1);
    expect(level1).toBeDefined();
    if (!level1) return;

    const initial: PlayerProgress = createDefaultProgress();
    const afterTwoStars = applyLevelCompletion(initial, level1, 200, 200);
    expect(afterTwoStars.totalStars).toBe(2);
    expect(isLevelUnlocked(afterTwoStars, 2)).toBe(true);

    const afterThreeStars = applyLevelCompletion(afterTwoStars, level1, 290, 290);
    expect(afterThreeStars.totalStars).toBe(3);

    const afterWorseReplay = applyLevelCompletion(afterThreeStars, level1, 130, 130);
    expect(afterWorseReplay.totalStars).toBe(3);
    expect(afterWorseReplay.highestScore).toBe(290);
  });

  it('tracks endlessHighScore monotonically', () => {
    const run1 = applyEndlessScore(createDefaultProgress(), 510);
    expect(run1.endlessHighScore).toBe(510);
    const run2 = applyEndlessScore(run1, 220);
    expect(run2.endlessHighScore).toBe(510);
  });
});
