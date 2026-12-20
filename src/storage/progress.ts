import type { PlayerProgress } from '../core/types';

export const STORAGE_KEY = 'number_swap_progress_v1';

/** Create a clean initial progress snapshot. */
export function createDefaultProgress(): PlayerProgress {
  return {
    levelsCompleted: 0,
    totalStars: 0,
    highestScore: 0,
    endlessHighScore: 0,
    levelStars: {},
    masterVolume: 0.8,
  };
}

/** Safely load player progress from localStorage with fallback to defaults. */
export function loadProgress(storage: Storage | undefined = globalThis.localStorage): PlayerProgress {
  const fallback = createDefaultProgress();
  if (!storage) {
    return fallback;
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const rawVolume = typeof parsed.masterVolume === 'number' ? parsed.masterVolume : fallback.masterVolume;

    return {
      levelsCompleted:
        typeof parsed.levelsCompleted === 'number' && parsed.levelsCompleted >= 0
          ? Math.floor(parsed.levelsCompleted)
          : fallback.levelsCompleted,
      totalStars:
        typeof parsed.totalStars === 'number' && parsed.totalStars >= 0
          ? Math.floor(parsed.totalStars)
          : fallback.totalStars,
      highestScore:
        typeof parsed.highestScore === 'number' && parsed.highestScore >= 0
          ? parsed.highestScore
          : fallback.highestScore,
      endlessHighScore:
        typeof parsed.endlessHighScore === 'number' && parsed.endlessHighScore >= 0
          ? parsed.endlessHighScore
          : fallback.endlessHighScore,
      levelStars:
        parsed.levelStars && typeof parsed.levelStars === 'object' && !Array.isArray(parsed.levelStars)
          ? { ...parsed.levelStars }
          : {},
      masterVolume: Math.min(1, Math.max(0, rawVolume)),
    };
  } catch {
    return fallback;
  }
}

/** Persist player progress to localStorage. */
export function saveProgress(
  progress: PlayerProgress,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors silently.
  }
}

/** Reset persisted progress back to defaults and return the new snapshot. */
export function resetProgress(storage: Storage | undefined = globalThis.localStorage): PlayerProgress {
  const defaults = createDefaultProgress();
  saveProgress(defaults, storage);
  return defaults;
}

/** Return true if a 1-based level ID is unlocked for the given progress. */
export function isLevelUnlocked(progress: PlayerProgress, levelId: number): boolean {
  if (levelId <= 1) {
    return true;
  }
  return progress.levelsCompleted >= levelId - 1;
}
