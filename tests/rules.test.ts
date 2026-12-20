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

describe('palette', () => {
  it('assigns a unique colorId to every digit 1..9 (fixes duplicate c_lime)', () => {
    const digits: Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const colorIds = digits.map((digit) => DIGIT_PALETTE[digit]);
    expect(new Set(colorIds).size).toBe(9);
    expect(DIGIT_PALETTE[2]).not.toBe(DIGIT_PALETTE[8]);
  });

  it('returns distinct display labels for digits 2 and 8', () => {
    expect(getDigitStyle(2).label).not.toBe(getDigitStyle(8).label);
  });
});

describe('levels configuration', () => {
  it('defines 6 valid Journey levels with ascending star thresholds and in-bounds obstacles', () => {
    expect(LEVELS.length).toBe(6);

    for (const level of LEVELS) {
      expect(level.gridSize).toBeGreaterThanOrEqual(6);
      expect(level.moves).toBeGreaterThan(0);
      expect(level.initialSwaps).toBeGreaterThanOrEqual(1);

      const [s1, s2, s3] = level.starThresholds;
      expect(s1).toBeGreaterThan(0);
      expect(s2).toBeGreaterThan(s1);
      expect(s3).toBeGreaterThan(s2);

      if (level.objective.type === 'score') {
        expect(level.objective.targetScore).toBeGreaterThan(10);
      } else if (level.objective.type === 'clear_color') {
        expect(level.objective.targetCount).toBeGreaterThan(0);
      } else {
        expect(level.objective.targets.length).toBeGreaterThan(0);
        for (const target of level.objective.targets) {
          expect(target.targetCount).toBeGreaterThan(0);
        }
      }

      for (const obstacle of level.obstacles ?? []) {
        expect(obstacle.col).toBeGreaterThanOrEqual(0);
        expect(obstacle.col).toBeLessThan(level.gridSize);
        expect(obstacle.row).toBeGreaterThanOrEqual(0);
        expect(obstacle.row).toBeLessThan(level.gridSize);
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

    const r1 = stepSelection(sel, { col: 0, row: 0 });
    expect(r1.action).toBe('start');
    sel = r1.next;

    // Diagonal rejected
    const diag = stepSelection(sel, { col: 1, row: 1 });
    expect(diag.action).toBe('noop');
    expect(diag.next.path).toHaveLength(1);

    // Orthogonal right
    const r2 = stepSelection(sel, { col: 1, row: 0 });
    expect(r2.action).toBe('extend');
    sel = r2.next;

    // Bend down (unlike legacy straight line)
    const r3 = stepSelection(sel, { col: 1, row: 1 });
    expect(r3.action).toBe('extend');
    sel = r3.next;
    expect(sel.path).toHaveLength(3);

    // Backtrack pops last cell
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

    // Further extension while loop is locked is ignored.
    const locked = stepSelection(closed.next, { col: 0, row: 2 });
    expect(locked.action).toBe('noop');

    // Backtracking onto path[length - 2] uncloses the loop cleanly.
    const unclosed = stepSelection(closed.next, { col: 1, row: 1 });
    expect(unclosed.action).toBe('unclose_loop');
    expect(unclosed.next.isLoop).toBe(false);
    expect(unclosed.next.path).toHaveLength(4);
  });
});

describe('Rule-of-10 Escalator classification', () => {
  it('validates moves properly', () => {
    expect(isValidMove([])).toBe(false);
    expect(isValidMove([10])).toBe(false);
    expect(isValidMove([3, 8])).toBe(false);
    expect(isValidMove([3, 7])).toBe(true);
  });

  it('classifies pair, precision, double_ten, overdrive, and loop_burst tiers', () => {
    const pair = classifyMove([3, 7], false);
    expect(pair).toMatchObject({
      valid: true,
      tier: 'pair',
      multiplier: 1.0,
      score: 10,
      swapChargeGain: 0,
      endlessMoveBonus: 0,
    });
    expect(pair.spawnSpecial).toBeUndefined();

    const precision = classifyMove([2, 3, 5], false);
    expect(precision).toMatchObject({
      valid: true,
      tier: 'precision',
      multiplier: 1.5,
      score: 15,
      swapChargeGain: 1,
      endlessMoveBonus: 0,
    });

    const doubleTen = classifyMove([6, 7, 7], false);
    expect(doubleTen).toMatchObject({
      valid: true,
      tier: 'double_ten',
      multiplier: 2.0,
      score: 40,
      spawnSpecial: 'line_clear',
      swapChargeGain: 2,
      endlessMoveBonus: 1,
    });

    const overdrive = classifyMove([8, 8, 7, 7], false);
    expect(overdrive).toMatchObject({
      valid: true,
      tier: 'overdrive',
      multiplier: 3.0,
      score: 90,
      spawnSpecial: 'bomb',
      swapChargeGain: 2,
      endlessMoveBonus: 2,
    });

    const loopBurst = classifyMove([2, 3, 2, 3], true);
    expect(loopBurst).toMatchObject({
      valid: true,
      tier: 'loop_burst',
      multiplier: 3.0,
      score: 30,
      swapChargeGain: 2,
      endlessMoveBonus: 2,
    });
    expect(loopBurst.spawnSpecial).toBeUndefined();

    const invalid = classifyMove([4, 4, 3], false);
    expect(invalid.valid).toBe(false);
    expect(invalid.tier).toBeNull();
  });
});

describe('objectives and progress tracking', () => {
  it('evaluates score, clear_color, and clear_multiple_colors objectives', () => {
    expect(isObjectiveComplete({ type: 'score', targetScore: 120 }, 119, {})).toBe(false);
    expect(isObjectiveComplete({ type: 'score', targetScore: 120 }, 120, {})).toBe(true);

    expect(
      isObjectiveComplete({ type: 'clear_color', colorId: 'emerald', targetCount: 16 }, 0, {
        emerald: 15,
      }),
    ).toBe(false);
    expect(
      isObjectiveComplete({ type: 'clear_color', colorId: 'emerald', targetCount: 16 }, 0, {
        emerald: 16,
      }),
    ).toBe(true);

    const multiObjective = {
      type: 'clear_multiple_colors' as const,
      targets: [
        { colorId: 'rose' as const, targetCount: 10 },
        { colorId: 'cyan' as const, targetCount: 10 },
      ],
    };
    expect(isObjectiveComplete(multiObjective, 0, { rose: 10, cyan: 9 })).toBe(false);
    expect(isObjectiveComplete(multiObjective, 0, { rose: 10, cyan: 10 })).toBe(true);
  });

  it('computes final level score with leftover moves bonus and star counts', () => {
    expect(calculateFinalLevelScore(120, 0)).toBe(120);
    expect(calculateFinalLevelScore(120, 5)).toBe(120 + 5 * MOVES_BONUS_PER_MOVE);
    expect(calculateFinalLevelScore(120, -2)).toBe(120);

    expect(calculateStars(50, [100, 200, 300])).toBe(0);
    expect(calculateStars(100, [100, 200, 300])).toBe(1);
    expect(calculateStars(250, [100, 200, 300])).toBe(2);
    expect(calculateStars(300, [100, 200, 300])).toBe(3);

    const level3 = getLevelById(3);
    const level4 = getLevelById(4);
    expect(level3?.starThresholds).toEqual([180, 320, 460]);
    expect(level4?.starThresholds).toEqual([220, 380, 540]);
  });

  it('updates totalStars accurately on replay improvement (regression test for GML || 0 bug)', () => {
    const level1 = getLevelById(1);
    expect(level1).toBeDefined();
    if (!level1) return;

    const initial: PlayerProgress = createDefaultProgress();
    const afterTwoStars = applyLevelCompletion(initial, level1, 240, 240);
    expect(afterTwoStars.levelsCompleted).toBe(1);
    expect(afterTwoStars.levelStars[1]).toBe(2);
    expect(afterTwoStars.totalStars).toBe(2);
    expect(isLevelUnlocked(afterTwoStars, 2)).toBe(true);

    const afterThreeStars = applyLevelCompletion(afterTwoStars, level1, 360, 360);
    expect(afterThreeStars.levelStars[1]).toBe(3);
    expect(afterThreeStars.totalStars).toBe(3);
    expect(afterThreeStars.highestScore).toBe(360);

    const afterWorseReplay = applyLevelCompletion(afterThreeStars, level1, 130, 130);
    expect(afterWorseReplay.levelStars[1]).toBe(3);
    expect(afterWorseReplay.totalStars).toBe(3);
    expect(afterWorseReplay.highestScore).toBe(360);
  });

  it('updates endlessHighScore without ever lowering it', () => {
    const initial = createDefaultProgress();
    const run1 = applyEndlessScore(initial, 640);
    expect(run1.endlessHighScore).toBe(640);
    expect(run1.highestScore).toBe(640);

    const run2 = applyEndlessScore(run1, 320);
    expect(run2.endlessHighScore).toBe(640);
    expect(run2.highestScore).toBe(640);
  });
});
