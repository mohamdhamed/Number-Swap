import type { LevelConfig } from './types';

/**
 * V2 Strategic Journey — 8 tight tactical levels spanning Golden Cells,
 * No-Refill Chess Clear puzzles, Drop Keys, Countdown Bombs, and Obsidian Vaults.
 */
export const LEVELS: readonly LevelConfig[] = [
  {
    id: 1,
    name: 'Golden Cross',
    tag: 'GOLDEN',
    gridSize: 5,
    moves: 10,
    difficulty: 'easy',
    objective: { type: 'clear_golden', targetCount: 5 },
    starThresholds: [120, 200, 280],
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
    name: 'Corner Siege',
    tag: 'GOLDEN',
    gridSize: 6,
    moves: 12,
    difficulty: 'easy',
    objective: { type: 'clear_golden', targetCount: 8 },
    starThresholds: [160, 260, 360],
    theme: 'cyan',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    goldenCells: [
      { col: 0, row: 0 },
      { col: 5, row: 0 },
      { col: 0, row: 5 },
      { col: 5, row: 5 },
      { col: 1, row: 1 },
      { col: 4, row: 1 },
      { col: 1, row: 4 },
      { col: 4, row: 4 },
    ],
  },
  {
    id: 3,
    name: 'Chess Clear I',
    tag: 'PUZZLE',
    gridSize: 5,
    moves: 11,
    difficulty: 'medium',
    objective: { type: 'clear_board' },
    starThresholds: [100, 170, 240],
    theme: 'emerald',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    noRefill: true,
    seed: 1031,
  },
  {
    id: 4,
    name: 'Key Drop',
    tag: 'KEYS',
    gridSize: 6,
    moves: 12,
    difficulty: 'medium',
    objective: { type: 'drop_keys', targetCount: 2 },
    starThresholds: [150, 240, 340],
    theme: 'emerald',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    obstacles: [
      { type: 'key', col: 1, row: 0 },
      { type: 'key', col: 4, row: 0 },
    ],
  },
  {
    id: 5,
    name: 'Ticking Clock',
    tag: 'BOMB',
    gridSize: 6,
    moves: 13,
    difficulty: 'medium',
    objective: { type: 'clear_golden', targetCount: 6 },
    starThresholds: [180, 280, 400],
    theme: 'amber',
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
  {
    id: 6,
    name: 'Frozen Keys',
    tag: 'KEYS',
    gridSize: 6,
    moves: 14,
    difficulty: 'hard',
    objective: { type: 'drop_keys', targetCount: 2 },
    starThresholds: [180, 280, 400],
    theme: 'amber',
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
  {
    id: 7,
    name: 'Chess Clear II',
    tag: 'PUZZLE',
    gridSize: 6,
    moves: 16,
    difficulty: 'hard',
    objective: { type: 'clear_board' },
    starThresholds: [140, 230, 320],
    theme: 'violet',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    noRefill: true,
    seed: 2077,
    obstacles: [
      { type: 'ice', col: 2, row: 2 },
      { type: 'ice', col: 3, row: 3 },
    ],
  },
  {
    id: 8,
    name: 'Vault Master',
    tag: 'VAULT',
    gridSize: 6,
    moves: 15,
    difficulty: 'hard',
    objective: { type: 'clear_golden', targetCount: 8 },
    starThresholds: [220, 340, 480],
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
