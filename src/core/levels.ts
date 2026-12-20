import type { LevelConfig } from './types';

/**
 * Journey Levels 1–6 aligned with the Jewel-on-Slate chapters and obstacle ramp.
 */
export const LEVELS: readonly LevelConfig[] = [
  {
    id: 1,
    name: 'First Tens',
    gridSize: 6,
    moves: 16,
    difficulty: 'easy',
    objective: { type: 'score', targetScore: 120 },
    starThresholds: [120, 180, 260],
    theme: 'cyan',
    initialSwaps: 2,
    allowedSpecialPieces: [],
  },
  {
    id: 2,
    name: 'Chain Craft',
    gridSize: 6,
    moves: 18,
    difficulty: 'easy',
    objective: { type: 'score', targetScore: 220 },
    starThresholds: [220, 320, 440],
    theme: 'cyan',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
  },
  {
    id: 3,
    name: 'Emerald Hunt',
    gridSize: 7,
    moves: 20,
    difficulty: 'medium',
    objective: { type: 'clear_color', colorId: 'emerald', targetCount: 16 },
    starThresholds: [16, 22, 28],
    theme: 'emerald',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
  },
  {
    id: 4,
    name: 'Dual Spectrum',
    gridSize: 7,
    moves: 22,
    difficulty: 'medium',
    objective: {
      type: 'clear_multiple_colors',
      targets: [
        { colorId: 'rose', targetCount: 10 },
        { colorId: 'cyan', targetCount: 10 },
      ],
    },
    starThresholds: [20, 28, 36],
    theme: 'emerald',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
  },
  {
    id: 5,
    name: 'Frozen Vault',
    gridSize: 7,
    moves: 22,
    difficulty: 'hard',
    objective: { type: 'score', targetScore: 340 },
    starThresholds: [340, 460, 600],
    theme: 'amber',
    initialSwaps: 2,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    obstacles: [
      { type: 'ice', col: 2, row: 2 },
      { type: 'ice', col: 4, row: 2 },
      { type: 'ice', col: 2, row: 4 },
      { type: 'ice', col: 4, row: 4 },
    ],
  },
  {
    id: 6,
    name: 'Obsidian Core',
    gridSize: 7,
    moves: 24,
    difficulty: 'hard',
    objective: { type: 'score', targetScore: 420 },
    starThresholds: [420, 560, 720],
    theme: 'violet',
    initialSwaps: 3,
    allowedSpecialPieces: ['line_clear', 'bomb'],
    obstacles: [
      { type: 'stone', col: 3, row: 2 },
      { type: 'stone', col: 2, row: 4 },
      { type: 'stone', col: 4, row: 4 },
      { type: 'ice', col: 3, row: 3 },
      { type: 'ice', col: 3, row: 4 },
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
