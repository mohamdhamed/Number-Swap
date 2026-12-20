import { evaluateOperands, matchesRule } from './theorems';
import type {
  GridPos,
  LevelConfig,
  LevelObjective,
  MoveClassification,
  MoveTier,
  NumberTheoryRule,
  PathOperand,
  PlayerProgress,
  SelectionState,
  SpecialPieceType,
  TileColorId,
} from './types';

/** Maximum number of tactical Swap charges a player can hold. */
export const MAX_SWAP_CHARGES = 5;

/** Swap progress points needed to earn +1 tactical Swap charge. */
export const SWAP_PROGRESS_PER_CHARGE = 2;

/** Bonus points awarded for each leftover move when winning a Journey level. */
export const MOVES_BONUS_PER_MOVE = 20;

/** Snapshot of board metrics used to evaluate Journey level win conditions. */
export interface ObjectiveProgress {
  score: number;
  colorsCleared: Readonly<Partial<Record<TileColorId, number>>>;
  goldenCleared: number;
  keysCollected: number;
  remainingTiles: number;
}

/** Compute final Journey level score including leftover-moves bonus. */
export function calculateFinalLevelScore(score: number, movesLeft: number): number {
  return score + Math.max(0, movesLeft) * MOVES_BONUS_PER_MOVE;
}

/** Return true if two coordinates reference the same grid cell. */
export function posEquals(a: GridPos, b: GridPos): boolean {
  return a.col === b.col && a.row === b.row;
}

/** Return true if two cells are orthogonally adjacent (up, down, left, right only). */
export function isOrthogonalAdjacent(a: GridPos, b: GridPos): boolean {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1;
}

/** Return true if `pos` already exists in the current selection path. */
export function isInPath(path: readonly GridPos[], pos: GridPos): boolean {
  return path.some((item) => posEquals(item, pos));
}

/** Create an empty selection state. */
export function createEmptySelection(): SelectionState {
  return { path: [], isLoop: false };
}

export type SelectionStepAction =
  | 'start'
  | 'extend'
  | 'backtrack'
  | 'close_loop'
  | 'unclose_loop'
  | 'noop';

/**
 * Advance a 4-directional Snake Path selection by one candidate cell.
 *
 * Rules:
 * - Empty path starts at `candidate`.
 * - Dragging back onto `path[length - 2]` smoothly backtracks (or uncloses a locked loop).
 * - Only orthogonal neighbors (4-way) are accepted.
 * - Returning to an earlier cell when `path.length >= 4` closes a loop without duplicating the cell.
 */
export function stepSelection(
  selection: SelectionState,
  candidate: GridPos,
): { next: SelectionState; action: SelectionStepAction } {
  const { path, isLoop } = selection;

  if (path.length === 0) {
    return {
      next: { path: [{ col: candidate.col, row: candidate.row }], isLoop: false },
      action: 'start',
    };
  }

  const last = path[path.length - 1];
  if (last === undefined || posEquals(last, candidate)) {
    return { next: selection, action: 'noop' };
  }

  const prev = path.length >= 2 ? path[path.length - 2] : undefined;

  if (isLoop) {
    if (prev !== undefined && posEquals(prev, candidate)) {
      return {
        next: { path: path.map((p) => ({ col: p.col, row: p.row })), isLoop: false },
        action: 'unclose_loop',
      };
    }
    return { next: selection, action: 'noop' };
  }

  if (prev !== undefined && posEquals(prev, candidate)) {
    return {
      next: {
        path: path.slice(0, -1).map((p) => ({ col: p.col, row: p.row })),
        isLoop: false,
      },
      action: 'backtrack',
    };
  }

  if (!isOrthogonalAdjacent(last, candidate)) {
    return { next: selection, action: 'noop' };
  }

  const existingIndex = path.findIndex((item) => posEquals(item, candidate));
  if (existingIndex === -1) {
    return {
      next: {
        path: [...path.map((p) => ({ col: p.col, row: p.row })), { col: candidate.col, row: candidate.row }],
        isLoop: false,
      },
      action: 'extend',
    };
  }

  if (path.length >= 4) {
    return {
      next: {
        path: path.map((p) => ({ col: p.col, row: p.row })),
        isLoop: true,
        loopAnchor: { col: candidate.col, row: candidate.row },
      },
      action: 'close_loop',
    };
  }

  return { next: selection, action: 'noop' };
}

/** Return true if a sequence of operands evaluates cleanly and satisfies `rule`. */
export function isValidMove(operands: readonly PathOperand[], rule: NumberTheoryRule): boolean {
  if (operands.length < 2) {
    return false;
  }
  const { validExpression, result } = evaluateOperands(operands);
  return validExpression && matchesRule(result, rule);
}

/**
 * Unified Escalator across all 4 Number Theory theorems.
 */
export function classifyMove(
  operands: readonly PathOperand[],
  isLoop: boolean,
  rule: NumberTheoryRule,
): MoveClassification {
  const { validExpression, result } = evaluateOperands(operands);
  if (operands.length < 2 || !validExpression || !matchesRule(result, rule)) {
    return {
      valid: false,
      validExpression,
      sum: result,
      tier: null,
      multiplier: 0,
      score: 0,
      swapChargeGain: 0,
      endlessMoveBonus: 0,
    };
  }

  let tier: MoveTier = 'pair';
  let multiplier = 1.0;
  let spawnSpecial: SpecialPieceType | undefined;
  let swapChargeGain = 0;
  let endlessMoveBonus = 0;

  if (isLoop) {
    tier = 'loop_burst';
    multiplier = 3.0;
    swapChargeGain = 2;
    endlessMoveBonus = 2;
  } else {
    let isOverdrive = false;
    let isDouble = false;
    let isPrecision = operands.length >= 3;

    switch (rule.kind) {
      case 'multiples':
        isOverdrive = result >= rule.base * 3;
        isDouble = result >= rule.base * 2;
        break;
      case 'fibonacci':
        isOverdrive = result >= 34;
        isDouble = result >= 21;
        isPrecision = isPrecision || result >= 13;
        break;
      case 'squares':
        isOverdrive = result >= 36;
        isDouble = result >= 25;
        isPrecision = isPrecision || result >= 16;
        break;
      case 'primes':
        isOverdrive = result >= 29;
        isDouble = result >= 17;
        isPrecision = isPrecision || result >= 13;
        break;
    }

    if (isOverdrive) {
      tier = 'overdrive';
      multiplier = 3.0;
      spawnSpecial = 'bomb';
      swapChargeGain = 2;
      endlessMoveBonus = 2;
    } else if (isDouble) {
      tier = 'double_ten';
      multiplier = 2.0;
      spawnSpecial = 'line_clear';
      swapChargeGain = 2;
      endlessMoveBonus = 1;
    } else if (isPrecision) {
      tier = 'precision';
      multiplier = 1.5;
      swapChargeGain = 1;
      endlessMoveBonus = 0;
    }
  }

  return {
    valid: true,
    validExpression: true,
    sum: result,
    tier,
    multiplier,
    score: Math.round(result * multiplier),
    ...(spawnSpecial ? { spawnSpecial } : {}),
    swapChargeGain,
    endlessMoveBonus,
  };
}

/** Determine earned stars (0..3) from a score against ascending thresholds. */
export function calculateStars(
  metric: number,
  thresholds: readonly [number, number, number],
): 0 | 1 | 2 | 3 {
  let stars: 0 | 1 | 2 | 3 = 0;
  if (metric >= thresholds[0]) stars = 1;
  if (metric >= thresholds[1]) stars = 2;
  if (metric >= thresholds[2]) stars = 3;
  return stars;
}

/** Check whether the current board metrics satisfy a Journey level's objective. */
export function isObjectiveComplete(
  objective: LevelObjective,
  stats: ObjectiveProgress,
): boolean {
  switch (objective.type) {
    case 'score':
      return stats.score >= objective.targetScore;
    case 'clear_color':
      return (stats.colorsCleared[objective.colorId] ?? 0) >= objective.targetCount;
    case 'clear_multiple_colors':
      return objective.targets.every(
        (target) => (stats.colorsCleared[target.colorId] ?? 0) >= target.targetCount,
      );
    case 'clear_golden':
      return stats.goldenCleared >= objective.targetCount;
    case 'drop_keys':
      return stats.keysCollected >= objective.targetCount;
    case 'clear_board':
      return stats.remainingTiles === 0;
  }
}

/**
 * Compute updated player progress after completing a Journey level (pure & immutable).
 */
export function applyLevelCompletion(
  progress: PlayerProgress,
  level: LevelConfig,
  score: number,
  metric: number,
): PlayerProgress {
  const earnedStars = calculateStars(metric, level.starThresholds);
  const previousStars = progress.levelStars[level.id] ?? 0;
  const nextLevelStars: Record<number, number> = { ...progress.levelStars };
  let totalStars = progress.totalStars;

  if (earnedStars > previousStars) {
    nextLevelStars[level.id] = earnedStars;
    totalStars += earnedStars - previousStars;
  }

  return {
    levelsCompleted: Math.max(progress.levelsCompleted, level.id),
    totalStars,
    highestScore: Math.max(progress.highestScore, score),
    endlessHighScore: progress.endlessHighScore,
    levelStars: nextLevelStars,
    masterVolume: progress.masterVolume,
  };
}

/** Compute updated player progress after an Endless run ends. */
export function applyEndlessScore(progress: PlayerProgress, score: number): PlayerProgress {
  return {
    ...progress,
    highestScore: Math.max(progress.highestScore, score),
    endlessHighScore: Math.max(progress.endlessHighScore, score),
    levelStars: { ...progress.levelStars },
  };
}
