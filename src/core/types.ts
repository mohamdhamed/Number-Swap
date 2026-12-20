/** Valid tile digits (1 through 9). */
export type Digit = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** Unique semantic color ID assigned 1:1 to each digit. */
export type TileColorId =
  | 'cyan'
  | 'emerald'
  | 'amber'
  | 'orange'
  | 'coral'
  | 'rose'
  | 'fuchsia'
  | 'indigo'
  | 'violet';

/** Power-up special piece types introduced in Phase 3. */
export type SpecialPieceType = 'line_clear' | 'bomb' | 'rainbow';

/** Board obstacle types introduced in Phase 3. */
export type ObstacleType = 'ice' | 'stone';

/** Zero-based grid coordinate. */
export interface GridPos {
  col: number;
  row: number;
}

/** Single tile placed on the game board. */
export interface Tile {
  id: number;
  value: Digit;
  colorId: TileColorId;
  col: number;
  row: number;
  special?: SpecialPieceType;
  obstacle?: ObstacleType;
}

/** Target count for a single color inside a multi-color objective. */
export interface ColorTarget {
  colorId: TileColorId;
  targetCount: number;
}

/**
 * Discriminated union for level win conditions.
 * Replaces the inconsistent legacy GML schema where Level 4 omitted `objective_value`.
 */
export type LevelObjective =
  | { type: 'score'; targetScore: number }
  | { type: 'clear_color'; colorId: TileColorId; targetCount: number }
  | { type: 'clear_multiple_colors'; targets: readonly ColorTarget[] };

/** Obstacle placement definition inside a level config. */
export interface ObstaclePlacement {
  type: ObstacleType;
  col: number;
  row: number;
}

/** Complete configuration for a single playable level. */
export interface LevelConfig {
  id: number;
  name: string;
  gridSize: number;
  moves: number;
  difficulty: 'easy' | 'medium' | 'hard';
  objective: LevelObjective;
  starThresholds: readonly [number, number, number];
  theme: 'garden' | 'forest' | 'desert';
  allowedSpecialPieces: readonly SpecialPieceType[];
  obstacles?: readonly ObstaclePlacement[];
}

/** Current lifecycle state of a level session. */
export type GameStatus = 'playing' | 'won' | 'lost';

/** Persistent player progress and audio preference stored in localStorage. */
export interface PlayerProgress {
  levelsCompleted: number;
  totalStars: number;
  highestScore: number;
  /** Best star count (1..3) keyed by level ID. */
  levelStars: Record<number, number>;
  /** Master SFX volume in the range [0, 1]. */
  masterVolume: number;
}
