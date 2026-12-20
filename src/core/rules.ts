import type {
  GridPos,
  LevelConfig,
  LevelObjective,
  PlayerProgress,
  TileColorId,
} from './types';

/** Return true if two distinct cells are 8-directionally adjacent (including diagonals). */
export function isAdjacent(a: GridPos, b: GridPos): boolean {
  const dx = Math.abs(a.col - b.col);
  const dy = Math.abs(a.row - b.row);
  return (dx > 0 || dy > 0) && dx <= 1 && dy <= 1;
}

/** Return true if `pos` already exists in the current selection path. */
export function isInPath(path: readonly GridPos[], pos: GridPos): boolean {
  return path.some((item) => item.col === pos.col && item.row === pos.row);
}

/**
 * Return true if dragging onto `candidate` steps back to the immediately preceding tile.
 * Enables smooth undo-while-dragging in Phase 1 input handling.
 */
export function isBacktrackStep(path: readonly GridPos[], candidate: GridPos): boolean {
  if (path.length < 2) {
    return false;
  }
  const previous = path[path.length - 2];
  return (
    previous !== undefined &&
    previous.col === candidate.col &&
    previous.row === candidate.row
  );
}

/**
 * Enforce straight-line selection rules:
 * - An empty path accepts any cell.
 * - A 1-cell path accepts any adjacent neighbor.
 * - A 2+-cell path only accepts the next cell along the locked (dx, dy) direction.
 * - Duplicate cells are always rejected.
 */
export function canExtendSelection(path: readonly GridPos[], next: GridPos): boolean {
  if (path.length === 0) {
    return true;
  }
  if (isInPath(path, next)) {
    return false;
  }

  const last = path[path.length - 1];
  if (last === undefined) {
    return false;
  }

  if (path.length === 1) {
    return isAdjacent(last, next);
  }

  const first = path[0];
  const second = path[1];
  if (first === undefined || second === undefined) {
    return false;
  }

  const dirX = second.col - first.col;
  const dirY = second.row - first.row;

  return next.col === last.col + dirX && next.row === last.row + dirY;
}

/** Sum the numeric values of the selected tiles. */
export function calculateSelectionSum(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}

/** A move is valid when at least 2 tiles are selected and their sum is a positive multiple of 10. */
export function isValidMove(values: readonly number[]): boolean {
  if (values.length < 2) {
    return false;
  }
  const sum = calculateSelectionSum(values);
  return sum > 0 && sum % 10 === 0;
}

/** Return the score multiplier awarded for longer chains. */
export function calculateBonusMultiplier(selectionLength: number): number {
  if (selectionLength >= 6) {
    return 2.0;
  }
  if (selectionLength >= 4) {
    return 1.5;
  }
  return 1.0;
}

/** Calculate total points earned for a valid move, including chain multiplier. */
export function calculateMoveScore(values: readonly number[]): number {
  const sum = calculateSelectionSum(values);
  return sum * calculateBonusMultiplier(values.length);
}

/** Determine earned stars (0..3) from a score or clear count against ascending thresholds. */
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

/** Check whether the current board metrics satisfy a level's objective. */
export function isObjectiveComplete(
  objective: LevelObjective,
  score: number,
  colorsCleared: Readonly<Partial<Record<TileColorId, number>>>,
): boolean {
  switch (objective.type) {
    case 'score':
      return score >= objective.targetScore;
    case 'clear_color':
      return (colorsCleared[objective.colorId] ?? 0) >= objective.targetCount;
    case 'clear_multiple_colors':
      return objective.targets.every(
        (target) => (colorsCleared[target.colorId] ?? 0) >= target.targetCount,
      );
  }
}

/**
 * Compute updated player progress after completing a level (pure & immutable).
 * Uses `?? 0` instead of the legacy GML `|| 0` boolean trap so `totalStars` stays accurate.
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
    levelStars: nextLevelStars,
    masterVolume: progress.masterVolume,
  };
}
