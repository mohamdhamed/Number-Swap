import { describe, expect, it } from 'vitest';
import { generateUniquePuzzle } from '../src/core/calcudoku/generator';
import {
  LEVELS,
  buildDailyPuzzle,
  buildLevelPuzzle,
  calculatePuzzleStars,
} from '../src/core/calcudoku/levels';
import {
  countSolutions,
  findSmartHint,
  getBoardConflicts,
  getBoxIndex,
  getCageStatus,
  isPuzzleSolved,
} from '../src/core/calcudoku/solver';
import {
  evaluateCageValues,
  formatCageLabel,
  isFibonacci,
  isPerfectSquare,
  isPrime,
  matchesTheoryRule,
} from '../src/core/calcudoku/theorems';
import type { GridSize, Puzzle } from '../src/core/calcudoku/types';
import {
  TUTORIAL_INITIAL_VALUES,
  TUTORIAL_PUZZLE,
  TUTORIAL_STEPS,
} from '../src/core/calcudoku/tutorial';
import {
  createDefaultV4Progress,
  recordDailyWin,
  recordLevelWin,
} from '../src/storage/v4Progress';

function isOrthogonallyConnected(cells: readonly number[], size: GridSize): boolean {
  if (cells.length <= 1) return true;
  const set = new Set(cells);
  const visited = new Set<number>([cells[0]!]);
  const queue = [cells[0]!];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const r = Math.floor(cur / size);
    const c = cur % size;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push((r - 1) * size + c);
    if (r < size - 1) neighbors.push((r + 1) * size + c);
    if (c > 0) neighbors.push(r * size + (c - 1));
    if (c < size - 1) neighbors.push(r * size + (c + 1));
    for (const n of neighbors) {
      if (set.has(n) && !visited.has(n)) {
        visited.add(n);
        queue.push(n);
      }
    }
  }
  return visited.size === cells.length;
}

function assertValidPuzzle(puzzle: Puzzle): void {
  const { size, useBoxes, solution, cages } = puzzle;
  const total = size * size;
  expect(solution.length).toBe(total);
  expect(getBoardConflicts(solution, size, useBoxes).size).toBe(0);

  // Every cell covered exactly once across cages, and every cage is connected.
  const covered = new Set<number>();
  for (const cage of cages) {
    expect(cage.cells.length).toBeGreaterThanOrEqual(1);
    expect(isOrthogonallyConnected(cage.cells, size)).toBe(true);
    for (const idx of cage.cells) {
      expect(covered.has(idx)).toBe(false);
      covered.add(idx);
    }
  }
  expect(covered.size).toBe(total);

  // Solution passes isPuzzleSolved.
  expect(isPuzzleSolved(solution, puzzle)).toBe(true);

  // Box validity on 6x6 with useBoxes.
  if (useBoxes && size === 6) {
    for (let b = 0; b < 6; b++) {
      const vals = new Set<number>();
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          if (getBoxIndex(r, c, 6) === b) vals.add(solution[r * 6 + c]!);
        }
      }
      expect(vals.size).toBe(6);
    }
  }

  // Strictly unique solution!
  const check = countSolutions(puzzle, 2, 120000);
  expect(check.aborted).toBe(false);
  expect(check.count).toBe(1);
}

describe('Calcudoku math & theory helpers', () => {
  it('checks primes, squares, fibonacci, and rule matching', () => {
    expect(isPrime(2)).toBe(true);
    expect(isPrime(13)).toBe(true);
    expect(isPrime(15)).toBe(false);
    expect(isPerfectSquare(9)).toBe(true);
    expect(isPerfectSquare(25)).toBe(true);
    expect(isPerfectSquare(10)).toBe(false);
    expect(isFibonacci(5)).toBe(true);
    expect(isFibonacci(21)).toBe(true);
    expect(isFibonacci(20)).toBe(false);

    expect(matchesTheoryRule(9, { kind: 'multiples', base: 3 })).toBe(true);
    expect(matchesTheoryRule(7, { kind: 'primes', minVal: 5 })).toBe(true);
    expect(matchesTheoryRule(3, { kind: 'primes', minVal: 5 })).toBe(false);
    expect(matchesTheoryRule(13, { kind: 'fibonacci', minVal: 5 })).toBe(true);
    expect(matchesTheoryRule(16, { kind: 'squares', minVal: 4 })).toBe(true);
  });

  it('evaluates +, -, *, and exact integer / cages accurately', () => {
    expect(evaluateCageValues([1, 2, 4], '+')).toBe(7);
    expect(evaluateCageValues([2, 3, 4], '*')).toBe(24);
    expect(evaluateCageValues([2, 5], '-')).toBe(3);
    expect(evaluateCageValues([6, 2], '/')).toBe(3);
    expect(evaluateCageValues([5, 2], '/')).toBeNull();
    expect(evaluateCageValues([1, 2, 3], '-')).toBeNull();
    expect(formatCageLabel({ kind: 'exact', target: 12, operator: '*' })).toBe('12×');
    expect(formatCageLabel({ kind: 'theory', rule: { kind: 'primes', minVal: 5 }, operator: '+' })).toBe('PRIME+');
  });
});

describe('Calcudoku generator & uniqueness verification', () => {
  it('generates valid unique-solution puzzles for all 16 Journey levels', () => {
    expect(LEVELS.length).toBe(16);
    for (const lvl of LEVELS) {
      const puzzle = buildLevelPuzzle(lvl);
      assertValidPuzzle(puzzle);
    }
  });

  it('generates valid unique-solution Daily Puzzles across all 7 days of the week', () => {
    const dates = [
      '2026-12-21', // Mon
      '2026-12-22', // Tue
      '2026-12-23', // Wed
      '2026-12-24', // Thu
      '2026-12-25', // Fri
      '2026-12-26', // Sat
      '2026-12-27', // Sun
    ];
    for (const dk of dates) {
      const { puzzle } = buildDailyPuzzle(dk);
      assertValidPuzzle(puzzle);
    }
  });

  it('detects conflicts, cage statuses, and produces accurate smart hints', () => {
    const puzzle = generateUniquePuzzle({
      size: 4,
      difficulty: 'easy',
      seed: 4242,
      allowedOperators: ['+', '-'],
      theoryRule: { kind: 'multiples', base: 3 },
      theoryRatio: 0.3,
    });
    assertValidPuzzle(puzzle);

    const board = new Array<number>(16).fill(0);
    for (const idx of puzzle.givenIndices) {
      board[idx] = puzzle.solution[idx]!;
    }

    // Conflict check on duplicate row values
    const testConflict = [...puzzle.solution];
    testConflict[0] = testConflict[1]!;
    expect(getBoardConflicts(testConflict, 4, false).size).toBeGreaterThanOrEqual(2);

    // Smart hint on an empty board cell returns the verified unique solution digit
    const hint = findSmartHint(board, puzzle);
    expect(hint).not.toBeNull();
    expect(hint?.value).toBe(puzzle.solution[hint!.cellIndex]);

    // Cage status reflects valid when filled with solution values
    const firstCage = puzzle.cages.find((c) => c.cells.length >= 2)!;
    const solvedCopy = new Array<number>(16).fill(0);
    for (const idx of firstCage.cells) solvedCopy[idx] = puzzle.solution[idx]!;
    expect(getCageStatus(solvedCopy, firstCage)).toBe('valid');
  });
});

describe('V4 progress & star calculations', () => {
  it('computes stars and tracks daily streaks accurately', () => {
    expect(calculatePuzzleStars(60, 90, 0, 0)).toBe(3);
    expect(calculatePuzzleStars(120, 90, 1, 0)).toBe(2);
    expect(calculatePuzzleStars(300, 90, 2, 2)).toBe(1);

    let p = createDefaultV4Progress();
    p = recordLevelWin(p, 1, 2, 100);
    p = recordLevelWin(p, 1, 3, 75);
    expect(p.levelsCompleted).toBe(1);
    expect(p.totalStars).toBe(3);
    expect(p.levelBestTimeSec[1]).toBe(75);

    p = recordDailyWin(p, '2026-12-22');
    expect(p.dailyStreak).toBe(1);
    p = recordDailyWin(p, '2026-12-22'); // idempotent
    expect(p.dailyStreak).toBe(1);
    p = recordDailyWin(p, '2026-12-23'); // consecutive
    expect(p.dailyStreak).toBe(2);
    p = recordDailyWin(p, '2026-12-26'); // gap resets streak
    expect(p.dailyStreak).toBe(1);
    expect(p.lang).toBe('ar');
    expect(p.tutorialDone).toBe(false);
  });

  it('validates the guided tutorial puzzle and completing all 4 steps solves it', () => {
    assertValidPuzzle(TUTORIAL_PUZZLE);
    const board = [...TUTORIAL_INITIAL_VALUES];
    expect(isPuzzleSolved(board, TUTORIAL_PUZZLE)).toBe(false);
    for (const step of TUTORIAL_STEPS) {
      expect(board[step.targetCell]).toBe(0);
      expect(TUTORIAL_PUZZLE.solution[step.targetCell]).toBe(step.expectedDigit);
      board[step.targetCell] = step.expectedDigit;
    }
    expect(isPuzzleSolved(board, TUTORIAL_PUZZLE)).toBe(true);
  });
});
