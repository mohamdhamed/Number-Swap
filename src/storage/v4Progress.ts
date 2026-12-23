import type { FeedbackMode, V4Progress } from '../core/calcudoku/types';

export const V4_STORAGE_KEY = 'number_swap_v4_progress';

export function createDefaultV4Progress(): V4Progress {
  return {
    levelsCompleted: 0,
    levelStars: {},
    levelBestTimeSec: {},
    totalStars: 0,
    dailyCompletedDates: [],
    dailyStreak: 0,
    lastDailyDate: null,
    quickPlayWins: 0,
    feedbackMode: 'zen',
    masterVolume: 0.8,
    autoCleanNotes: true,
    showTimer: true,
    lang: 'ar',
    tutorialDone: false,
  };
}

export function loadV4Progress(storage: Storage | undefined = globalThis.localStorage): V4Progress {
  const fallback = createDefaultV4Progress();
  if (!storage) return fallback;

  try {
    const raw = storage.getItem(V4_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<V4Progress>;
    const vol = typeof parsed.masterVolume === 'number' ? parsed.masterVolume : fallback.masterVolume;
    const mode: FeedbackMode = parsed.feedbackMode === 'challenge' ? 'challenge' : 'zen';
    const lang = parsed.lang === 'en' ? 'en' : 'ar';

    return {
      levelsCompleted:
        typeof parsed.levelsCompleted === 'number' && parsed.levelsCompleted >= 0
          ? Math.floor(parsed.levelsCompleted)
          : 0,
      levelStars:
        parsed.levelStars && typeof parsed.levelStars === 'object' && !Array.isArray(parsed.levelStars)
          ? { ...parsed.levelStars }
          : {},
      levelBestTimeSec:
        parsed.levelBestTimeSec &&
        typeof parsed.levelBestTimeSec === 'object' &&
        !Array.isArray(parsed.levelBestTimeSec)
          ? { ...parsed.levelBestTimeSec }
          : {},
      totalStars:
        typeof parsed.totalStars === 'number' && parsed.totalStars >= 0
          ? Math.floor(parsed.totalStars)
          : 0,
      dailyCompletedDates: Array.isArray(parsed.dailyCompletedDates)
        ? parsed.dailyCompletedDates.filter((d): d is string => typeof d === 'string').slice(-60)
        : [],
      dailyStreak:
        typeof parsed.dailyStreak === 'number' && parsed.dailyStreak >= 0
          ? Math.floor(parsed.dailyStreak)
          : 0,
      lastDailyDate: typeof parsed.lastDailyDate === 'string' ? parsed.lastDailyDate : null,
      quickPlayWins:
        typeof parsed.quickPlayWins === 'number' && parsed.quickPlayWins >= 0
          ? Math.floor(parsed.quickPlayWins)
          : 0,
      feedbackMode: mode,
      masterVolume: Math.min(1, Math.max(0, vol)),
      autoCleanNotes: typeof parsed.autoCleanNotes === 'boolean' ? parsed.autoCleanNotes : true,
      showTimer: typeof parsed.showTimer === 'boolean' ? parsed.showTimer : true,
      lang,
      tutorialDone: typeof parsed.tutorialDone === 'boolean' ? parsed.tutorialDone : false,
    };
  } catch {
    return fallback;
  }
}

export function saveV4Progress(
  progress: V4Progress,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  if (!storage) return;
  try {
    storage.setItem(V4_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function resetV4Progress(storage: Storage | undefined = globalThis.localStorage): V4Progress {
  const fresh = createDefaultV4Progress();
  saveV4Progress(fresh, storage);
  return fresh;
}

export function isV4LevelUnlocked(progress: V4Progress, levelId: number): boolean {
  if (levelId <= 1) return true;
  return progress.levelsCompleted >= levelId - 1;
}

export function recordLevelWin(
  progress: V4Progress,
  levelId: number,
  stars: 1 | 2 | 3,
  elapsedSec: number,
): V4Progress {
  const prevStars = progress.levelStars[levelId] ?? 0;
  const nextStars = { ...progress.levelStars };
  let totalStars = progress.totalStars;
  if (stars > prevStars) {
    nextStars[levelId] = stars;
    totalStars += stars - prevStars;
  }

  const prevBest = progress.levelBestTimeSec[levelId];
  const nextBest = { ...progress.levelBestTimeSec };
  if (prevBest === undefined || elapsedSec < prevBest) {
    nextBest[levelId] = Math.max(1, Math.round(elapsedSec));
  }

  return {
    ...progress,
    levelsCompleted: Math.max(progress.levelsCompleted, levelId),
    levelStars: nextStars,
    levelBestTimeSec: nextBest,
    totalStars,
  };
}

function getPreviousDateKey(dateKey: string): string | null {
  const d = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() - 1);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function recordDailyWin(progress: V4Progress, dateKey: string): V4Progress {
  if (progress.dailyCompletedDates.includes(dateKey)) {
    return progress;
  }
  const prevKey = getPreviousDateKey(dateKey);
  const nextStreak =
    progress.lastDailyDate !== null && progress.lastDailyDate === prevKey
      ? progress.dailyStreak + 1
      : 1;

  return {
    ...progress,
    dailyCompletedDates: [...progress.dailyCompletedDates.slice(-59), dateKey],
    dailyStreak: nextStreak,
    lastDailyDate: dateKey,
  };
}
