import type { ChapterInfo, LevelConfig } from './types';

/**
 * Four Number Theory chapters, each pairing a distinct theorem with progressive operators.
 */
export const CHAPTERS: readonly ChapterInfo[] = [
  {
    id: 1,
    title: 'Prime Multiples',
    subtitle: 'Build multiples of 7 and 11',
    theme: 'cyan',
    theoremSummary: 'Start with pure addition (+), then unlock subtraction (−) and multiplication (×).',
    rulePreview: '7 · 14⚡ · 21💣  |  11 · 22⚡ · 33💣',
  },
  {
    id: 2,
    title: 'Fibonacci Spiral',
    subtitle: 'Hit 8, 13, 21, 34, 55…',
    theme: 'emerald',
    theoremSummary: 'Every Fibonacci number is the sum of the two before it. Great for chain combos!',
    rulePreview: '8 · 13 · 21⚡ · 34💣 · 55',
  },
  {
    id: 3,
    title: 'Perfect Squares',
    subtitle: 'Construct n² squares',
    theme: 'amber',
    theoremSummary: 'Exact integer division (÷) enters the board! Reach 9, 16, 25, 36, 49…',
    rulePreview: '9 · 16 · 25⚡ · 36💣 · 49',
  },
  {
    id: 4,
    title: 'Prime Forge',
    subtitle: 'Craft primes ≥ 11',
    theme: 'violet',
    theoremSummary: 'Multiplying creates composites — add or subtract to forge pure prime numbers!',
    rulePreview: '11 · 13 · 17⚡ · 19⚡ · 23⚡ · 29💣',
  },
];

/**
 * V3 Strategic Journey — 12 graduated levels across 4 Number Theory chapters.
 * Addition (`+`) is always default; non-addition operators never exceed 30% of the board.
 */
export const LEVELS: readonly LevelConfig[] = [
  // ── Chapter 1: Prime Multiples ──────────────────────────────────────────────
  {
    id: 1,
    chapterId: 1,
    name: 'Sevenfold Cross',
    tag: 'GOLDEN',
    gridSize: 5,
    moves: 10,
    difficulty: 'easy',
    rule: { kind: 'multiples', base: 7 },
    operatorConfig: { allowed: ['+'], nonAddRatio: 0 },
    objective: { type: 'clear_golden', targetCount: 5 },
    starThresholds: [90, 160, 230],
    theme: 'cyan',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    goldenCells: [
      { col: 2, row: 2 },
      { col: 1, row: 2 },
      { col: 3, row: 2 },
      { col: 2, row: 1 },
      { col: 2, row: 3 },
    ],
  },
  {
    id: 2,
    chapterId: 1,
    name: 'Minus Seven',
    tag: 'KEYS',
    gridSize: 6,
    moves: 12,
    difficulty: 'easy',
    rule: { kind: 'multiples', base: 7 },
    operatorConfig: { allowed: ['+', '-'], nonAddRatio: 0.2 },
    objective: { type: 'drop_keys', targetCount: 2 },
    starThresholds: [130, 220, 320],
    theme: 'cyan',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    obstacles: [
      { type: 'key', col: 1, row: 0 },
      { type: 'key', col: 4, row: 0 },
    ],
  },
  {
    id: 3,
    chapterId: 1,
    name: 'Eleven Surge',
    tag: 'BOMB',
    gridSize: 6,
    moves: 13,
    difficulty: 'medium',
    rule: { kind: 'multiples', base: 11 },
    operatorConfig: { allowed: ['+', '-', '*'], nonAddRatio: 0.25 },
    objective: { type: 'clear_golden', targetCount: 6 },
    starThresholds: [170, 270, 390],
    theme: 'cyan',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    goldenCells: [
      { col: 1, row: 1 },
      { col: 4, row: 1 },
      { col: 2, row: 3 },
      { col: 3, row: 3 },
      { col: 1, row: 4 },
      { col: 4, row: 4 },
    ],
    countdownSpawns: [
      { col: 2, row: 2, turns: 5 },
      { col: 3, row: 2, turns: 7 },
    ],
  },

  // ── Chapter 2: Fibonacci Spiral ─────────────────────────────────────────────
  {
    id: 4,
    chapterId: 2,
    name: 'Golden Ratio',
    tag: 'GOLDEN',
    gridSize: 5,
    moves: 10,
    difficulty: 'easy',
    rule: { kind: 'fibonacci', minVal: 8 },
    operatorConfig: { allowed: ['+'], nonAddRatio: 0 },
    objective: { type: 'clear_golden', targetCount: 5 },
    starThresholds: [100, 180, 260],
    theme: 'emerald',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    goldenCells: [
      { col: 0, row: 0 },
      { col: 4, row: 0 },
      { col: 2, row: 2 },
      { col: 0, row: 4 },
      { col: 4, row: 4 },
    ],
  },
  {
    id: 5,
    chapterId: 2,
    name: 'Spiral Chess',
    tag: 'PUZZLE',
    gridSize: 5,
    moves: 11,
    difficulty: 'medium',
    rule: { kind: 'fibonacci', minVal: 8 },
    operatorConfig: { allowed: ['+'], nonAddRatio: 0 },
    objective: { type: 'clear_board' },
    starThresholds: [90, 160, 230],
    theme: 'emerald',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    noRefill: true,
    seed: 2051,
  },
  {
    id: 6,
    chapterId: 2,
    name: 'Frozen Sequence',
    tag: 'KEYS',
    gridSize: 6,
    moves: 13,
    difficulty: 'medium',
    rule: { kind: 'fibonacci', minVal: 8 },
    operatorConfig: { allowed: ['+', '-', '*'], nonAddRatio: 0.25 },
    objective: { type: 'drop_keys', targetCount: 2 },
    starThresholds: [160, 260, 380],
    theme: 'emerald',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    obstacles: [
      { type: 'key', col: 2, row: 0 },
      { type: 'key', col: 3, row: 0 },
      { type: 'ice', col: 2, row: 2 },
      { type: 'ice', col: 3, row: 2 },
      { type: 'ice', col: 2, row: 4 },
      { type: 'ice', col: 3, row: 4 },
    ],
  },

  // ── Chapter 3: Perfect Squares ──────────────────────────────────────────────
  {
    id: 7,
    chapterId: 3,
    name: 'Square Roots',
    tag: 'GOLDEN',
    gridSize: 6,
    moves: 11,
    difficulty: 'medium',
    rule: { kind: 'squares', minVal: 9 },
    operatorConfig: { allowed: ['+', '*'], nonAddRatio: 0.22 },
    objective: { type: 'clear_golden', targetCount: 6 },
    starThresholds: [140, 240, 350],
    theme: 'amber',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    goldenCells: [
      { col: 1, row: 1 },
      { col: 4, row: 1 },
      { col: 2, row: 2 },
      { col: 3, row: 3 },
      { col: 1, row: 4 },
      { col: 4, row: 4 },
    ],
  },
  {
    id: 8,
    chapterId: 3,
    name: 'Exact Division',
    tag: 'BOMB',
    gridSize: 6,
    moves: 13,
    difficulty: 'hard',
    rule: { kind: 'squares', minVal: 9 },
    operatorConfig: { allowed: ['+', '-', '*', '/'], nonAddRatio: 0.26 },
    objective: { type: 'clear_golden', targetCount: 6 },
    starThresholds: [180, 290, 420],
    theme: 'amber',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    goldenCells: [
      { col: 0, row: 1 },
      { col: 5, row: 1 },
      { col: 2, row: 2 },
      { col: 3, row: 2 },
      { col: 2, row: 4 },
      { col: 3, row: 4 },
    ],
    countdownSpawns: [
      { col: 1, row: 3, turns: 5 },
      { col: 4, row: 3, turns: 7 },
    ],
  },
  {
    id: 9,
    chapterId: 3,
    name: 'Square Vault',
    tag: 'KEYS',
    gridSize: 6,
    moves: 14,
    difficulty: 'hard',
    rule: { kind: 'squares', minVal: 9 },
    operatorConfig: { allowed: ['+', '-', '*', '/'], nonAddRatio: 0.28 },
    objective: { type: 'drop_keys', targetCount: 2 },
    starThresholds: [190, 310, 440],
    theme: 'amber',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    obstacles: [
      { type: 'key', col: 1, row: 0 },
      { type: 'key', col: 4, row: 0 },
      { type: 'stone', col: 2, row: 3 },
      { type: 'stone', col: 3, row: 3 },
      { type: 'ice', col: 1, row: 2 },
      { type: 'ice', col: 4, row: 2 },
    ],
  },

  // ── Chapter 4: Prime Forge ──────────────────────────────────────────────────
  {
    id: 10,
    chapterId: 4,
    name: 'Breaking Composites',
    tag: 'GOLDEN',
    gridSize: 6,
    moves: 12,
    difficulty: 'medium',
    rule: { kind: 'primes', minVal: 11 },
    operatorConfig: { allowed: ['+', '-', '*'], nonAddRatio: 0.24 },
    objective: { type: 'clear_golden', targetCount: 6 },
    starThresholds: [160, 260, 380],
    theme: 'violet',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    goldenCells: [
      { col: 0, row: 0 },
      { col: 5, row: 0 },
      { col: 2, row: 2 },
      { col: 3, row: 3 },
      { col: 0, row: 5 },
      { col: 5, row: 5 },
    ],
  },
  {
    id: 11,
    chapterId: 4,
    name: 'Prime Chess',
    tag: 'PUZZLE',
    gridSize: 5,
    moves: 11,
    difficulty: 'hard',
    rule: { kind: 'primes', minVal: 11 },
    operatorConfig: { allowed: ['+'], nonAddRatio: 0 },
    objective: { type: 'clear_board' },
    starThresholds: [110, 190, 270],
    theme: 'violet',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    noRefill: true,
    seed: 4113,
  },
  {
    id: 12,
    chapterId: 4,
    name: 'Grand Theorem',
    tag: 'VAULT',
    gridSize: 6,
    moves: 15,
    difficulty: 'hard',
    rule: { kind: 'primes', minVal: 11 },
    operatorConfig: { allowed: ['+', '-', '*', '/'], nonAddRatio: 0.3 },
    objective: { type: 'clear_golden', targetCount: 8 },
    starThresholds: [230, 360, 500],
    theme: 'violet',
    initialSwaps: 3,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    goldenCells: [
      { col: 0, row: 0 },
      { col: 5, row: 0 },
      { col: 0, row: 5 },
      { col: 5, row: 5 },
      { col: 2, row: 2 },
      { col: 3, row: 2 },
      { col: 2, row: 3 },
      { col: 3, row: 3 },
    ],
    obstacles: [
      { type: 'stone', col: 1, row: 2 },
      { type: 'stone', col: 4, row: 3 },
      { type: 'ice', col: 2, row: 2 },
      { type: 'ice', col: 3, row: 3 },
    ],
    countdownSpawns: [
      { col: 3, row: 1, turns: 6 },
      { col: 2, row: 4, turns: 8 },
    ],
  },
];

/** Look up a chapter by its 1-based ID. */
export function getChapterById(chapterId: ChapterInfo['id']): ChapterInfo | undefined {
  return CHAPTERS.find((chapter) => chapter.id === chapterId);
}

/** Return all levels belonging to a chapter in order. */
export function getLevelsByChapter(chapterId: ChapterInfo['id']): LevelConfig[] {
  return LEVELS.filter((level) => level.chapterId === chapterId);
}

/** Look up a level config by its 1-based ID. */
export function getLevelById(levelId: number): LevelConfig | undefined {
  return LEVELS.find((level) => level.id === levelId);
}

/** Look up a level config by its 0-based array index. */
export function getLevelByIndex(index: number): LevelConfig | undefined {
  return LEVELS[index];
}

/** Return the total number of configured levels. */
export function getTotalLevels(): number {
  return LEVELS.length;
}
