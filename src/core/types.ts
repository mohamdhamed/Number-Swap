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

/** Power-up special piece types spawned by high-value chains. */
export type SpecialPieceType = 'line_clear' | 'bomb';

/** Orientation for a `line_clear` special piece. */
export type LineOrientation = 'row' | 'col';

/** Board obstacle types. */
export type ObstacleType = 'ice' | 'stone';

/** Supported gameplay modes. */
export type GameMode = 'journey' | 'endless';

/** Subtle ambient glow palette per chapter. */
export type ChapterTheme = 'cyan' | 'emerald' | 'amber' | 'violet';

/** Escalator classification tier for a valid move. */
export type MoveTier = 'pair' | 'precision' | 'double_ten' | 'overdrive' | 'loop_burst';

/** Zero-based grid coordinate. */
export interface GridPos {
  col: number;
  row: number;
}

/** Single tile placed on the game board. */
export interface Tile {
  id: number;
  /** `null` only for `stone` obstacles. */
  value: Digit | null;
  /** `null` only for `stone` obstacles. */
  colorId: TileColorId | null;
  col: number;
  row: number;
  special?: SpecialPieceType;
  lineOrientation?: LineOrientation;
  obstacle?: ObstacleType;
}

/** Live selection state for 4-directional Snake Path dragging. */
export interface SelectionState {
  path: GridPos[];
  isLoop: boolean;
  loopAnchor?: GridPos;
}

/** Rule-of-10 Escalator classification result for a candidate move. */
export interface MoveClassification {
  valid: boolean;
  sum: number;
  tier: MoveTier | null;
  multiplier: number;
  score: number;
  spawnSpecial?: SpecialPieceType;
  /** Progress points toward next Swap charge (2 progress = +1 Swap charge). */
  swapChargeGain: number;
  /** Extra moves refunded in Endless Move Bank mode. */
  endlessMoveBonus: number;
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

/** Complete configuration for a single playable Journey level. */
export interface LevelConfig {
  id: number;
  name: string;
  gridSize: number;
  moves: number;
  difficulty: 'easy' | 'medium' | 'hard';
  objective: LevelObjective;
  starThresholds: readonly [number, number, number];
  theme: ChapterTheme;
  initialSwaps: number;
  allowedSpecialPieces: readonly SpecialPieceType[];
  obstacles?: readonly ObstaclePlacement[];
}

/** Current lifecycle state of a game session. */
export type GameStatus = 'playing' | 'won' | 'lost';

/** Persistent player progress and audio preference stored in localStorage. */
export interface PlayerProgress {
  levelsCompleted: number;
  totalStars: number;
  highestScore: number;
  endlessHighScore: number;
  /** Best star count (1..3) keyed by level ID. */
  levelStars: Record<number, number>;
  /** Master SFX volume in the range [0, 1]. */
  masterVolume: number;
}
