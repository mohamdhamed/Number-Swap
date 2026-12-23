export type GridSize = 4 | 5 | 6;

export type Operator = '+' | '-' | '*' | '/';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type FeedbackMode = 'zen' | 'challenge';

export type Lang = 'ar' | 'en';

export type ChapterTheme = 'cyan' | 'emerald' | 'amber' | 'violet';

export type GameMode = 'journey' | 'daily' | 'quick';

/**
 * Number Theory constraints allowed inside Theory Cages.
 * Targets are always calibrated to the grid size `N` so puzzles stay realistic and fun.
 */
export type TheoryRule =
  | { kind: 'multiples'; base: number }
  | { kind: 'fibonacci'; minVal: number }
  | { kind: 'squares'; minVal: number }
  | { kind: 'primes'; minVal: number };

export type CageConstraint =
  | { kind: 'single'; target: number }
  | { kind: 'exact'; target: number; operator: Operator }
  | { kind: 'theory'; rule: TheoryRule; operator: Operator };

export interface Cage {
  id: number;
  /** Flat row-major indices (`row * size + col`). */
  cells: number[];
  constraint: CageConstraint;
}

export interface Puzzle {
  size: GridSize;
  /** Whether `2×3` Sudoku sub-grid boxes apply (valid only when `size === 6`). */
  useBoxes: boolean;
  /** Verified unique solution, flat row-major array of length `size * size`. */
  solution: number[];
  /** Given single-cell clues copied straight from `solution` (also listed as single cages). */
  givenIndices: number[];
  cages: Cage[];
  /** Seed used to generate this puzzle (useful for verification & debugging). */
  seed: number;
  difficulty: Difficulty;
  allowedOperators: readonly Operator[];
  /** Optional featured theory rule for this puzzle (empty in pure Classic mode). */
  theoryRule?: TheoryRule;
}

export type CageStatus = 'empty' | 'partial' | 'valid' | 'invalid';

export interface HintResult {
  cellIndex: number;
  value: number;
  cageId: number;
  highlightCells: number[];
  reason: string;
  reasonKind?: 'conflict' | 'last_cage' | 'last_row' | 'last_col' | 'only_fits' | 'focus';
}

export interface ChapterInfo {
  id: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  theme: ChapterTheme;
  gridLabel: string;
  operatorsLabel: string;
  theoremSummary: string;
  theoryExample: string;
  theoryRule: TheoryRule;
}

export interface LevelConfig {
  id: number;
  chapterId: 1 | 2 | 3 | 4;
  name: string;
  size: GridSize;
  difficulty: Difficulty;
  seed: number;
  useBoxes?: boolean;
  allowedOperators: readonly Operator[];
  theoryRule?: TheoryRule;
  /** Max fraction of non-single cages to attempt promoting to theory cages (0..0.55). */
  theoryRatio: number;
  /** Star target time (seconds) for 3★ (with 0 mistakes & 0 hints). */
  targetTimeSec: number;
  theme: ChapterTheme;
}

export interface QuickPlayOptions {
  size: GridSize;
  difficulty: Difficulty;
  useBoxes: boolean;
  includeTheory: boolean;
  theoryChoice: 'auto' | TheoryRule['kind'];
  allowedOperators: readonly Operator[];
}

export interface V4Progress {
  levelsCompleted: number;
  levelStars: Record<number, number>;
  levelBestTimeSec: Record<number, number>;
  totalStars: number;
  dailyCompletedDates: string[];
  dailyStreak: number;
  lastDailyDate: string | null;
  quickPlayWins: number;
  feedbackMode: FeedbackMode;
  masterVolume: number;
  autoCleanNotes: boolean;
  showTimer: boolean;
  lang: Lang;
  tutorialDone: boolean;
}
