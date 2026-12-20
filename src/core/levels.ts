import type { LevelConfig } from './types';

/**
 * Ported and rebalanced Levels 1–5 from the legacy GameMaker prototype.
 *
 * Key fixes over legacy `obj_init/Create_0.gml`:
 * - Reduced grid size from 10×10 to 7×7 (8×8 on Level 5) for better mobile touch targets and challenge.
 * - Raised score targets from trivial 10/15/25 (won in 1 move) to realistic targets (120/200/320).
 * - Fixed Level 4 schema to use `clear_multiple_colors` without crashing.
 * - Kept all Level 5 obstacle coordinates strictly within bounds (0..7).
 */
export const LEVELS: readonly LevelConfig[] = [
  {
    id: 1,
    name: 'Warm Up',
    gridSize: 7,
    moves: 18,
    difficulty: 'easy',
    objective: { type: 'score', targetScore: 120 },
    starThresholds: [120, 180, 240],
    theme: 'garden',
    allowedSpecialPieces: [],
  },
  {
    id: 2,
    name: 'Sum Builder',
    gridSize: 7,
    moves: 20,
    difficulty: 'easy',
    objective: { type: 'score', targetScore: 200 },
    starThresholds: [200, 280, 360],
    theme: 'garden',
    allowedSpecialPieces: ['bomb'],
  },
  {
    id: 3,
    name: 'Emerald Hunt',
    gridSize: 7,
    moves: 22,
    difficulty: 'medium',
    objective: { type: 'clear_color', colorId: 'emerald', targetCount: 18 },
    starThresholds: [18, 24, 30],
    theme: 'forest',
    allowedSpecialPieces: ['bomb', 'rainbow'],
  },
  {
    id: 4,
    name: 'Dual Spectrum',
    gridSize: 7,
    moves: 25,
    difficulty: 'medium',
    objective: {
      type: 'clear_multiple_colors',
      targets: [
        { colorId: 'rose', targetCount: 12 },
        { colorId: 'cyan', targetCount: 12 },
      ],
    },
    starThresholds: [24, 32, 40],
    theme: 'forest',
    allowedSpecialPieces: ['bomb', 'rainbow', 'line_clear'],
  },
  {
    id: 5,
    name: 'Desert Vault',
    gridSize: 8,
    moves: 22,
    difficulty: 'hard',
    objective: { type: 'score', targetScore: 320 },
    starThresholds: [320, 420, 520],
    theme: 'desert',
    allowedSpecialPieces: ['bomb', 'rainbow', 'line_clear'],
    obstacles: [
      { type: 'stone', col: 2, row: 2 },
      { type: 'ice', col: 4, row: 4 },
      { type: 'stone', col: 6, row: 6 },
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
