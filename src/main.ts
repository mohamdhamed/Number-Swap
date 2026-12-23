import './style.css';
import { sfx } from './audio';
import {
  CHAPTERS,
  LEVELS,
  buildDailyPuzzle,
  buildLevelPuzzle,
  buildQuickPuzzle,
  calculatePuzzleStars,
  formatTimeSec,
  getChapterById,
  getDailyPuzzleMeta,
  getLevelById,
  getLevelsByChapter,
  getTodayDateKey,
} from './core/calcudoku/levels';
import {
  findSmartHint,
  getBoardConflicts,
  getBoxIndex,
  getCageStatus,
  getPeerIndices,
  isPuzzleSolved,
} from './core/calcudoku/solver';
import {
  describeCageLiveState,
  formatCageLabel,
  getOperatorSymbol,
  getTheoryMetadata,
} from './core/calcudoku/theorems';
import type {
  Cage,
  ChapterTheme,
  Difficulty,
  GameMode,
  GridSize,
  HintResult,
  LevelConfig,
  Operator,
  Puzzle,
  QuickPlayOptions,
  TheoryRule,
  V4Progress,
} from './core/calcudoku/types';
import { fireConfetti } from './render/confetti';
import {
  isV4LevelUnlocked,
  loadV4Progress,
  recordDailyWin,
  recordLevelWin,
  resetV4Progress,
  saveV4Progress,
} from './storage/v4Progress';

type Screen = 'home' | 'levels' | 'quick' | 'play' | 'settings';

interface UndoSnapshot {
  values: number[];
  notes: number[]; // bitmask per cell (bit d-1 for digit d)
}

interface ActiveSession {
  mode: GameMode;
  title: string;
  eyebrow: string;
  theme: ChapterTheme;
  level: LevelConfig | null;
  dailyDateKey: string | null;
  targetTimeSec: number;
  puzzle: Puzzle;
  cellToCage: Map<number, Cage>;
  givenSet: Set<number>;
  values: number[];
  notes: number[]; // bitmask per cell
  undoStack: UndoSnapshot[];
  selectedIdx: number | null;
  notesMode: boolean;
  mistakes: number;
  maxMistakes: number;
  hintsUsed: number;
  activeHint: HintResult | null;
  hintStage: 0 | 1 | 2;
  elapsedSec: number;
  status: 'playing' | 'won' | 'lost';
  paused: boolean;
  showGuideModal: boolean;
  earnedStars: 1 | 2 | 3;
  completedCages: Set<number>;
  completedRows: Set<number>;
  completedCols: Set<number>;
  shakeIdx: number | null;
  message: string | null;
  messageTone: 'neutral' | 'valid' | 'invalid' | 'hint';
}

const MAX_CHALLENGE_MISTAKES = 3;

const OPERATOR_PRESETS: readonly { id: string; label: string; ops: readonly Operator[] }[] = [
  { id: 'add', label: '+', ops: ['+'] },
  { id: 'addsub', label: '+ −', ops: ['+', '-'] },
  { id: 'addsubmul', label: '+ − ×', ops: ['+', '-', '*'] },
  { id: 'all', label: '+ − × ÷', ops: ['+', '-', '*', '/'] },
];

const appRoot = document.querySelector<HTMLDivElement>('#app');
let progress: V4Progress = loadV4Progress();
sfx.setVolume(progress.masterVolume);

let currentScreen: Screen = 'home';
let session: ActiveSession | null = null;
let timerHandle: number | null = null;
let toastTimer: number | null = null;
let toastEl: HTMLDivElement | null = null;
let resetArmed = false;

let quickOpts: QuickPlayOptions = {
  size: 5,
  difficulty: 'medium',
  useBoxes: true,
  includeTheory: true,
  theoryChoice: 'auto',
  allowedOperators: ['+', '-', '*', '/'],
};

function setTheme(theme: ChapterTheme): void {
  document.body.dataset.theme = theme;
}

function showToast(text: string): void {
  if (!appRoot) return;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
  }
  toastEl.textContent = text;
  if (!toastEl.isConnected) appRoot.append(toastEl);
  toastTimer = window.setTimeout(() => {
    toastEl?.remove();
    toastTimer = null;
  }, 1800);
}

function stopTimer(): void {
  if (timerHandle !== null) {
    window.clearInterval(timerHandle);
    timerHandle = null;
  }
}

function startTimer(): void {
  stopTimer();
  timerHandle = window.setInterval(() => {
    if (!session || session.status !== 'playing' || session.paused || session.showGuideModal) {
      return;
    }
    session.elapsedSec += 1;
    const pill = document.querySelector<HTMLElement>('.timer-pill');
    if (pill && progress.showTimer) {
      pill.textContent = formatTimeSec(session.elapsedSec);
    }
  }, 1000);
}

function navigate(screen: Screen): void {
  if (currentScreen === 'play' && screen !== 'play') {
    stopTimer();
  }
  currentScreen = screen;
  resetArmed = false;

  if (screen === 'home') {
    setTheme('cyan');
    renderHome();
  } else if (screen === 'levels') {
    setTheme('cyan');
    renderLevels();
  } else if (screen === 'quick') {
    setTheme('emerald');
    renderQuickPlay();
  } else if (screen === 'settings') {
    setTheme('violet');
    renderSettings();
  }
}

function initSession(params: {
  mode: GameMode;
  title: string;
  eyebrow: string;
  theme: ChapterTheme;
  level: LevelConfig | null;
  dailyDateKey: string | null;
  targetTimeSec: number;
  puzzle: Puzzle;
  showGuide: boolean;
}): void {
  const { puzzle } = params;
  const total = puzzle.size * puzzle.size;
  const values = new Array<number>(total).fill(0);
  const notes = new Array<number>(total).fill(0);
  const givenSet = new Set<number>(puzzle.givenIndices);
  for (const idx of givenSet) {
    values[idx] = puzzle.solution[idx] ?? 0;
  }

  const cellToCage = new Map<number, Cage>();
  for (const cage of puzzle.cages) {
    for (const idx of cage.cells) {
      cellToCage.set(idx, cage);
    }
  }

  // Pick first non-given cell so player can immediately tap a number.
  let firstEmpty: number | null = null;
  for (let i = 0; i < total; i++) {
    if (!givenSet.has(i)) {
      firstEmpty = i;
      break;
    }
  }

  session = {
    mode: params.mode,
    title: params.title,
    eyebrow: params.eyebrow,
    theme: params.theme,
    level: params.level,
    dailyDateKey: params.dailyDateKey,
    targetTimeSec: params.targetTimeSec,
    puzzle,
    cellToCage,
    givenSet,
    values,
    notes,
    undoStack: [],
    selectedIdx: firstEmpty,
    notesMode: false,
    mistakes: 0,
    maxMistakes: MAX_CHALLENGE_MISTAKES,
    hintsUsed: 0,
    activeHint: null,
    hintStage: 0,
    elapsedSec: 0,
    status: 'playing',
    paused: false,
    showGuideModal: params.showGuide,
    earnedStars: 3,
    completedCages: new Set<number>(
      puzzle.cages.filter((c) => c.constraint.kind === 'single').map((c) => c.id),
    ),
    completedRows: new Set<number>(),
    completedCols: new Set<number>(),
    shakeIdx: null,
    message: null,
    messageTone: 'neutral',
  };

  setTheme(params.theme);
  currentScreen = 'play';
  renderPlayScreen();
  startTimer();
}

function startJourneyLevel(levelId: number, showGuide = true): void {
  const level = getLevelById(levelId);
  if (!level) return;
  const chapter = getChapterById(level.chapterId);
  const puzzle = buildLevelPuzzle(level);
  initSession({
    mode: 'journey',
    title: level.name,
    eyebrow: chapter ? `Ch ${chapter.id} · Level ${level.id}` : `Level ${level.id}`,
    theme: level.theme,
    level,
    dailyDateKey: null,
    targetTimeSec: level.targetTimeSec,
    puzzle,
    showGuide,
  });
}

function startDailyPuzzle(showGuide = false): void {
  const dateKey = getTodayDateKey();
  const { meta, puzzle } = buildDailyPuzzle(dateKey);
  initSession({
    mode: 'daily',
    title: meta.label,
    eyebrow: `Daily · ${dateKey}`,
    theme: 'violet',
    level: null,
    dailyDateKey: dateKey,
    targetTimeSec: meta.targetTimeSec,
    puzzle,
    showGuide,
  });
}

function startQuickPuzzle(opts: QuickPlayOptions, seed = Math.floor(Math.random() * 1_000_000) + 1): void {
  const puzzle = buildQuickPuzzle(opts, seed);
  const targetMap: Record<GridSize, number> = { 4: 120, 5: 240, 6: 360 };
  const themeMap: Record<GridSize, ChapterTheme> = { 4: 'cyan', 5: 'emerald', 6: 'amber' };
  initSession({
    mode: 'quick',
    title: `${opts.size}×${opts.size} ${opts.difficulty[0]!.toUpperCase()}${opts.difficulty.slice(1)}`,
    eyebrow: opts.useBoxes && opts.size === 6 ? 'Quick · 2×3 Boxes' : 'Quick Play',
    theme: puzzle.theoryRule ? 'violet' : themeMap[opts.size],
    level: null,
    dailyDateKey: null,
    targetTimeSec: targetMap[opts.size],
    puzzle,
    showGuide: false,
  });
}

function restartSession(): void {
  if (!session) return;
  sfx.playPing();
  if (session.mode === 'journey' && session.level) {
    startJourneyLevel(session.level.id, false);
  } else if (session.mode === 'daily') {
    startDailyPuzzle(false);
  } else {
    initSession({
      mode: 'quick',
      title: session.title,
      eyebrow: session.eyebrow,
      theme: session.theme,
      level: null,
      dailyDateKey: null,
      targetTimeSec: session.targetTimeSec,
      puzzle: session.puzzle,
      showGuide: false,
    });
  }
}

function pushUndo(s: ActiveSession): void {
  s.undoStack.push({
    values: [...s.values],
    notes: [...s.notes],
  });
  if (s.undoStack.length > 100) {
    s.undoStack.shift();
  }
}

function formatOps(ops: readonly Operator[]): string {
  return ops.map((op) => getOperatorSymbol(op)).join(' ');
}

function getCageTopLeftCell(cage: Cage): number {
  let best = cage.cells[0] ?? 0;
  for (const idx of cage.cells) {
    if (idx < best) best = idx;
  }
  return best;
}

function renderHome(): void {
  if (!appRoot) return;
  const todayKey = getTodayDateKey();
  const dailyMeta = getDailyPuzzleMeta(todayKey);
  const dailyDone = progress.dailyCompletedDates.includes(todayKey);
  const maxStars = LEVELS.length * 3;

  const screen = document.createElement('main');
  screen.className = 'screen';
  screen.innerHTML = `
    <div class="home-hero">
      <div class="brand-mark" aria-hidden="true">∑</div>
      <h1 class="title">Number Swap</h1>
      <p class="subtitle">
        <strong>Calcudoku × Number Theory</strong><br/>
        Unique-solution 4×4–6×6 logic puzzles with <strong>+ − × ÷</strong> and Theory Cages.
      </p>
    </div>

    <div class="stats-row">
      <span class="stat-pill">Stars: <strong>${progress.totalStars}/${maxStars}</strong></span>
      <span class="stat-pill">Streak: <strong>🔥 ${progress.dailyStreak}</strong></span>
      <span class="stat-pill">Quick Wins: <strong>${progress.quickPlayWins}</strong></span>
    </div>

    <button type="button" class="daily-card ${dailyDone ? 'daily-card--done' : ''}" data-action="daily">
      <div>
        <div class="daily-eyebrow">Daily Puzzle · ${todayKey}</div>
        <div class="daily-title">${dailyMeta.label}</div>
        <div class="daily-sub">${formatOps(dailyMeta.allowedOperators)} · Unique solution</div>
      </div>
      <span class="daily-cta">${dailyDone ? 'Solved ✓' : 'Play'}</span>
    </button>

    <div class="mode-toggle" role="group" aria-label="Feedback Mode">
      <button type="button" class="mode-toggle__btn ${progress.feedbackMode === 'zen' ? 'mode-toggle__btn--active' : ''}" data-mode="zen">
        Zen · No Pressure
      </button>
      <button type="button" class="mode-toggle__btn ${progress.feedbackMode === 'challenge' ? 'mode-toggle__btn--active' : ''}" data-mode="challenge">
        Challenge · 3 Hearts
      </button>
    </div>

    <div class="cta-stack">
      <button type="button" class="btn btn-primary" data-action="journey">Play Journey (4 Chapters)</button>
      <button type="button" class="btn btn-secondary" data-action="quick">Quick Play Generator</button>
      <button type="button" class="btn btn-ghost" data-action="settings">Settings</button>
    </div>

    <div class="hint-card">
      <strong>How to play:</strong> Fill each row &amp; column with <strong>1–N</strong> once.
      Every cage matches its label — including special <strong>Theory Cages</strong>
      (<strong>×3</strong>, <strong>FIB</strong>, <strong>n²</strong>, <strong>PRIME</strong>).
      Zero guessing: every puzzle has <strong>1 unique solution</strong>.
    </div>
  `;

  screen.querySelector('[data-action="daily"]')?.addEventListener('click', () => {
    sfx.playPing();
    startDailyPuzzle(false);
  });
  screen.querySelector('[data-action="journey"]')?.addEventListener('click', () => {
    sfx.playPing();
    navigate('levels');
  });
  screen.querySelector('[data-action="quick"]')?.addEventListener('click', () => {
    sfx.playPing();
    navigate('quick');
  });
  screen.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
    sfx.playPing();
    navigate('settings');
  });
  screen.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mode === 'challenge' ? 'challenge' : 'zen';
      progress = { ...progress, feedbackMode: m };
      saveV4Progress(progress);
      sfx.playSelect();
      renderHome();
    });
  });

  appRoot.replaceChildren(screen);
}

function renderLevels(): void {
  if (!appRoot) return;
  const screen = document.createElement('main');
  screen.className = 'screen';

  const topBar = document.createElement('div');
  topBar.className = 'top-bar';
  topBar.innerHTML = `
    <button type="button" class="btn btn-ghost btn-sm" data-action="back">← Back</button>
    <h1 class="screen-title">Journey</h1>
    <div class="spacer"></div>
  `;
  topBar.querySelector('[data-action="back"]')?.addEventListener('click', () => navigate('home'));

  const list = document.createElement('section');
  list.className = 'levels-list';

  for (const chapter of CHAPTERS) {
    const sec = document.createElement('div');
    sec.className = 'chapter-section';

    const header = document.createElement('div');
    header.className = `chapter-header chapter-header--${chapter.theme}`;
    header.innerHTML = `
      <div class="chapter-title-row">
        <span class="chapter-title">Ch ${chapter.id} · ${chapter.title}</span>
        <span class="chapter-meta-chip">${chapter.gridLabel} · ${chapter.operatorsLabel}</span>
      </div>
      <span class="chapter-sub">${chapter.subtitle}</span>
    `;
    sec.append(header);

    const grid = document.createElement('div');
    grid.className = 'level-grid';

    for (const lvl of getLevelsByChapter(chapter.id)) {
      const unlocked = isV4LevelUnlocked(progress, lvl.id);
      const stars = progress.levelStars[lvl.id] ?? 0;
      const bestTime = progress.levelBestTimeSec[lvl.id];

      const card = document.createElement('button');
      card.type = 'button';
      card.className = unlocked ? 'level-card' : 'level-card level-card--locked';
      card.disabled = !unlocked;
      card.dataset.levelId = String(lvl.id);

      const theoryHtml = lvl.theoryRule
        ? `<span class="theory-chip">${getTheoryMetadata(lvl.theoryRule).shortLabel}</span>`
        : '';

      card.innerHTML = `
        <div class="level-card__top">
          <span class="level-num">L${lvl.id} · ${lvl.size}×${lvl.size}</span>
          <span class="level-stars">${unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : '🔒'}</span>
        </div>
        <div class="level-name">${lvl.name}</div>
        <div class="level-meta">
          <span class="op-chip">${formatOps(lvl.allowedOperators)}</span>
          ${theoryHtml}
          ${bestTime !== undefined ? `<span>${formatTimeSec(bestTime)}</span>` : ''}
        </div>
      `;

      card.addEventListener('click', () => {
        sfx.playPing();
        startJourneyLevel(lvl.id, true);
      });
      grid.append(card);
    }

    sec.append(grid);
    list.append(sec);
  }

  screen.append(topBar, list);
  appRoot.replaceChildren(screen);
}

function renderQuickPlay(): void {
  if (!appRoot) return;
  const screen = document.createElement('main');
  screen.className = 'screen';

  const topBar = document.createElement('div');
  topBar.className = 'top-bar';
  topBar.innerHTML = `
    <button type="button" class="btn btn-ghost btn-sm" data-action="back">← Back</button>
    <h1 class="screen-title">Quick Play</h1>
    <div class="spacer"></div>
  `;
  topBar.querySelector('[data-action="back"]')?.addEventListener('click', () => navigate('home'));

  const sizes: GridSize[] = [4, 5, 6];
  const diffs: Difficulty[] = ['easy', 'medium', 'hard'];
  const theories: Array<{ id: QuickPlayOptions['theoryChoice']; label: string }> = [
    { id: 'auto', label: 'Auto' },
    { id: 'multiples', label: '×N' },
    { id: 'fibonacci', label: 'FIB' },
    { id: 'squares', label: 'n²' },
    { id: 'primes', label: 'PRIME' },
  ];

  const activePreset =
    OPERATOR_PRESETS.find((p) => p.ops.join('') === quickOpts.allowedOperators.join(''))?.id ?? 'all';

  const body = document.createElement('div');
  body.className = 'cta-stack';
  body.innerHTML = `
    <div class="config-card">
      <div class="config-label">Grid Size</div>
      <div class="chip-row">
        ${sizes
          .map(
            (sz) =>
              `<button type="button" class="choice-chip ${quickOpts.size === sz ? 'choice-chip--active' : ''}" data-size="${sz}">${sz}×${sz}</button>`,
          )
          .join('')}
      </div>
      ${
        quickOpts.size === 6
          ? `
        <div class="settings-row" style="margin-top:4px">
          <span>2×3 Sudoku Boxes</span>
          <button type="button" class="switch-btn ${quickOpts.useBoxes ? 'switch-btn--on' : ''}" data-action="toggle-boxes">${quickOpts.useBoxes ? 'ON' : 'OFF'}</button>
        </div>`
          : ''
      }
    </div>

    <div class="config-card">
      <div class="config-label">Difficulty</div>
      <div class="chip-row">
        ${diffs
          .map(
            (d) =>
              `<button type="button" class="choice-chip ${quickOpts.difficulty === d ? 'choice-chip--active' : ''}" data-diff="${d}">${d[0]!.toUpperCase()}${d.slice(1)}</button>`,
          )
          .join('')}
      </div>
    </div>

    <div class="config-card">
      <div class="config-label">Operators</div>
      <div class="chip-row">
        ${OPERATOR_PRESETS.map(
          (p) =>
            `<button type="button" class="choice-chip ${activePreset === p.id ? 'choice-chip--active' : ''}" data-ops="${p.id}">${p.label}</button>`,
        ).join('')}
      </div>
    </div>

    <div class="config-card">
      <div class="settings-row">
        <span class="config-label" style="margin:0">Theory Cages</span>
        <button type="button" class="switch-btn ${quickOpts.includeTheory ? 'switch-btn--on' : ''}" data-action="toggle-theory">${quickOpts.includeTheory ? 'ON' : 'OFF'}</button>
      </div>
      ${
        quickOpts.includeTheory
          ? `
        <div class="chip-row chip-row--tight">
          ${theories
            .map(
              (t) =>
                `<button type="button" class="choice-chip choice-chip--tight ${quickOpts.theoryChoice === t.id ? 'choice-chip--active' : ''}" data-theory="${t.id}">${t.label}</button>`,
            )
            .join('')}
        </div>`
          : ''
      }
    </div>

    <button type="button" class="btn btn-primary" data-action="generate">Generate Unique Puzzle</button>
  `;

  body.querySelectorAll<HTMLButtonElement>('[data-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      quickOpts = { ...quickOpts, size: Number(btn.dataset.size) as GridSize };
      sfx.playSelect();
      renderQuickPlay();
    });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      quickOpts = { ...quickOpts, difficulty: btn.dataset.diff as Difficulty };
      sfx.playSelect();
      renderQuickPlay();
    });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-ops]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = OPERATOR_PRESETS.find((p) => p.id === btn.dataset.ops);
      if (!preset) return;
      quickOpts = { ...quickOpts, allowedOperators: preset.ops };
      sfx.playSelect();
      renderQuickPlay();
    });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-theory]').forEach((btn) => {
    btn.addEventListener('click', () => {
      quickOpts = {
        ...quickOpts,
        theoryChoice: btn.dataset.theory as QuickPlayOptions['theoryChoice'],
      };
      sfx.playSelect();
      renderQuickPlay();
    });
  });
  body.querySelector('[data-action="toggle-boxes"]')?.addEventListener('click', () => {
    quickOpts = { ...quickOpts, useBoxes: !quickOpts.useBoxes };
    sfx.playSelect();
    renderQuickPlay();
  });
  body.querySelector('[data-action="toggle-theory"]')?.addEventListener('click', () => {
    quickOpts = { ...quickOpts, includeTheory: !quickOpts.includeTheory };
    sfx.playSelect();
    renderQuickPlay();
  });
  body.querySelector('[data-action="generate"]')?.addEventListener('click', () => {
    sfx.playPing();
    startQuickPuzzle(quickOpts);
  });

  screen.append(topBar, body);
  appRoot.replaceChildren(screen);
}

function renderSettings(): void {
  if (!appRoot) return;
  const screen = document.createElement('main');
  screen.className = 'screen';

  const topBar = document.createElement('div');
  topBar.className = 'top-bar';
  topBar.innerHTML = `
    <button type="button" class="btn btn-ghost btn-sm" data-action="back">← Back</button>
    <h1 class="screen-title">Settings</h1>
    <div class="spacer"></div>
  `;
  topBar.querySelector('[data-action="back"]')?.addEventListener('click', () => navigate('home'));

  const card = document.createElement('div');
  card.className = 'settings-card';
  card.innerHTML = `
    <div class="settings-row">
      <strong>Feedback Mode</strong>
      <button type="button" class="switch-btn ${progress.feedbackMode === 'challenge' ? 'switch-btn--on' : ''}" data-action="mode">
        ${progress.feedbackMode === 'challenge' ? 'Challenge (3♥)' : 'Zen (Open)'}
      </button>
    </div>
    <div class="settings-row">
      <strong>Auto-clean Notes</strong>
      <button type="button" class="switch-btn ${progress.autoCleanNotes ? 'switch-btn--on' : ''}" data-action="notes">
        ${progress.autoCleanNotes ? 'ON' : 'OFF'}
      </button>
    </div>
    <div class="settings-row">
      <strong>Show Timer</strong>
      <button type="button" class="switch-btn ${progress.showTimer ? 'switch-btn--on' : ''}" data-action="timer">
        ${progress.showTimer ? 'ON' : 'OFF'}
      </button>
    </div>
    <div class="settings-row">
      <strong>Sound Volume</strong>
      <span style="color:var(--text-muted)" data-vol-label>${Math.round(progress.masterVolume * 100)}%</span>
    </div>
    <input type="range" class="slider" min="0" max="100" step="5" value="${Math.round(progress.masterVolume * 100)}" aria-label="Sound Volume" />
  `;

  card.querySelector('[data-action="mode"]')?.addEventListener('click', () => {
    progress = {
      ...progress,
      feedbackMode: progress.feedbackMode === 'zen' ? 'challenge' : 'zen',
    };
    saveV4Progress(progress);
    sfx.playSelect();
    renderSettings();
  });
  card.querySelector('[data-action="notes"]')?.addEventListener('click', () => {
    progress = { ...progress, autoCleanNotes: !progress.autoCleanNotes };
    saveV4Progress(progress);
    sfx.playSelect();
    renderSettings();
  });
  card.querySelector('[data-action="timer"]')?.addEventListener('click', () => {
    progress = { ...progress, showTimer: !progress.showTimer };
    saveV4Progress(progress);
    sfx.playSelect();
    renderSettings();
  });

  const slider = card.querySelector<HTMLInputElement>('.slider');
  const volLabel = card.querySelector<HTMLElement>('[data-vol-label]');
  slider?.addEventListener('input', () => {
    const v = Number(slider.value) / 100;
    progress = { ...progress, masterVolume: v };
    sfx.setVolume(v);
    if (volLabel) volLabel.textContent = `${Math.round(v * 100)}%`;
  });
  slider?.addEventListener('change', () => {
    saveV4Progress(progress);
    sfx.playPing();
  });

  const danger = document.createElement('div');
  danger.className = 'settings-card';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-danger';
  resetBtn.textContent = 'Reset All Progress';
  resetBtn.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = 'Tap again to confirm reset';
      return;
    }
    progress = resetV4Progress();
    sfx.setVolume(progress.masterVolume);
    showToast('Progress reset');
    renderSettings();
  });
  danger.append(resetBtn);

  screen.append(topBar, card, danger);
  appRoot.replaceChildren(screen);
}

function handleCellSelect(idx: number): void {
  if (!session || session.status !== 'playing' || session.paused || session.showGuideModal) return;
  session.selectedIdx = idx;
  if (session.activeHint && session.activeHint.cellIndex !== idx) {
    session.activeHint = null;
    session.hintStage = 0;
  }
  session.message = null;
  sfx.playSelect();
  renderPlayScreen();
}

function cleanPeerNotes(s: ActiveSession, idx: number, digit: number): void {
  if (!progress.autoCleanNotes) return;
  const bit = 1 << (digit - 1);
  for (const peer of getPeerIndices(idx, s.puzzle.size, s.puzzle.useBoxes)) {
    s.notes[peer] = (s.notes[peer] ?? 0) & ~bit;
  }
}

function checkCompletionsAndJuice(s: ActiveSession, changedIdx: number): void {
  const { size, cages } = s.puzzle;
  const cage = s.cellToCage.get(changedIdx);
  let playedLine = false;

  if (cage) {
    const status = getCageStatus(s.values, cage);
    if (status === 'valid' && !s.completedCages.has(cage.id)) {
      s.completedCages.add(cage.id);
      sfx.playCageComplete(cage.constraint.kind === 'theory');
    } else if (status !== 'valid') {
      s.completedCages.delete(cage.id);
    }
  }

  const r = Math.floor(changedIdx / size);
  const c = changedIdx % size;
  const rowFull = Array.from({ length: size }, (_, i) => s.values[r * size + i] ?? 0);
  const colFull = Array.from({ length: size }, (_, i) => s.values[i * size + c] ?? 0);
  const isUniqueComplete = (arr: number[]) =>
    arr.every((v) => v > 0) && new Set(arr).size === size;

  if (isUniqueComplete(rowFull)) {
    if (!s.completedRows.has(r)) {
      s.completedRows.add(r);
      sfx.playLineComplete();
      playedLine = true;
    }
  } else {
    s.completedRows.delete(r);
  }

  if (isUniqueComplete(colFull)) {
    if (!s.completedCols.has(c)) {
      s.completedCols.add(c);
      if (!playedLine) sfx.playLineComplete();
    }
  } else {
    s.completedCols.delete(c);
  }

  // Victory check across all cages & Latin square rules.
  if (isPuzzleSolved(s.values, s.puzzle)) {
    s.status = 'won';
    stopTimer();
    s.earnedStars = calculatePuzzleStars(
      s.elapsedSec,
      s.targetTimeSec,
      s.mistakes,
      s.hintsUsed,
    );

    if (s.mode === 'journey' && s.level) {
      progress = recordLevelWin(progress, s.level.id, s.earnedStars, s.elapsedSec);
    } else if (s.mode === 'daily' && s.dailyDateKey) {
      progress = recordDailyWin(progress, s.dailyDateKey);
    } else {
      progress = { ...progress, quickPlayWins: progress.quickPlayWins + 1 };
    }
    saveV4Progress(progress);
    sfx.playWin();
    fireConfetti();
    return;
  }

  // Unused var guard for TS strictness.
  void cages;
}

function handleDigitInput(digit: number): void {
  if (!session || session.status !== 'playing' || session.paused || session.showGuideModal) return;
  const s = session;
  const idx = s.selectedIdx;
  if (idx === null || s.givenSet.has(idx)) return;
  if (digit < 1 || digit > s.puzzle.size) return;

  if (s.notesMode) {
    pushUndo(s);
    const bit = 1 << (digit - 1);
    const cur = s.notes[idx] ?? 0;
    s.notes[idx] = (cur & bit) !== 0 ? cur & ~bit : cur | bit;
    sfx.playNoteToggle();
    renderPlayScreen();
    return;
  }

  const prev = s.values[idx] ?? 0;
  if (prev === digit) return;

  if (progress.feedbackMode === 'challenge' && digit !== s.puzzle.solution[idx]) {
    s.mistakes += 1;
    s.shakeIdx = idx;
    sfx.playMistake();
    s.message = `Mistake (${s.mistakes}/${s.maxMistakes}) — try another digit!`;
    s.messageTone = 'invalid';

    if (s.mistakes >= s.maxMistakes) {
      s.status = 'lost';
      stopTimer();
      sfx.playLose();
    }
    renderPlayScreen();
    window.setTimeout(() => {
      if (session && session.shakeIdx === idx) {
        session.shakeIdx = null;
        const cellEl = document.querySelector<HTMLElement>(`[data-cell-idx="${idx}"]`);
        cellEl?.classList.remove('calc-cell--shake');
      }
    }, 280);
    return;
  }

  pushUndo(s);
  s.values[idx] = digit;
  s.notes[idx] = 0;
  s.activeHint = null;
  s.hintStage = 0;
  s.message = null;

  cleanPeerNotes(s, idx, digit);
  sfx.playPlace(digit);
  checkCompletionsAndJuice(s, idx);
  renderPlayScreen();
}

function handleErase(): void {
  if (!session || session.status !== 'playing' || session.paused || session.showGuideModal) return;
  const s = session;
  const idx = s.selectedIdx;
  if (idx === null || s.givenSet.has(idx)) return;
  if ((s.values[idx] ?? 0) === 0 && (s.notes[idx] ?? 0) === 0) return;

  pushUndo(s);
  s.values[idx] = 0;
  s.notes[idx] = 0;
  s.activeHint = null;
  s.hintStage = 0;
  s.message = null;
  sfx.playErase();
  renderPlayScreen();
}

function handleUndo(): void {
  if (!session || session.status !== 'playing' || session.paused || session.showGuideModal) return;
  const snap = session.undoStack.pop();
  if (!snap) return;
  session.values = snap.values;
  session.notes = snap.notes;
  session.activeHint = null;
  session.hintStage = 0;
  session.message = null;
  sfx.playSelect();
  renderPlayScreen();
}

function handleNotesToggle(): void {
  if (!session || session.status !== 'playing' || session.paused || session.showGuideModal) return;
  session.notesMode = !session.notesMode;
  sfx.playNoteToggle();
  renderPlayScreen();
}

function handleHint(): void {
  if (!session || session.status !== 'playing' || session.paused || session.showGuideModal) return;
  const s = session;

  // Step 2: reveal the digit if already pointing at the hinted cell.
  if (s.activeHint && s.hintStage === 1) {
    const { cellIndex, value } = s.activeHint;
    if (!s.givenSet.has(cellIndex)) {
      pushUndo(s);
      s.values[cellIndex] = value;
      s.notes[cellIndex] = 0;
      s.selectedIdx = cellIndex;
      s.hintsUsed += 1;
      cleanPeerNotes(s, cellIndex, value);
      s.message = `Filled ${value} — keep going!`;
      s.messageTone = 'valid';
      s.activeHint = null;
      s.hintStage = 0;
      sfx.playPlace(value);
      checkCompletionsAndJuice(s, cellIndex);
      renderPlayScreen();
      return;
    }
  }

  // Step 1: explain which cell/cage/line to inspect first.
  const hint = findSmartHint(s.values, s.puzzle);
  if (!hint) return;
  s.activeHint = hint;
  s.hintStage = 1;
  s.selectedIdx = hint.cellIndex;
  s.message = `${hint.reason} (Tap Fill to place)`;
  s.messageTone = 'hint';
  sfx.playHint();
  renderPlayScreen();
}

function getLiveStripContent(s: ActiveSession): { text: string; cls: string } {
  if (s.message) {
    const toneClass =
      s.messageTone === 'valid'
        ? 'live-strip--valid'
        : s.messageTone === 'invalid'
          ? 'live-strip--invalid'
          : s.messageTone === 'hint'
            ? 'live-strip--hint'
            : '';
    return { text: s.message, cls: toneClass };
  }

  if (s.selectedIdx !== null) {
    const cage = s.cellToCage.get(s.selectedIdx);
    if (cage) {
      const cageVals = cage.cells.map((idx) => s.values[idx] ?? 0);
      const status = getCageStatus(s.values, cage);
      const text = describeCageLiveState(cageVals, cage);
      const cls =
        status === 'valid'
          ? 'live-strip--valid'
          : status === 'invalid'
            ? 'live-strip--invalid'
            : '';
      return { text, cls };
    }
  }

  return {
    text: s.notesMode ? 'Notes mode ON — tap digits to mark candidates' : 'Tap any cell and choose a digit',
    cls: '',
  };
}

function renderPlayScreen(): void {
  if (!appRoot || !session) return;
  const s = session;
  const { size, useBoxes, cages } = s.puzzle;

  const screen = document.createElement('main');
  screen.className = 'screen play-screen';

  // Top HUD
  const hud = document.createElement('div');
  hud.className = 'play-hud';
  hud.innerHTML = `
    <button type="button" class="btn btn-ghost btn-sm" data-action="pause">☰ Pause</button>
    <div class="hud-center">
      <span class="hud-eyebrow">${s.eyebrow}</span>
      <span class="hud-title">${s.title}</span>
    </div>
    <div class="hud-right">
      ${progress.showTimer ? `<span class="timer-pill">${formatTimeSec(s.elapsedSec)}</span>` : ''}
    </div>
  `;
  hud.querySelector('[data-action="pause"]')?.addEventListener('click', () => {
    if (!session) return;
    session.paused = true;
    renderPlayScreen();
  });

  // Rule & Feedback Bar
  const activeTheory: TheoryRule | undefined = s.puzzle.theoryRule;
  const ruleText = activeTheory
    ? `${getTheoryMetadata(activeTheory).title} (${getTheoryMetadata(activeTheory).shortLabel}) · ${formatOps(s.puzzle.allowedOperators)}`
    : `Classic Latin Square · ${formatOps(s.puzzle.allowedOperators)}${useBoxes ? ' · 2×3 Boxes' : ''}`;

  const statusBar = document.createElement('div');
  statusBar.className = 'status-bar';
  const heartsHtml =
    progress.feedbackMode === 'challenge'
      ? `<span class="hearts-pill" aria-label="Hearts left">${'♥'.repeat(Math.max(0, s.maxMistakes - s.mistakes))}${'♡'.repeat(Math.min(s.maxMistakes, s.mistakes))}</span>`
      : `<span class="zen-pill">ZEN</span>`;

  statusBar.innerHTML = `
    <span class="status-bar__text">${ruleText}</span>
    <span class="status-bar__right">
      ${heartsHtml}
      <button type="button" class="info-btn" data-action="info" aria-label="Rules and Theory Info">ℹ</button>
    </span>
  `;
  statusBar.querySelector('[data-action="info"]')?.addEventListener('click', () => {
    if (!session) return;
    session.showGuideModal = true;
    renderPlayScreen();
  });

  // Board calculations
  const conflicts = getBoardConflicts(s.values, size, useBoxes);
  const cageStatusMap = new Map<number, ReturnType<typeof getCageStatus>>();
  const cageTopLeftMap = new Map<number, Cage>();
  for (const cage of cages) {
    cageStatusMap.set(cage.id, getCageStatus(s.values, cage));
    cageTopLeftMap.set(getCageTopLeftCell(cage), cage);
  }

  const selIdx = s.selectedIdx;
  const selRow = selIdx !== null ? Math.floor(selIdx / size) : -1;
  const selCol = selIdx !== null ? selIdx % size : -1;
  const selBox = selIdx !== null && useBoxes ? getBoxIndex(selRow, selCol, size) : -1;
  const selCageId = selIdx !== null ? (s.cellToCage.get(selIdx)?.id ?? -1) : -1;
  const selValue = selIdx !== null ? (s.values[selIdx] ?? 0) : 0;
  const hintHighlightSet = new Set<number>(s.activeHint ? s.activeHint.highlightCells : []);

  const boardWrap = document.createElement('div');
  boardWrap.className = 'board-wrap';
  const board = document.createElement('div');
  board.className = `calc-board calc-board--${size}`;
  board.setAttribute('role', 'grid');
  board.setAttribute('aria-label', `${size} by ${size} Calcudoku board`);

  const total = size * size;
  for (let idx = 0; idx < total; idx++) {
    const r = Math.floor(idx / size);
    const c = idx % size;
    const cage = s.cellToCage.get(idx)!;
    const cageId = cage.id;
    const val = s.values[idx] ?? 0;
    const isGiven = s.givenSet.has(idx);
    const cageStatus = cageStatusMap.get(cageId) ?? 'empty';

    const classes = ['calc-cell'];
    // Thick cage walls only between adjacent cells belonging to different cages.
    if (r > 0 && s.cellToCage.get((r - 1) * size + c)?.id !== cageId) classes.push('calc-cell--bt');
    if (r < size - 1 && s.cellToCage.get((r + 1) * size + c)?.id !== cageId) classes.push('calc-cell--bb');
    if (c > 0 && s.cellToCage.get(r * size + (c - 1))?.id !== cageId) classes.push('calc-cell--bl');
    if (c < size - 1 && s.cellToCage.get(r * size + (c + 1))?.id !== cageId) classes.push('calc-cell--br');

    // Optional 2x3 box separator lines
    if (useBoxes && size === 6) {
      if (r === 1 || r === 3) classes.push('calc-cell--box-b');
      if (c === 2) classes.push('calc-cell--box-r');
    }

    if (isGiven) classes.push('calc-cell--given');
    if (cageStatus === 'valid' && !isGiven) classes.push('calc-cell--cage-valid');
    if (cageStatus === 'invalid') classes.push('calc-cell--cage-invalid');
    if (conflicts.has(idx)) classes.push('calc-cell--conflict');

    if (selIdx !== null && idx !== selIdx) {
      const sameBox = useBoxes && getBoxIndex(r, c, size) === selBox;
      if (r === selRow || c === selCol || sameBox) classes.push('calc-cell--peer');
      if (cageId === selCageId || hintHighlightSet.has(idx)) classes.push('calc-cell--cage-active');
      if (selValue > 0 && val === selValue) classes.push('calc-cell--same-digit');
    }
    if (idx === selIdx) classes.push('calc-cell--selected');
    if (s.activeHint && s.activeHint.cellIndex === idx) classes.push('calc-cell--hint');
    if (s.shakeIdx === idx) classes.push('calc-cell--shake');

    const cellBtn = document.createElement('button');
    cellBtn.type = 'button';
    cellBtn.className = classes.join(' ');
    cellBtn.dataset.cellIdx = String(idx);
    cellBtn.setAttribute('role', 'gridcell');
    cellBtn.setAttribute('aria-label', `Row ${r + 1} Col ${c + 1}${val > 0 ? ` value ${val}` : ' empty'}`);

    const labelCage = cageTopLeftMap.get(idx);
    if (labelCage && labelCage.constraint.kind !== 'single') {
      const lbl = document.createElement('span');
      const lblCls = ['cage-label'];
      if (labelCage.constraint.kind === 'theory') lblCls.push('cage-label--theory');
      if (cageStatus === 'valid') lblCls.push('cage-label--valid');
      if (cageStatus === 'invalid') lblCls.push('cage-label--invalid');
      lbl.className = lblCls.join(' ');
      lbl.textContent = formatCageLabel(labelCage.constraint);
      cellBtn.append(lbl);
    }

    if (val > 0) {
      const valSpan = document.createElement('span');
      valSpan.className = 'cell-value';
      valSpan.textContent = String(val);
      cellBtn.append(valSpan);
    } else if ((s.notes[idx] ?? 0) !== 0) {
      const notesGrid = document.createElement('div');
      notesGrid.className = 'cell-notes';
      const mask = s.notes[idx] ?? 0;
      for (let d = 1; d <= size; d++) {
        const slot = document.createElement('span');
        const has = (mask & (1 << (d - 1))) !== 0;
        if (has) {
          slot.textContent = String(d);
          if (selValue === d) slot.className = 'cell-note--active';
        }
        notesGrid.append(slot);
      }
      cellBtn.append(notesGrid);
    }

    cellBtn.addEventListener('click', () => handleCellSelect(idx));
    board.append(cellBtn);
  }
  boardWrap.append(board);

  // Live Cage / Hint Strip
  const live = getLiveStripContent(s);
  const liveStrip = document.createElement('div');
  liveStrip.className = `live-strip ${live.cls}`;
  liveStrip.textContent = live.text;

  // Tool Row
  const toolRow = document.createElement('div');
  toolRow.className = 'tool-row';
  toolRow.innerHTML = `
    <button type="button" class="tool-btn" data-tool="undo" ${s.undoStack.length === 0 ? 'disabled' : ''}>
      <span class="tool-icon">↶</span><span>Undo</span>
    </button>
    <button type="button" class="tool-btn" data-tool="erase">
      <span class="tool-icon">⌫</span><span>Erase</span>
    </button>
    <button type="button" class="tool-btn ${s.notesMode ? 'tool-btn--active' : ''}" data-tool="notes">
      <span class="tool-icon">✎</span><span>${s.notesMode ? 'Notes ON' : 'Notes'}</span>
    </button>
    <button type="button" class="tool-btn ${s.activeHint ? 'tool-btn--active' : ''}" data-tool="hint">
      <span class="tool-icon">💡</span><span>${s.hintStage === 1 ? 'Fill' : 'Hint'}</span>
    </button>
  `;
  toolRow.querySelector('[data-tool="undo"]')?.addEventListener('click', handleUndo);
  toolRow.querySelector('[data-tool="erase"]')?.addEventListener('click', handleErase);
  toolRow.querySelector('[data-tool="notes"]')?.addEventListener('click', handleNotesToggle);
  toolRow.querySelector('[data-tool="hint"]')?.addEventListener('click', handleHint);

  // Number Pad
  const numpad = document.createElement('div');
  numpad.className = 'numpad';
  numpad.style.gridTemplateColumns = `repeat(${size}, 1fr)`;

  for (let d = 1; d <= size; d++) {
    let placedCount = 0;
    for (const v of s.values) if (v === d) placedCount++;
    const remaining = Math.max(0, size - placedCount);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = remaining === 0 ? 'num-btn num-btn--done' : 'num-btn';
    btn.dataset.digit = String(d);
    btn.innerHTML = `
      <span class="num-btn__digit">${d}</span>
      <span class="num-btn__left">${remaining === 0 ? '✓' : `${remaining} left`}</span>
    `;
    btn.addEventListener('click', () => handleDigitInput(d));
    numpad.append(btn);
  }

  screen.append(hud, statusBar, boardWrap, liveStrip, toolRow, numpad);

  // Modals (Theorem Intro, Pause, Victory, Game Over)
  const modal = buildModal(s);
  if (modal) screen.append(modal);

  appRoot.replaceChildren(screen);
}

function buildModal(s: ActiveSession): HTMLElement | null {
  if (!s.showGuideModal && !s.paused && s.status === 'playing') return null;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const card = document.createElement('div');
  card.className = 'modal-card';

  if (s.showGuideModal && s.status === 'playing' && !s.paused) {
    const theory = s.puzzle.theoryRule;
    const meta = theory ? getTheoryMetadata(theory) : null;

    card.innerHTML = `
      <span class="hud-eyebrow">${s.eyebrow}</span>
      <h2 class="modal-title">${meta ? meta.title : 'Calcudoku Rules'}</h2>
      <p class="modal-stat">
        Fill each row &amp; column${s.puzzle.useBoxes ? ' &amp; 2×3 box' : ''} with
        <strong>1–${s.puzzle.size}</strong> exactly once.
        ${meta ? `<br/>${meta.summary}` : ''}
      </p>
      ${
        meta
          ? `<div class="theory-example-box">${meta.shortLabel} values: ${meta.examples}</div>`
          : ''
      }
      <p class="modal-stat">
        Operators: <strong>${formatOps(s.puzzle.allowedOperators)}</strong><br/>
        <span style="font-size:0.78rem">− and ÷ always use 2 cells (larger op smaller). Every puzzle has 1 unique solution.</span>
      </p>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary" data-action="close-guide">Start Puzzle</button>
      </div>
    `;
    card.querySelector('[data-action="close-guide"]')?.addEventListener('click', () => {
      sfx.playPing();
      s.showGuideModal = false;
      renderPlayScreen();
    });
  } else if (s.paused) {
    card.innerHTML = `
      <h2 class="modal-title">Paused</h2>
      <p class="modal-stat">Time: <strong>${formatTimeSec(s.elapsedSec)}</strong> · Mistakes: <strong>${s.mistakes}</strong> · Hints: <strong>${s.hintsUsed}</strong></p>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary" data-action="resume">Resume</button>
        <button type="button" class="btn btn-secondary" data-action="restart">Restart Puzzle</button>
        <button type="button" class="btn btn-ghost" data-action="exit">${s.mode === 'journey' ? 'Levels' : 'Home'}</button>
      </div>
    `;
    card.querySelector('[data-action="resume"]')?.addEventListener('click', () => {
      s.paused = false;
      renderPlayScreen();
    });
    card.querySelector('[data-action="restart"]')?.addEventListener('click', restartSession);
    card.querySelector('[data-action="exit"]')?.addEventListener('click', () => {
      navigate(s.mode === 'journey' ? 'levels' : 'home');
    });
  } else if (s.status === 'won') {
    const nextLevel = s.level ? getLevelById(s.level.id + 1) : undefined;
    card.innerHTML = `
      <span class="hud-eyebrow">${s.mode === 'daily' ? `Daily Streak: 🔥 ${progress.dailyStreak}` : s.eyebrow}</span>
      <h2 class="modal-title">Solved!</h2>
      <div class="modal-stars" aria-label="${s.earnedStars} out of 3 stars">${'★'.repeat(s.earnedStars)}${'☆'.repeat(3 - s.earnedStars)}</div>
      <p class="modal-stat">
        Time: <strong>${formatTimeSec(s.elapsedSec)}</strong><br/>
        Mistakes: <strong>${s.mistakes}</strong> · Hints: <strong>${s.hintsUsed}</strong>
      </p>
      <div class="modal-actions">
        ${nextLevel ? '<button type="button" class="btn btn-primary" data-action="next">Next Level</button>' : ''}
        ${s.mode === 'quick' ? '<button type="button" class="btn btn-primary" data-action="another">New Puzzle</button>' : ''}
        <button type="button" class="btn btn-secondary" data-action="replay">Play Again</button>
        <button type="button" class="btn btn-ghost" data-action="exit">${s.mode === 'journey' ? 'Levels' : 'Home'}</button>
      </div>
    `;
    card.querySelector('[data-action="next"]')?.addEventListener('click', () => {
      if (nextLevel) startJourneyLevel(nextLevel.id, true);
    });
    card.querySelector('[data-action="another"]')?.addEventListener('click', () => {
      startQuickPuzzle(quickOpts);
    });
    card.querySelector('[data-action="replay"]')?.addEventListener('click', restartSession);
    card.querySelector('[data-action="exit"]')?.addEventListener('click', () => {
      navigate(s.mode === 'journey' ? 'levels' : 'home');
    });
  } else {
    card.innerHTML = `
      <span class="hud-eyebrow">Challenge Mode</span>
      <h2 class="modal-title">Out of Hearts</h2>
      <p class="modal-stat">You hit ${s.maxMistakes} mistakes. Retry or switch to relaxing Zen mode!</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary" data-action="retry">Retry Puzzle</button>
        <button type="button" class="btn btn-secondary" data-action="switch-zen">Continue in Zen Mode</button>
        <button type="button" class="btn btn-ghost" data-action="exit">${s.mode === 'journey' ? 'Levels' : 'Home'}</button>
      </div>
    `;
    card.querySelector('[data-action="retry"]')?.addEventListener('click', restartSession);
    card.querySelector('[data-action="switch-zen"]')?.addEventListener('click', () => {
      progress = { ...progress, feedbackMode: 'zen' };
      saveV4Progress(progress);
      s.status = 'playing';
      s.message = 'Switched to Zen mode — keep solving!';
      s.messageTone = 'valid';
      startTimer();
      renderPlayScreen();
    });
    card.querySelector('[data-action="exit"]')?.addEventListener('click', () => {
      navigate(s.mode === 'journey' ? 'levels' : 'home');
    });
  }

  backdrop.append(card);
  return backdrop;
}

// Desktop keyboard support (1–6, Arrows, N=Notes, H=Hint, Z=Undo, Backspace=Erase)
window.addEventListener('keydown', (e) => {
  if (currentScreen !== 'play' || !session || session.status !== 'playing' || session.paused || session.showGuideModal) {
    return;
  }
  const { size } = session.puzzle;
  if (e.key >= '1' && e.key <= String(size)) {
    e.preventDefault();
    handleDigitInput(Number(e.key));
  } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
    e.preventDefault();
    handleErase();
  } else if (e.key.toLowerCase() === 'n') {
    e.preventDefault();
    handleNotesToggle();
  } else if (e.key.toLowerCase() === 'h') {
    e.preventDefault();
    handleHint();
  } else if (e.key.toLowerCase() === 'z') {
    e.preventDefault();
    handleUndo();
  } else if (
    (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
    session.selectedIdx !== null
  ) {
    e.preventDefault();
    const r = Math.floor(session.selectedIdx / size);
    const c = session.selectedIdx % size;
    const nr = e.key === 'ArrowUp' ? Math.max(0, r - 1) : e.key === 'ArrowDown' ? Math.min(size - 1, r + 1) : r;
    const nc = e.key === 'ArrowLeft' ? Math.max(0, c - 1) : e.key === 'ArrowRight' ? Math.min(size - 1, c + 1) : c;
    handleCellSelect(nr * size + nc);
  }
});

navigate('home');
