/** Valid tile digits (1 through 6) — forces 3-5 tile planning chains. */
export type Digit = 1 | 2 | 3 | 4 | 5 | 6;

/** Six maximally distinct semantic color IDs mapped 1:1 to digits 1..6. */
export type TileColorId = 'cyan' | 'emerald' | 'amber' | 'orange' | 'rose' | 'violet';

/** Arithmetic operator attached to a tile (`'+'` is the default clean tile). */
export type TileOperator = '+' | '-' | '*' | '/';

/** Progressive operator spawning rules per level or Endless mode. */
export interface OperatorConfig {
  allowed: readonly TileOperator[];
  /** Probability [0..0.30] that a tile spawns with a non-addition operator. */
  nonAddRatio: number;
}

/** Single operand inside a sequential left-to-right expression path. */
export interface PathOperand {
  value: number;
  operator: TileOperator;
}

/** Multi-theorem number theory rule controlling valid move results. */
export type NumberTheoryRule =
  | { kind: 'multiples'; base: number }
  | { kind: 'fibonacci'; minVal: number }
  | { kind: 'squares'; minVal: number }
  | { kind: 'primes'; minVal: number };

/** Selectable Endless mode theorem variants. */
export type EndlessTheoremId = 'target_queue' | 'fibonacci' | 'squares' | 'primes';

/** Power-up special piece types spawned by high-value chains. */
export type SpecialPieceType = 'line_clear' | 'bomb';

/** Orientation for a `line_clear` special piece. */
export type LineOrientation = 'row' | 'col';

/** Board obstacle / special non-number item types. */
export type ObstacleType = 'ice' | 'stone' | 'key';

/** Supported gameplay modes. */
export type GameMode = 'journey' | 'endless';

/** Subtle ambient glow palette per chapter. */
export type ChapterTheme = 'cyan' | 'emerald' | 'amber' | 'violet';

/** Optional UI tag badge displayed on Journey level cards. */
export type LevelTag = 'GOLDEN' | 'PUZZLE' | 'KEYS' | 'BOMB' | 'VAULT';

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
  /** `null` for non-numbered items (`stone` and `key`). */
  value: Digit | null;
  /** `null` for non-numbered items (`stone` and `key`). */
  colorId: TileColorId | null;
  /** Operator applied when this tile is visited after the 1st tile in a drag. */
  operator: TileOperator;
  col: number;
  row: number;
  special?: SpecialPieceType;
  lineOrientation?: LineOrientation;
  obstacle?: ObstacleType;
  /** Remaining moves before a numbered tile explodes into a stone block (-2 moves penalty). */
  countdown?: number;
}

/** Live selection state for 4-directional Snake Path dragging. */
export interface SelectionState {
  path: GridPos[];
  isLoop: boolean;
  loopAnchor?: GridPos;
}

/** Escalator classification result for a candidate move against `rule`. */
export interface MoveClassification {
  valid: boolean;
  validExpression: boolean;
  /** Evaluated sequential result (or intermediate value before an invalid op). */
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

/** Discriminated union for Journey level win conditions. */
export type LevelObjective =
  | { type: 'score'; targetScore: number }
  | { type: 'clear_color'; colorId: TileColorId; targetCount: number }
  | { type: 'clear_multiple_colors'; targets: readonly ColorTarget[] }
  | { type: 'clear_golden'; targetCount: number }
  | { type: 'drop_keys'; targetCount: number }
  | { type: 'clear_board' };

/** Obstacle placement definition inside a level config. */
export interface ObstaclePlacement {
  type: ObstacleType;
  col: number;
  row: number;
}

/** Initial countdown tile placement inside a level config. */
export interface CountdownSpawn {
  col: number;
  row: number;
  turns: number;
}

/** Chapter grouping metadata displayed in the Journey view. */
export interface ChapterInfo {
  id: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  theme: ChapterTheme;
  theoremSummary: string;
  rulePreview: string;
}

/** Complete configuration for a single playable Journey level. */
export interface LevelConfig {
  id: number;
  chapterId: 1 | 2 | 3 | 4;
  name: string;
  tag?: LevelTag;
  gridSize: number;
  moves: number;
  difficulty: 'easy' | 'medium' | 'hard';
  rule: NumberTheoryRule;
  operatorConfig: OperatorConfig;
  objective: LevelObjective;
  starThresholds: readonly [number, number, number];
  theme: ChapterTheme;
  initialSwaps: number;
  allowedSpecialPieces: readonly SpecialPieceType[];
  noRefill?: boolean;
  seed?: number;
  goldenCells?: readonly GridPos[];
  obstacles?: readonly ObstaclePlacement[];
  countdownSpawns?: readonly CountdownSpawn[];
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
