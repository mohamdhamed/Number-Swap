import { describe, expect, it } from 'vitest';
import { LEVELS, getLevelById } from '../src/core/levels';
import { DIGIT_PALETTE, getDigitStyle } from '../src/core/palette';
import {
  applyLevelCompletion,
  calculateBonusMultiplier,
  calculateMoveScore,
  calculateStars,
  canExtendSelection,
  isAdjacent,
  isBacktrackStep,
  isObjectiveComplete,
  isValidMove,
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
  it('defines positive targets, ascending star thresholds, and in-bounds obstacles', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(5);

    for (const level of LEVELS) {
      expect(level.gridSize).toBeGreaterThanOrEqual(4);
      expect(level.moves).toBeGreaterThan(0);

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

describe('selection rules', () => {
  it('checks 8-directional adjacency excluding the same cell', () => {
    expect(isAdjacent({ col: 2, row: 2 }, { col: 2, row: 2 })).toBe(false);
    expect(isAdjacent({ col: 2, row: 2 }, { col: 3, row: 2 })).toBe(true);
    expect(isAdjacent({ col: 2, row: 2 }, { col: 3, row: 3 })).toBe(true);
    expect(isAdjacent({ col: 2, row: 2 }, { col: 4, row: 2 })).toBe(false);
  });

  it('allows straight horizontal, vertical, and diagonal chains', () => {
    const horizontal = [
      { col: 1, row: 2 },
      { col: 2, row: 2 },
    ];
    expect(canExtendSelection(horizontal, { col: 3, row: 2 })).toBe(true);
    expect(canExtendSelection(horizontal, { col: 2, row: 3 })).toBe(false);

    const vertical = [
      { col: 3, row: 0 },
      { col: 3, row: 1 },
    ];
    expect(canExtendSelection(vertical, { col: 3, row: 2 })).toBe(true);
    expect(canExtendSelection(vertical, { col: 4, row: 2 })).toBe(false);

    const diagonal = [
      { col: 0, row: 0 },
      { col: 1, row: 1 },
    ];
    expect(canExtendSelection(diagonal, { col: 2, row: 2 })).toBe(true);
    expect(canExtendSelection(diagonal, { col: 2, row: 1 })).toBe(false);
  });

  it('rejects duplicate cells and non-adjacent first steps', () => {
    expect(canExtendSelection([{ col: 2, row: 2 }], { col: 2, row: 2 })).toBe(false);
    expect(canExtendSelection([{ col: 2, row: 2 }], { col: 4, row: 4 })).toBe(false);
    expect(
      canExtendSelection(
        [
          { col: 0, row: 0 },
          { col: 1, row: 0 },
        ],
        { col: 0, row: 0 },
      ),
    ).toBe(false);
  });

  it('detects backtracking onto the immediately previous cell', () => {
    const path = [
      { col: 0, row: 0 },
      { col: 1, row: 0 },
      { col: 2, row: 0 },
    ];
    expect(isBacktrackStep(path, { col: 1, row: 0 })).toBe(true);
    expect(isBacktrackStep(path, { col: 0, row: 0 })).toBe(false);
    expect(isBacktrackStep([{ col: 0, row: 0 }], { col: 0, row: 0 })).toBe(false);
  });
});

describe('move validation and scoring', () => {
  it('validates moves as at least 2 tiles summing to a positive multiple of 10', () => {
    expect(isValidMove([])).toBe(false);
    expect(isValidMove([5])).toBe(false);
    expect(isValidMove([10])).toBe(false);
    expect(isValidMove([4, 5])).toBe(false);
    expect(isValidMove([0, 0])).toBe(false);
    expect(isValidMove([3, 7])).toBe(true);
    expect(isValidMove([5, 7, 8])).toBe(true);
  });

  it('applies chain length multipliers correctly', () => {
    expect(calculateBonusMultiplier(2)).toBe(1.0);
    expect(calculateBonusMultiplier(3)).toBe(1.0);
    expect(calculateBonusMultiplier(4)).toBe(1.5);
    expect(calculateBonusMultiplier(5)).toBe(1.5);
    expect(calculateBonusMultiplier(6)).toBe(2.0);
    expect(calculateMoveScore([2, 3, 2, 3])).toBe(15);
    expect(calculateMoveScore([1, 2, 3, 4, 5, 5])).toBe(40);
  });
});

describe('objectives and progress tracking', () => {
  it('evaluates score, clear_color, and clear_multiple_colors objectives', () => {
    expect(isObjectiveComplete({ type: 'score', targetScore: 120 }, 119, {})).toBe(false);
    expect(isObjectiveComplete({ type: 'score', targetScore: 120 }, 120, {})).toBe(true);

    expect(
      isObjectiveComplete({ type: 'clear_color', colorId: 'emerald', targetCount: 18 }, 0, {
        emerald: 17,
      }),
    ).toBe(false);
    expect(
      isObjectiveComplete({ type: 'clear_color', colorId: 'emerald', targetCount: 18 }, 0, {
        emerald: 18,
      }),
    ).toBe(true);

    const multiObjective = {
      type: 'clear_multiple_colors' as const,
      targets: [
        { colorId: 'rose' as const, targetCount: 12 },
        { colorId: 'cyan' as const, targetCount: 12 },
      ],
    };
    expect(isObjectiveComplete(multiObjective, 0, { rose: 12, cyan: 11 })).toBe(false);
    expect(isObjectiveComplete(multiObjective, 0, { rose: 12, cyan: 12 })).toBe(true);
  });

  it('computes star counts from thresholds', () => {
    expect(calculateStars(50, [100, 200, 300])).toBe(0);
    expect(calculateStars(100, [100, 200, 300])).toBe(1);
    expect(calculateStars(250, [100, 200, 300])).toBe(2);
    expect(calculateStars(300, [100, 200, 300])).toBe(3);
  });

  it('updates totalStars accurately on replay improvement (regression test for GML || 0 bug)', () => {
    const level1 = getLevelById(1);
    expect(level1).toBeDefined();
    if (!level1) return;

    const initial: PlayerProgress = createDefaultProgress();
    const afterTwoStars = applyLevelCompletion(initial, level1, 180, 180);
    expect(afterTwoStars.levelsCompleted).toBe(1);
    expect(afterTwoStars.levelStars[1]).toBe(2);
    expect(afterTwoStars.totalStars).toBe(2);
    expect(isLevelUnlocked(afterTwoStars, 2)).toBe(true);

    // Improving from 2 -> 3 stars must add only 1 star (total 3), not 2 (legacy || 0 bug gave 4).
    const afterThreeStars = applyLevelCompletion(afterTwoStars, level1, 260, 260);
    expect(afterThreeStars.levelStars[1]).toBe(3);
    expect(afterThreeStars.totalStars).toBe(3);
    expect(afterThreeStars.highestScore).toBe(260);

    // Replaying with fewer stars must never reduce saved stars or highestScore.
    const afterWorseReplay = applyLevelCompletion(afterThreeStars, level1, 130, 130);
    expect(afterWorseReplay.levelStars[1]).toBe(3);
    expect(afterWorseReplay.totalStars).toBe(3);
    expect(afterWorseReplay.highestScore).toBe(260);
  });
});
