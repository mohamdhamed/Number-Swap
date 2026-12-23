import { generateUniquePuzzle } from './generator';
import type {
  ChapterInfo,
  Difficulty,
  GridSize,
  LevelConfig,
  Operator,
  Puzzle,
  QuickPlayOptions,
  TheoryRule,
} from './types';

export const CHAPTERS: readonly ChapterInfo[] = [
  {
    id: 1,
    title: 'Foundations',
    subtitle: '4×4 Latin Squares · Multiples of 3',
    theme: 'cyan',
    gridLabel: '4×4',
    operatorsLabel: '+  −',
    theoremSummary:
      'Every row and column holds 1–4 exactly once. Start with arithmetic cages (+, then −), and spot ×3 Theory Cages whose sum must be a multiple of 3.',
    theoryExample: '×3+ cage → 3 or 6  (e.g. 1+2, 2+4)',
    theoryRule: { kind: 'multiples', base: 3 },
  },
  {
    id: 2,
    title: 'Fibonacci Cages',
    subtitle: '5×5 Grids · Factors & Division',
    theme: 'emerald',
    gridLabel: '5×5',
    operatorsLabel: '+  −  ×  ÷',
    theoremSummary:
      'Multiplication (×) and exact division (÷, larger ÷ smaller) enter the board. FIB cages must evaluate to a Fibonacci number (5, 8, 13, 21…).',
    theoryExample: 'FIB+ → 5, 8, 13   ·   FIB× → 5, 8, 13, 21',
    theoryRule: { kind: 'fibonacci', minVal: 5 },
  },
  {
    id: 3,
    title: 'Perfect Squares',
    subtitle: '5×5 → 6×6 · Square Logic',
    theme: 'amber',
    gridLabel: '5×5 – 6×6',
    operatorsLabel: '+  −  ×  ÷',
    theoremSummary:
      'Use row/column elimination together with square constraints. n² cages must evaluate to an exact integer square (4, 9, 16, 25, 36…).',
    theoryExample: 'n²+ → 4, 9, 16   ·   n²× → 4, 9, 16, 25, 36',
    theoryRule: { kind: 'squares', minVal: 4 },
  },
  {
    id: 4,
    title: 'Prime Vault',
    subtitle: '6×6 · 2×3 Boxes & Primes',
    theme: 'violet',
    gridLabel: '6×6 BOX',
    operatorsLabel: '+  −  ×  ÷',
    theoremSummary:
      'Master level! Every 2×3 outlined box also holds 1–6 once, and PRIME cages must evaluate to a prime number ≥ 5 (5, 7, 11, 13, 17, 19…).',
    theoryExample: 'PRIME+ → 5, 7, 11, 13   ·   PRIME− → 5',
    theoryRule: { kind: 'primes', minVal: 5 },
  },
];

export const LEVELS: readonly LevelConfig[] = [
  // ── Chapter 1: Foundations (4×4) ───────────────────────────────────────────
  {
    id: 1,
    chapterId: 1,
    name: 'First Steps',
    size: 4,
    difficulty: 'easy',
    seed: 1011,
    allowedOperators: ['+'],
    theoryRatio: 0,
    targetTimeSec: 90,
    theme: 'cyan',
  },
  {
    id: 2,
    chapterId: 1,
    name: 'Take Away',
    size: 4,
    difficulty: 'easy',
    seed: 1029,
    allowedOperators: ['+', '-'],
    theoryRatio: 0,
    targetTimeSec: 110,
    theme: 'cyan',
  },
  {
    id: 3,
    chapterId: 1,
    name: 'Rule of Three',
    size: 4,
    difficulty: 'medium',
    seed: 1047,
    allowedOperators: ['+', '-'],
    theoryRule: { kind: 'multiples', base: 3 },
    theoryRatio: 0.35,
    targetTimeSec: 130,
    theme: 'cyan',
  },
  {
    id: 4,
    chapterId: 1,
    name: 'Triple Gate',
    size: 4,
    difficulty: 'hard',
    seed: 1083,
    allowedOperators: ['+', '-', '*'],
    theoryRule: { kind: 'multiples', base: 3 },
    theoryRatio: 0.4,
    targetTimeSec: 150,
    theme: 'cyan',
  },

  // ── Chapter 2: Fibonacci Cages (5×5) ───────────────────────────────────────
  {
    id: 5,
    chapterId: 2,
    name: 'Five by Five',
    size: 5,
    difficulty: 'easy',
    seed: 2017,
    allowedOperators: ['+', '-', '*'],
    theoryRatio: 0,
    targetTimeSec: 180,
    theme: 'emerald',
  },
  {
    id: 6,
    chapterId: 2,
    name: 'Clean Quotient',
    size: 5,
    difficulty: 'easy',
    seed: 2053,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRatio: 0,
    targetTimeSec: 210,
    theme: 'emerald',
  },
  {
    id: 7,
    chapterId: 2,
    name: 'Golden Spiral',
    size: 5,
    difficulty: 'medium',
    seed: 2089,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRule: { kind: 'fibonacci', minVal: 5 },
    theoryRatio: 0.3,
    targetTimeSec: 240,
    theme: 'emerald',
  },
  {
    id: 8,
    chapterId: 2,
    name: 'Spiral Lock',
    size: 5,
    difficulty: 'hard',
    seed: 2131,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRule: { kind: 'fibonacci', minVal: 5 },
    theoryRatio: 0.38,
    targetTimeSec: 280,
    theme: 'emerald',
  },

  // ── Chapter 3: Perfect Squares (5×5 → 6×6) ─────────────────────────────────
  {
    id: 9,
    chapterId: 3,
    name: 'Square Roots',
    size: 5,
    difficulty: 'medium',
    seed: 3023,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRule: { kind: 'squares', minVal: 4 },
    theoryRatio: 0.32,
    targetTimeSec: 250,
    theme: 'amber',
  },
  {
    id: 10,
    chapterId: 3,
    name: 'Sixfold Shift',
    size: 6,
    difficulty: 'easy',
    seed: 3061,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRatio: 0,
    targetTimeSec: 300,
    theme: 'amber',
  },
  {
    id: 11,
    chapterId: 3,
    name: 'Quadratic Grid',
    size: 6,
    difficulty: 'medium',
    seed: 3109,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRule: { kind: 'squares', minVal: 4 },
    theoryRatio: 0.25,
    targetTimeSec: 360,
    theme: 'amber',
  },
  {
    id: 12,
    chapterId: 3,
    name: 'Cube & Corner',
    size: 6,
    difficulty: 'hard',
    seed: 3167,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRule: { kind: 'squares', minVal: 4 },
    theoryRatio: 0.35,
    targetTimeSec: 420,
    theme: 'amber',
  },

  // ── Chapter 4: Prime Vault (6×6 + 2×3 Boxes) ───────────────────────────────
  {
    id: 13,
    chapterId: 4,
    name: 'Boxed Deduction',
    size: 6,
    difficulty: 'easy',
    seed: 4019,
    useBoxes: true,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRatio: 0,
    targetTimeSec: 300,
    theme: 'violet',
  },
  {
    id: 14,
    chapterId: 4,
    name: 'Prime Filter',
    size: 6,
    difficulty: 'medium',
    seed: 4073,
    useBoxes: true,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRule: { kind: 'primes', minVal: 5 },
    theoryRatio: 0.28,
    targetTimeSec: 360,
    theme: 'violet',
  },
  {
    id: 15,
    chapterId: 4,
    name: 'Factor Siege',
    size: 6,
    difficulty: 'hard',
    seed: 4129,
    useBoxes: true,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRule: { kind: 'primes', minVal: 5 },
    theoryRatio: 0.35,
    targetTimeSec: 420,
    theme: 'violet',
  },
  {
    id: 16,
    chapterId: 4,
    name: 'Grand Vault',
    size: 6,
    difficulty: 'hard',
    seed: 4211,
    useBoxes: true,
    allowedOperators: ['+', '-', '*', '/'],
    theoryRule: { kind: 'primes', minVal: 5 },
    theoryRatio: 0.42,
    targetTimeSec: 480,
    theme: 'violet',
  },
];

export function getChapterById(id: ChapterInfo['id']): ChapterInfo | undefined {
  return CHAPTERS.find((c) => c.id === id);
}

export function getLevelById(id: number): LevelConfig | undefined {
  return LEVELS.find((l) => l.id === id);
}

export function getLevelsByChapter(chapterId: ChapterInfo['id']): LevelConfig[] {
  return LEVELS.filter((l) => l.chapterId === chapterId);
}

/** Build the verified unique-solution Puzzle for a Journey level. */
export function buildLevelPuzzle(level: LevelConfig): Puzzle {
  return generateUniquePuzzle({
    size: level.size,
    difficulty: level.difficulty,
    seed: level.seed,
    useBoxes: level.useBoxes ?? false,
    allowedOperators: level.allowedOperators,
    ...(level.theoryRule ? { theoryRule: level.theoryRule } : {}),
    theoryRatio: level.theoryRatio,
  });
}

/** Today's UTC date key (`YYYY-MM-DD`). */
export function getTodayDateKey(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}

export interface DailyMeta {
  dateKey: string;
  size: GridSize;
  difficulty: Difficulty;
  useBoxes: boolean;
  theoryRule: TheoryRule;
  allowedOperators: readonly Operator[];
  targetTimeSec: number;
  seed: number;
  label: string;
}

/** Deterministic Daily Puzzle schedule cycling size, theorem, and difficulty by day of week. */
export function getDailyPuzzleMeta(dateKey: string = getTodayDateKey()): DailyMeta {
  const dateObj = new Date(`${dateKey}T12:00:00Z`);
  const day = Number.isNaN(dateObj.getTime()) ? 1 : dateObj.getUTCDay(); // 0=Sun..6=Sat
  const seed = hashDateKey(`calcudoku-daily-${dateKey}`);

  switch (day) {
    case 1: // Mon — warm-up 4×4
      return {
        dateKey,
        size: 4,
        difficulty: 'medium',
        useBoxes: false,
        theoryRule: { kind: 'multiples', base: 3 },
        allowedOperators: ['+', '-', '*'],
        targetTimeSec: 120,
        seed,
        label: '4×4 · Multiples of 3',
      };
    case 2: // Tue — 5×5 Fibonacci
      return {
        dateKey,
        size: 5,
        difficulty: 'easy',
        useBoxes: false,
        theoryRule: { kind: 'fibonacci', minVal: 5 },
        allowedOperators: ['+', '-', '*', '/'],
        targetTimeSec: 210,
        seed,
        label: '5×5 · Fibonacci',
      };
    case 3: // Wed — 5×5 Squares
      return {
        dateKey,
        size: 5,
        difficulty: 'medium',
        useBoxes: false,
        theoryRule: { kind: 'squares', minVal: 4 },
        allowedOperators: ['+', '-', '*', '/'],
        targetTimeSec: 240,
        seed,
        label: '5×5 · Squares',
      };
    case 4: // Thu — 5×5 Primes
      return {
        dateKey,
        size: 5,
        difficulty: 'hard',
        useBoxes: false,
        theoryRule: { kind: 'primes', minVal: 5 },
        allowedOperators: ['+', '-', '*', '/'],
        targetTimeSec: 270,
        seed,
        label: '5×5 · Primes',
      };
    case 5: // Fri — 6×6 Fibonacci
      return {
        dateKey,
        size: 6,
        difficulty: 'medium',
        useBoxes: false,
        theoryRule: { kind: 'fibonacci', minVal: 5 },
        allowedOperators: ['+', '-', '*', '/'],
        targetTimeSec: 360,
        seed,
        label: '6×6 · Fibonacci',
      };
    case 6: // Sat — 6×6 Boxes Squares
      return {
        dateKey,
        size: 6,
        difficulty: 'medium',
        useBoxes: true,
        theoryRule: { kind: 'squares', minVal: 4 },
        allowedOperators: ['+', '-', '*', '/'],
        targetTimeSec: 390,
        seed,
        label: '6×6 Box · Squares',
      };
    default: // Sun — Master 6×6 Boxes Primes
      return {
        dateKey,
        size: 6,
        difficulty: 'hard',
        useBoxes: true,
        theoryRule: { kind: 'primes', minVal: 5 },
        allowedOperators: ['+', '-', '*', '/'],
        targetTimeSec: 450,
        seed,
        label: '6×6 Box · Prime Master',
      };
  }
}

export function buildDailyPuzzle(dateKey: string = getTodayDateKey()): {
  meta: DailyMeta;
  puzzle: Puzzle;
} {
  const meta = getDailyPuzzleMeta(dateKey);
  const puzzle = generateUniquePuzzle({
    size: meta.size,
    difficulty: meta.difficulty,
    seed: meta.seed,
    useBoxes: meta.useBoxes,
    allowedOperators: meta.allowedOperators,
    theoryRule: meta.theoryRule,
    theoryRatio: 0.3,
  });
  return { meta, puzzle };
}

/** Pick default TheoryRule calibrated to grid size `size`. */
export function resolveTheoryRuleForSize(
  choice: QuickPlayOptions['theoryChoice'],
  size: GridSize,
  seed: number,
): TheoryRule {
  const effective: TheoryRule['kind'] =
    choice === 'auto'
      ? (['multiples', 'fibonacci', 'squares', 'primes'] as const)[Math.abs(seed) % 4]!
      : choice;

  switch (effective) {
    case 'multiples':
      return { kind: 'multiples', base: size === 4 ? 3 : 5 };
    case 'fibonacci':
      return { kind: 'fibonacci', minVal: 5 };
    case 'squares':
      return { kind: 'squares', minVal: 4 };
    case 'primes':
      return { kind: 'primes', minVal: size === 4 ? 3 : 5 };
  }
}

export function buildQuickPuzzle(opts: QuickPlayOptions, seed: number): Puzzle {
  const theoryRule = opts.includeTheory
    ? resolveTheoryRuleForSize(opts.theoryChoice, opts.size, seed)
    : undefined;
  return generateUniquePuzzle({
    size: opts.size,
    difficulty: opts.difficulty,
    seed,
    useBoxes: opts.size === 6 && opts.useBoxes,
    allowedOperators: opts.allowedOperators,
    ...(theoryRule ? { theoryRule, theoryRatio: 0.3 } : { theoryRatio: 0 }),
  });
}

/**
 * Compute 1–3 stars for a solved puzzle based on time, mistakes, and hints.
 * Completing the puzzle always guarantees at least 1★.
 */
export function calculatePuzzleStars(
  elapsedSec: number,
  targetTimeSec: number,
  mistakes: number,
  hintsUsed: number,
): 1 | 2 | 3 {
  if (mistakes === 0 && hintsUsed === 0 && elapsedSec <= targetTimeSec) {
    return 3;
  }
  if (mistakes <= 1 && hintsUsed <= 1 && elapsedSec <= targetTimeSec * 1.75) {
    return 2;
  }
  return 1;
}

export function formatTimeSec(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
