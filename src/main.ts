import './style.css';
import { sfx } from './audio';
import {
  collectKeysAfterSwap,
  countRemainingNumberTiles,
  createBoard,
  createSolvableClearBoard,
  executeTacticalSwap,
  getTile,
  hasValidMove,
  isSelectableTile,
  isSwappableTile,
  pickEndlessTarget,
  posKey,
  resolveMove,
  shuffleBoard,
  type BoardGrid,
  type Difficulty,
} from './core/board';
import { CHAPTERS, LEVELS, getChapterById, getLevelById, getLevelsByChapter } from './core/levels';
import { COLOR_META } from './core/palette';
import {
  MAX_SWAP_CHARGES,
  MOVES_BONUS_PER_MOVE,
  SWAP_PROGRESS_PER_CHARGE,
  applyEndlessScore,
  applyLevelCompletion,
  calculateFinalLevelScore,
  calculateStars,
  classifyMove,
  createEmptySelection,
  isObjectiveComplete,
  stepSelection,
} from './core/rules';
import {
  applyOperator,
  evaluateOperands,
  formatEquation,
  getNextTargetForRule,
  getOperatorSymbol,
  getRuleMetadata,
} from './core/theorems';
import type {
  ChapterTheme,
  EndlessTheoremId,
  GameMode,
  GameStatus,
  GridPos,
  LevelConfig,
  LevelObjective,
  NumberTheoryRule,
  OperatorConfig,
  PathOperand,
  PlayerProgress,
  SelectionState,
  TileColorId,
} from './core/types';
import { PointerController } from './input';
import { BoardRenderer } from './render';
import { isLevelUnlocked, loadProgress, resetProgress, saveProgress } from './storage/progress';

type Screen = 'home' | 'levels' | 'play' | 'settings';

const ENDLESS_GRID_SIZE = 6;
const ENDLESS_START_MOVES = 10;
const ENDLESS_START_SWAPS = 2;
const ENDLESS_COUNTDOWN_INTERVAL = 5;
const ENDLESS_COUNTDOWN_TURNS = 6;
const ENDLESS_OPERATOR_CONFIG: OperatorConfig = {
  allowed: ['+', '-', '*', '/'],
  nonAddRatio: 0.25,
};

const ENDLESS_OPTIONS: readonly { id: EndlessTheoremId; label: string; sub: string }[] = [
  { id: 'target_queue', label: 'Target Queue', sub: 'Multiples 7–15' },
  { id: 'fibonacci', label: 'Fibonacci', sub: '8 · 13 · 21 · 34' },
  { id: 'squares', label: 'Squares', sub: '9 · 16 · 25 · 36' },
  { id: 'primes', label: 'Primes ≥ 11', sub: '11 · 13 · 17 · 29' },
];

interface GameSession {
  mode: GameMode;
  endlessTheorem: EndlessTheoremId;
  level: LevelConfig | null;
  grid: BoardGrid;
  nextTileId: number;
  selection: SelectionState;
  pointerPos: { x: number; y: number } | null;
  movesLeft: number;
  movesMade: number;
  score: number;
  colorsCleared: Partial<Record<TileColorId, number>>;
  goldenCells: Set<string>;
  goldenCleared: number;
  goldenTotal: number;
  keysCollected: number;
  targetQueue: number[];
  swapCharges: number;
  swapProgress: number;
  swapMode: boolean;
  swapFirstPick: GridPos | null;
  status: GameStatus;
  paused: boolean;
  showTheoremModal: boolean;
  isNewBest: boolean;
  earnedStars: 0 | 1 | 2 | 3;
  movesBonus: number;
  lostReason: 'moves' | 'stuck';
  lastValidKey: string;
  lastInvalidDivKey: string;
  tempErrorText: string | null;
}

const appRoot = document.querySelector<HTMLDivElement>('#app');
let progress: PlayerProgress = loadProgress();
sfx.setVolume(progress.masterVolume);

let currentScreen: Screen = 'home';
let selectedEndlessTheorem: EndlessTheoremId = 'target_queue';
let session: GameSession | null = null;
let renderer: BoardRenderer | null = null;
let pointerController: PointerController | null = null;
let rafId: number | null = null;
let lastFrameTime = 0;
let resizeObserver: ResizeObserver | null = null;
let toastTimer: number | null = null;
let toastEl: HTMLDivElement | null = null;
let errorFlashTimer: number | null = null;
let resetConfirmArmed = false;

// Active play screen DOM refs for crisp updates without rebuilding the canvas.
let movesBadgeEl: HTMLElement | null = null;
let movesValueEl: HTMLElement | null = null;
let objectiveBarEl: HTMLElement | null = null;
let theoremStripEl: HTMLElement | null = null;
let targetQueueEl: HTMLElement | null = null;
let sumBarEl: HTMLElement | null = null;
let swapBtnEl: HTMLButtonElement | null = null;
let muteBtnEl: HTMLButtonElement | null = null;
let modalHostEl: HTMLElement | null = null;

function setTheme(theme: ChapterTheme): void {
  document.body.dataset.theme = theme;
}

function showToast(message: string): void {
  if (!appRoot) return;
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
  }
  toastEl.textContent = message;
  if (!toastEl.isConnected) {
    appRoot.append(toastEl);
  }
  toastTimer = window.setTimeout(() => {
    toastEl?.remove();
    toastTimer = null;
  }, 1900);
}

function flashSumBarError(message: string): void {
  if (!session) return;
  session.tempErrorText = message;
  if (errorFlashTimer !== null) {
    window.clearTimeout(errorFlashTimer);
  }
  updateSumBar();
  errorFlashTimer = window.setTimeout(() => {
    if (session) {
      session.tempErrorText = null;
      updateSumBar();
    }
    errorFlashTimer = null;
  }, 950);
}

function getActiveRule(s: GameSession): NumberTheoryRule {
  if (s.mode === 'journey' && s.level) {
    return s.level.rule;
  }
  switch (s.endlessTheorem) {
    case 'fibonacci':
      return { kind: 'fibonacci', minVal: 8 };
    case 'squares':
      return { kind: 'squares', minVal: 9 };
    case 'primes':
      return { kind: 'primes', minVal: 11 };
    case 'target_queue':
      return { kind: 'multiples', base: s.targetQueue[0] ?? 10 };
  }
}

function getActiveOperatorConfig(s: GameSession): OperatorConfig {
  if (s.mode === 'journey' && s.level) {
    return s.level.operatorConfig;
  }
  return ENDLESS_OPERATOR_CONFIG;
}

function formatOperatorsLabel(cfg: OperatorConfig): string {
  return cfg.allowed.map((op) => getOperatorSymbol(op)).join(' ');
}

function formatObjectiveText(objective: LevelObjective): string {
  switch (objective.type) {
    case 'score':
      return `Score ${objective.targetScore}`;
    case 'clear_color':
      return `Clear ${objective.targetCount} ${COLOR_META[objective.colorId].label}`;
    case 'clear_multiple_colors':
      return objective.targets
        .map((t) => `${t.targetCount} ${COLOR_META[t.colorId].label}`)
        .join(' + ');
    case 'clear_golden':
      return `Clear ${objective.targetCount} Golden`;
    case 'drop_keys':
      return `Drop ${objective.targetCount} Keys`;
    case 'clear_board':
      return 'Clear Entire Board';
  }
}

function getEndlessDifficulty(score: number): { difficulty: Difficulty; spawnIceChance: number } {
  if (score >= 900) {
    return { difficulty: 'hard', spawnIceChance: 0.08 };
  }
  if (score >= 350) {
    return { difficulty: 'medium', spawnIceChance: 0.04 };
  }
  return { difficulty: 'easy', spawnIceChance: 0 };
}

function getSessionTheme(s: GameSession): ChapterTheme {
  if (s.mode === 'journey' && s.level) {
    return s.level.theme;
  }
  switch (s.endlessTheorem) {
    case 'fibonacci':
      return 'emerald';
    case 'squares':
      return 'amber';
    case 'primes':
      return 'violet';
    case 'target_queue':
      if (s.score >= 900) return 'violet';
      if (s.score >= 350) return 'amber';
      return 'cyan';
  }
}

function getSessionDifficulty(s: GameSession): Difficulty {
  if (s.mode === 'journey' && s.level) {
    return s.level.difficulty;
  }
  return getEndlessDifficulty(s.score).difficulty;
}

function getSelectionOperands(s: GameSession): PathOperand[] {
  const operands: PathOperand[] = [];
  for (const pos of s.selection.path) {
    const tile = getTile(s.grid, pos);
    if (isSelectableTile(tile)) {
      operands.push({ value: tile.value, operator: tile.operator });
    }
  }
  return operands;
}

function getRibbonStyle(s: GameSession): { color: string; glow: boolean } {
  if (s.selection.path.length === 0) {
    return { color: '#e2e8f0', glow: false };
  }
  const operands = getSelectionOperands(s);
  const info = classifyMove(operands, s.selection.isLoop, getActiveRule(s));
  if (!info.valid) {
    return { color: '#e2e8f0', glow: false };
  }
  if (info.tier === 'loop_burst') {
    return { color: '#e879f9', glow: true };
  }
  if (info.tier === 'double_ten' || info.tier === 'overdrive') {
    return { color: '#fbbf24', glow: true };
  }
  return { color: '#34d399', glow: true };
}

function teardownPlay(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (errorFlashTimer !== null) {
    window.clearTimeout(errorFlashTimer);
    errorFlashTimer = null;
  }
  resizeObserver?.disconnect();
  resizeObserver = null;
  pointerController?.destroy();
  pointerController = null;
  renderer = null;
  movesBadgeEl = null;
  movesValueEl = null;
  objectiveBarEl = null;
  theoremStripEl = null;
  targetQueueEl = null;
  sumBarEl = null;
  swapBtnEl = null;
  muteBtnEl = null;
  modalHostEl = null;
}

function navigate(screen: Screen): void {
  if (currentScreen === 'play' && screen !== 'play') {
    teardownPlay();
  }
  currentScreen = screen;
  resetConfirmArmed = false;

  if (screen === 'home') {
    setTheme('cyan');
    renderHome();
  } else if (screen === 'levels') {
    setTheme('cyan');
    renderLevels();
  } else if (screen === 'settings') {
    setTheme('violet');
    renderSettings();
  }
}

function startJourneyLevel(levelId: number, showIntro = true): void {
  const level = getLevelById(levelId);
  if (!level) return;

  let grid: BoardGrid;
  let nextTileId: number;

  if (level.noRefill && level.seed !== undefined) {
    const icePositions = (level.obstacles ?? [])
      .filter((o) => o.type === 'ice')
      .map((o) => ({ col: o.col, row: o.row }));
    const created = createSolvableClearBoard(level.gridSize, level.seed, level.rule, icePositions);
    grid = created.grid;
    nextTileId = created.nextTileId;
  } else {
    const created = createBoard(
      level.gridSize,
      level.difficulty,
      level.rule,
      level.operatorConfig,
      level.obstacles ?? [],
      Math.random,
      1,
      level.countdownSpawns ?? [],
    );
    grid = created.grid;
    nextTileId = created.nextTileId;
  }

  const goldenCells = new Set<string>(
    (level.goldenCells ?? []).map((p) => posKey(p.col, p.row)),
  );

  session = {
    mode: 'journey',
    endlessTheorem: 'target_queue',
    level,
    grid,
    nextTileId,
    selection: createEmptySelection(),
    pointerPos: null,
    movesLeft: level.moves,
    movesMade: 0,
    score: 0,
    colorsCleared: {},
    goldenCells,
    goldenCleared: 0,
    goldenTotal: goldenCells.size,
    keysCollected: 0,
    targetQueue: [10],
    swapCharges: level.initialSwaps,
    swapProgress: 0,
    swapMode: false,
    swapFirstPick: null,
    status: 'playing',
    paused: false,
    showTheoremModal: showIntro,
    isNewBest: false,
    earnedStars: 0,
    movesBonus: 0,
    lostReason: 'moves',
    lastValidKey: '',
    lastInvalidDivKey: '',
    tempErrorText: null,
  };

  setTheme(level.theme);
  enterPlayScreen();
}

function startEndlessMode(theoremId: EndlessTheoremId, showIntro = true): void {
  const initialRule: NumberTheoryRule =
    theoremId === 'fibonacci'
      ? { kind: 'fibonacci', minVal: 8 }
      : theoremId === 'squares'
        ? { kind: 'squares', minVal: 9 }
        : theoremId === 'primes'
          ? { kind: 'primes', minVal: 11 }
          : { kind: 'multiples', base: 10 };

  const { grid, nextTileId } = createBoard(
    ENDLESS_GRID_SIZE,
    'easy',
    initialRule,
    ENDLESS_OPERATOR_CONFIG,
  );

  let targetQueue: number[] = [10];
  if (theoremId === 'target_queue') {
    const t1 = pickEndlessTarget(grid);
    const t2 = pickEndlessTarget(grid, t1);
    const t3 = pickEndlessTarget(grid, t2);
    targetQueue = [t1, t2, t3];
  }

  session = {
    mode: 'endless',
    endlessTheorem: theoremId,
    level: null,
    grid,
    nextTileId,
    selection: createEmptySelection(),
    pointerPos: null,
    movesLeft: ENDLESS_START_MOVES,
    movesMade: 0,
    score: 0,
    colorsCleared: {},
    goldenCells: new Set<string>(),
    goldenCleared: 0,
    goldenTotal: 0,
    keysCollected: 0,
    targetQueue,
    swapCharges: ENDLESS_START_SWAPS,
    swapProgress: 0,
    swapMode: false,
    swapFirstPick: null,
    status: 'playing',
    paused: false,
    showTheoremModal: showIntro,
    isNewBest: false,
    earnedStars: 0,
    movesBonus: 0,
    lostReason: 'moves',
    lastValidKey: '',
    lastInvalidDivKey: '',
    tempErrorText: null,
  };

  setTheme(getSessionTheme(session));
  enterPlayScreen();
}

function renderHome(): void {
  if (!appRoot) return;

  const screen = document.createElement('main');
  screen.className = 'screen';

  const endlessChips = ENDLESS_OPTIONS.map(
    (opt) => `
      <button
        type="button"
        class="endless-chip ${selectedEndlessTheorem === opt.id ? 'endless-chip--active' : ''}"
        data-endless-theorem="${opt.id}"
      >
        <div>${opt.label}</div>
        <div style="font-size:0.7rem;opacity:0.75;margin-top:2px">${opt.sub}</div>
      </button>
    `,
  ).join('');

  screen.innerHTML = `
    <div class="home-hero">
      <div class="brand-mark" aria-hidden="true">∑</div>
      <h1 class="title">Number Swap</h1>
      <p class="subtitle">Master 4 Number Theory chapters with progressive <strong>+ − × ÷</strong> operators.</p>
    </div>

    <div class="stats">
      <span class="stat-pill">Stars: <strong>${progress.totalStars}/${LEVELS.length * 3}</strong></span>
      <span class="stat-pill">Endless Best: <strong>${progress.endlessHighScore}</strong></span>
    </div>

    <div class="cta-stack">
      <button type="button" class="btn btn-primary" data-action="journey">Play Journey (4 Chapters)</button>
      <div class="endless-picker" role="group" aria-label="Endless Theorem">
        ${endlessChips}
      </div>
      <button type="button" class="btn btn-secondary" data-action="endless">Play Endless</button>
      <button type="button" class="btn btn-ghost" data-action="settings">Settings</button>
    </div>

    <div class="hint-card">
      <strong>V3 Rules:</strong> Addition (<strong>+</strong>) is default. Special tiles carry
      <strong>−</strong>, <strong>×</strong>, or exact integer <strong>÷</strong> (20–30% max).
      Expressions evaluate <strong>left-to-right</strong>!
    </div>
  `;

  screen.querySelectorAll<HTMLButtonElement>('[data-endless-theorem]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.endlessTheorem as EndlessTheoremId | undefined;
      if (!id) return;
      selectedEndlessTheorem = id;
      sfx.playPing();
      renderHome();
    });
  });

  screen.querySelector('[data-action="journey"]')?.addEventListener('click', () => {
    sfx.playPing();
    navigate('levels');
  });
  screen.querySelector('[data-action="endless"]')?.addEventListener('click', () => {
    sfx.playPing();
    startEndlessMode(selectedEndlessTheorem);
  });
  screen.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
    sfx.playPing();
    navigate('settings');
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
  list.setAttribute('aria-label', 'Journey Chapters and Levels');

  for (const chapter of CHAPTERS) {
    const section = document.createElement('div');
    section.className = 'chapter-section';

    const header = document.createElement('div');
    header.className = `chapter-header chapter-header--${chapter.theme}`;
    header.innerHTML = `
      <div class="chapter-title-row">
        <span class="chapter-title">Chapter ${chapter.id} · ${chapter.title}</span>
        <span class="chapter-preview">${chapter.rulePreview}</span>
      </div>
      <span class="chapter-sub">${chapter.subtitle}</span>
    `;
    section.append(header);

    for (const level of getLevelsByChapter(chapter.id)) {
      const unlocked = isLevelUnlocked(progress, level.id);
      const stars = progress.levelStars[level.id] ?? 0;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = unlocked ? 'level-card' : 'level-card level-card--locked';
      card.disabled = !unlocked;
      card.dataset.levelId = String(level.id);

      const meta = document.createElement('div');
      meta.className = 'level-meta';

      const nameRow = document.createElement('div');
      nameRow.className = 'level-name-row';

      const name = document.createElement('span');
      name.className = 'level-name';
      name.textContent = `${level.id}. ${level.name}`;
      nameRow.append(name);

      if (level.tag) {
        const tag = document.createElement('span');
        tag.className = `level-tag level-tag--${level.tag}`;
        tag.textContent = level.tag;
        nameRow.append(tag);
      }

      const opChip = document.createElement('span');
      opChip.className = 'op-chip';
      opChip.textContent = formatOperatorsLabel(level.operatorConfig);
      nameRow.append(opChip);

      const objective = document.createElement('div');
      objective.className = 'level-objective';
      objective.textContent = `${formatObjectiveText(level.objective)} · ${level.moves} moves · ${level.gridSize}×${level.gridSize}`;

      meta.append(nameRow, objective);

      const badge = document.createElement('div');
      badge.className = 'level-badge';
      badge.textContent = unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : 'Locked';

      card.append(meta, badge);
      card.addEventListener('click', () => {
        sfx.playPing();
        startJourneyLevel(level.id);
      });

      section.append(card);
    }

    list.append(section);
  }

  screen.append(topBar, list);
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

  const volRow = document.createElement('div');
  volRow.className = 'settings-row';
  const volLabel = document.createElement('strong');
  volLabel.textContent = 'Master Volume';
  const volValue = document.createElement('span');
  volValue.style.color = 'var(--text-muted)';
  volValue.textContent = `${Math.round(progress.masterVolume * 100)}%`;
  volRow.append(volLabel, volValue);

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.className = 'slider';
  slider.min = '0';
  slider.max = '100';
  slider.step = '5';
  slider.value = String(Math.round(progress.masterVolume * 100));
  slider.setAttribute('aria-label', 'Master Volume');

  slider.addEventListener('input', () => {
    const vol = Number(slider.value) / 100;
    progress = { ...progress, masterVolume: vol };
    sfx.setVolume(vol);
    volValue.textContent = `${Math.round(vol * 100)}%`;
  });
  slider.addEventListener('change', () => {
    saveProgress(progress);
    sfx.playPing();
  });

  const hapticNote = document.createElement('p');
  hapticNote.style.margin = '4px 0 0';
  hapticNote.style.fontSize = '0.82rem';
  hapticNote.style.color = 'var(--text-muted)';
  hapticNote.textContent = 'Haptic vibrations trigger automatically on supported mobile devices.';

  card.append(volRow, slider, hapticNote);

  const dangerCard = document.createElement('div');
  dangerCard.className = 'settings-card';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-danger';
  resetBtn.textContent = 'Reset All Progress';

  resetBtn.addEventListener('click', () => {
    if (!resetConfirmArmed) {
      resetConfirmArmed = true;
      resetBtn.textContent = 'Tap again to confirm reset';
      return;
    }
    progress = resetProgress();
    sfx.setVolume(progress.masterVolume);
    showToast('Progress reset');
    renderSettings();
  });

  dangerCard.append(resetBtn);

  screen.append(topBar, card, dangerCard);
  appRoot.replaceChildren(screen);
}

function enterPlayScreen(): void {
  if (!appRoot || !session) return;
  teardownPlay();
  currentScreen = 'play';

  const activeSession = session;
  const screen = document.createElement('main');
  screen.className = 'screen play-screen';

  // Top HUD row
  const hudRow = document.createElement('div');
  hudRow.className = 'hud-row';

  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'btn btn-ghost btn-sm';
  pauseBtn.textContent = '☰ Pause';
  pauseBtn.addEventListener('click', () => togglePause(true));

  const titleWrap = document.createElement('div');
  titleWrap.className = 'hud-title';
  const label = document.createElement('span');
  label.className = 'hud-label';
  label.textContent =
    activeSession.mode === 'journey' && activeSession.level
      ? `Ch ${activeSession.level.chapterId} · Level ${activeSession.level.id}`
      : 'Endless';
  const name = document.createElement('span');
  name.className = 'hud-name';
  name.textContent =
    activeSession.mode === 'journey' && activeSession.level
      ? activeSession.level.name
      : ENDLESS_OPTIONS.find((o) => o.id === activeSession.endlessTheorem)?.label ?? 'Target Queue';
  titleWrap.append(label, name);

  movesBadgeEl = document.createElement('div');
  movesBadgeEl.className = 'moves-badge';
  movesValueEl = document.createElement('span');
  movesValueEl.className = 'moves-badge__value';
  const movesLbl = document.createElement('span');
  movesLbl.className = 'moves-badge__label';
  movesLbl.textContent = 'Moves';
  movesBadgeEl.append(movesValueEl, movesLbl);

  hudRow.append(pauseBtn, titleWrap, movesBadgeEl);

  // Objective progress bar
  objectiveBarEl = document.createElement('div');
  objectiveBarEl.className = 'objective-bar';

  // Theorem rule pill + operator chip + info button
  theoremStripEl = document.createElement('div');
  theoremStripEl.className = 'theorem-strip';
  const theoremText = document.createElement('span');
  theoremText.className = 'theorem-strip__text';
  const theoremOps = document.createElement('span');
  theoremOps.className = 'theorem-strip__ops';
  const infoBtn = document.createElement('button');
  infoBtn.type = 'button';
  infoBtn.className = 'info-btn';
  infoBtn.textContent = 'ℹ';
  infoBtn.setAttribute('aria-label', 'Theorem Info');
  infoBtn.addEventListener('click', () => {
    if (!session || session.status !== 'playing') return;
    session.showTheoremModal = true;
    renderModal();
  });
  theoremStripEl.append(theoremText, theoremOps, infoBtn);

  // Endless Target Queue strip (only for target_queue Endless variant)
  targetQueueEl = document.createElement('div');
  targetQueueEl.className = 'target-queue';
  if (!(activeSession.mode === 'endless' && activeSession.endlessTheorem === 'target_queue')) {
    targetQueueEl.style.display = 'none';
  }

  // Live sequential equation Sum Bar
  sumBarEl = document.createElement('div');
  sumBarEl.className = 'sum-bar';

  // Responsive canvas area
  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', 'Number Swap Game Board');
  canvasWrap.append(canvas);

  // Bottom action bar
  const actionBar = document.createElement('div');
  actionBar.className = 'action-bar';

  swapBtnEl = document.createElement('button');
  swapBtnEl.type = 'button';
  swapBtnEl.className = 'action-btn';
  swapBtnEl.addEventListener('click', handleSwapToggle);

  const restartBtn = document.createElement('button');
  restartBtn.type = 'button';
  restartBtn.className = 'action-btn';
  restartBtn.textContent = '↻ Restart';
  restartBtn.addEventListener('click', () => restartCurrentSession());

  muteBtnEl = document.createElement('button');
  muteBtnEl.type = 'button';
  muteBtnEl.className = 'action-btn';
  muteBtnEl.addEventListener('click', handleMuteToggle);

  actionBar.append(swapBtnEl, restartBtn, muteBtnEl);

  modalHostEl = document.createElement('div');

  screen.append(
    hudRow,
    objectiveBarEl,
    theoremStripEl,
    targetQueueEl,
    sumBarEl,
    canvasWrap,
    actionBar,
    modalHostEl,
  );
  appRoot.replaceChildren(screen);

  // Initialize Canvas Renderer
  renderer = new BoardRenderer(canvas);
  const gridSize = activeSession.grid.length;
  const computeBoardSize = (): number => {
    const wrapW = canvasWrap.clientWidth || 360;
    const isQueue = activeSession.mode === 'endless' && activeSession.endlessTheorem === 'target_queue';
    const extraOffset = isQueue ? 355 : 315;
    const availH = Math.max(250, window.innerHeight - extraOffset);
    return Math.min(wrapW, availH, 440);
  };
  renderer.resize(computeBoardSize(), gridSize);
  renderer.syncBoard(activeSession.grid);

  resizeObserver = new ResizeObserver(() => {
    if (!renderer || !session) return;
    renderer.resize(computeBoardSize(), session.grid.length);
  });
  resizeObserver.observe(canvasWrap);

  // Initialize Unified Pointer Controller
  pointerController = new PointerController(canvas, {
    screenToGrid: (cx, cy, forgiving) => renderer?.screenToGrid(cx, cy, forgiving) ?? null,
    clientToCanvas: (cx, cy) => renderer?.clientToCanvas(cx, cy) ?? { x: 0, y: 0 },
    isInteractionAllowed: () =>
      session !== null && session.status === 'playing' && !session.paused && !session.showTheoremModal,
    isSwapMode: () => session !== null && session.swapMode,
    canPickSwapTile: (pos) => session !== null && isSwappableTile(getTile(session.grid, pos)),
    onSwapInvalidPick: () => {
      sfx.playInvalid();
      renderer?.triggerShake(2.5, 0.12);
      showToast('Cannot swap stone or empty slot');
    },
    onDragStart: (pos, pointerPos) => handleDragStep(pos, pointerPos),
    onDragMove: (pos, pointerPos) => handleDragMove(pos, pointerPos),
    onDragEnd: () => handleDragEnd(),
    onSwapPickChange: (firstPick) => {
      if (!session) return;
      session.swapFirstPick = firstPick;
      if (firstPick) {
        sfx.playSelectStep(0);
      }
      updateHud();
    },
    onSwapAttempt: (a, b) => handleSwapAttempt(a, b),
  });

  updateHud();
  renderModal();
  lastFrameTime = performance.now();
  rafId = requestAnimationFrame(gameLoop);
}

function gameLoop(now: number): void {
  const dt = Math.max(0, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (session && renderer) {
    const ribbon = getRibbonStyle(session);
    renderer.render(dt, {
      grid: session.grid,
      selection: session.selection,
      pointerPos: session.pointerPos,
      ribbonColor: ribbon.color,
      ribbonGlow: ribbon.glow,
      swapMode: session.swapMode,
      swapFirstPick: session.swapFirstPick,
      goldenCells: session.goldenCells,
      theme: getSessionTheme(session),
    });
  }

  rafId = requestAnimationFrame(gameLoop);
}

function handleDragStep(pos: GridPos, pointerPos: { x: number; y: number }): void {
  if (!session) return;
  const tile = getTile(session.grid, pos);
  if (!isSelectableTile(tile)) return;

  session.pointerPos = pointerPos;

  // Reject non-integer division steps immediately with clear equation feedback.
  if (session.selection.path.length >= 1 && !session.selection.isLoop && tile.operator === '/') {
    const lastPos = session.selection.path[session.selection.path.length - 1];
    const prevPos =
      session.selection.path.length >= 2
        ? session.selection.path[session.selection.path.length - 2]
        : undefined;
    const isBacktracking =
      prevPos !== undefined && prevPos.col === pos.col && prevPos.row === pos.row;
    const alreadyInPath = session.selection.path.some((p) => p.col === pos.col && p.row === pos.row);
    const isAdjacent =
      lastPos !== undefined && Math.abs(lastPos.col - pos.col) + Math.abs(lastPos.row - pos.row) === 1;

    if (!isBacktracking && !alreadyInPath && isAdjacent) {
      const currentEval = evaluateOperands(getSelectionOperands(session));
      const divCheck = applyOperator(currentEval.result, '/', tile.value);
      if (!divCheck.validExpression) {
        const divKey = `${session.selection.path.length}:${pos.col},${pos.row}`;
        if (session.lastInvalidDivKey !== divKey) {
          session.lastInvalidDivKey = divKey;
          sfx.playInvalid();
          flashSumBarError(`Cannot divide ${currentEval.result} ÷ ${tile.value}`);
        }
        return;
      }
    }
  }

  const { next, action } = stepSelection(session.selection, pos);
  if (action === 'noop') return;

  session.selection = next;
  session.tempErrorText = null;
  session.lastInvalidDivKey = '';
  const operands = getSelectionOperands(session);
  const info = classifyMove(operands, session.selection.isLoop, getActiveRule(session));

  if (action === 'backtrack' || action === 'unclose_loop') {
    sfx.playBacktrack();
  } else {
    sfx.playSelectStep(Math.max(0, session.selection.path.length - 1));
  }

  const validKey = info.valid ? `${info.tier}:${info.sum}` : '';
  if (info.valid && validKey !== session.lastValidKey) {
    sfx.playSumReady(info.tier === 'loop_burst');
  }
  session.lastValidKey = validKey;

  updateSumBar();
}

function handleDragMove(pos: GridPos | null, pointerPos: { x: number; y: number }): void {
  if (!session) return;
  session.pointerPos = pointerPos;
  if (!pos) return;
  handleDragStep(pos, pointerPos);
}

function handleDragEnd(): void {
  if (!session || !renderer) return;
  const current = session;
  const selectionLength = current.selection.path.length;
  const hadSelection = selectionLength > 0;
  current.pointerPos = null;
  current.lastValidKey = '';
  current.lastInvalidDivKey = '';

  if (!hadSelection) return;

  const isEndless = current.mode === 'endless';
  const endlessCfg = isEndless
    ? getEndlessDifficulty(current.score)
    : { difficulty: getSessionDifficulty(current), spawnIceChance: 0 };
  const activeRule = getActiveRule(current);
  const operatorConfig = getActiveOperatorConfig(current);
  const nextMoveNumber = current.movesMade + 1;
  const spawnCountdownTurns =
    isEndless && nextMoveNumber % ENDLESS_COUNTDOWN_INTERVAL === 0
      ? ENDLESS_COUNTDOWN_TURNS
      : undefined;

  const { resolution, nextTileId } = resolveMove(current.grid, current.selection, {
    difficulty: endlessCfg.difficulty,
    nextTileId: current.nextTileId,
    rule: activeRule,
    operatorConfig,
    noRefill: current.level?.noRefill ?? false,
    goldenCells: current.goldenCells,
    spawnIceChance: endlessCfg.spawnIceChance,
    ...(spawnCountdownTurns !== undefined ? { spawnCountdownTurns } : {}),
    ...(current.level ? { allowedSpecialPieces: current.level.allowedSpecialPieces } : {}),
  });

  current.selection = createEmptySelection();

  if (!resolution) {
    if (selectionLength >= 2) {
      sfx.playInvalid();
      renderer.triggerShake(2.5, 0.12);
    }
    updateSumBar();
    return;
  }

  current.nextTileId = nextTileId;
  current.movesMade++;
  current.score += resolution.totalScore;
  current.goldenCleared += resolution.clearedGoldenCells.length;
  current.keysCollected += resolution.collectedKeys.length;

  for (const [colorId, delta] of Object.entries(resolution.colorsClearedDelta)) {
    const key = colorId as TileColorId;
    current.colorsCleared[key] = (current.colorsCleared[key] ?? 0) + (delta ?? 0);
  }

  let shuffledForNextTarget = false;
  if (current.mode === 'endless') {
    current.movesLeft = Math.max(
      0,
      current.movesLeft - 1 + resolution.classification.endlessMoveBonus - resolution.countdownPenaltyMoves,
    );
    if (current.endlessTheorem === 'target_queue') {
      current.targetQueue.shift();
      const nextActiveTarget = current.targetQueue[0] ?? 10;
      const nextRule: NumberTheoryRule = { kind: 'multiples', base: nextActiveTarget };
      if (!hasValidMove(current.grid, nextRule)) {
        if (shuffleBoard(current.grid, nextRule, Math.random, 2)) {
          shuffledForNextTarget = true;
        }
      }
      const lastQueued = current.targetQueue[current.targetQueue.length - 1];
      current.targetQueue.push(pickEndlessTarget(current.grid, lastQueued));
      setTheme(getSessionTheme(current));
    }
  } else {
    current.movesLeft = Math.max(0, current.movesLeft - 1 - resolution.countdownPenaltyMoves);
  }

  // Swap charge accumulation.
  if (resolution.classification.swapChargeGain > 0 && current.swapCharges < MAX_SWAP_CHARGES) {
    current.swapProgress += resolution.classification.swapChargeGain;
    let gained = 0;
    while (current.swapProgress >= SWAP_PROGRESS_PER_CHARGE && current.swapCharges < MAX_SWAP_CHARGES) {
      current.swapProgress -= SWAP_PROGRESS_PER_CHARGE;
      current.swapCharges++;
      gained++;
    }
    if (gained > 0) {
      showToast(`+${gained} Swap Charge!`);
    }
  }

  // Audio & visual feedback.
  if (resolution.classification.tier) {
    sfx.playClear(resolution.classification.tier);
  }
  if (resolution.clearedGoldenCells.length > 0) {
    sfx.playGoldenClear();
  }
  if (resolution.collectedKeys.length > 0) {
    sfx.playKeyCollect();
    showToast(`Key Collected! (${current.keysCollected})`);
  }
  if (resolution.defusedCountdowns.length > 0) {
    sfx.playDefuse();
  }
  if (resolution.expiredCountdowns.length > 0) {
    sfx.playCountdownAlarm();
    showToast(`Bomb locked! -${resolution.countdownPenaltyMoves} moves`);
  }
  for (const wave of resolution.detonationWaves) {
    if (wave.type !== 'loop_burst') {
      sfx.playSpecialDetonate(wave.wave, Math.max(0, wave.wave - 1) * 0.1);
    }
  }
  if (resolution.didShuffle || shuffledForNextTarget) {
    sfx.playShuffle();
    showToast('Board Shuffled!');
  }

  renderer.triggerMoveEffects(resolution);
  renderer.syncBoard(current.grid, resolution.falls);

  checkSessionEnd(current, resolution.noValidMovesLeft);
  updateHud();
}

function handleSwapToggle(): void {
  if (!session || session.status !== 'playing' || session.paused || session.showTheoremModal) return;
  if (!session.swapMode && session.swapCharges <= 0) {
    showToast('No swap charges left');
    return;
  }
  session.swapMode = !session.swapMode;
  session.swapFirstPick = null;
  pointerController?.reset();
  sfx.playPing();
  updateHud();
}

function handleSwapAttempt(a: GridPos, b: GridPos): void {
  if (!session || !renderer) return;
  const tileA = getTile(session.grid, a);
  const tileB = getTile(session.grid, b);

  if (!tileA || !tileB || !executeTacticalSwap(session.grid, a, b)) {
    sfx.playInvalid();
    renderer.triggerShake(2.5, 0.12);
    showToast('Cannot swap stone or empty slot');
    return;
  }

  session.swapCharges = Math.max(0, session.swapCharges - 1);
  session.swapMode = false;
  session.swapFirstPick = null;

  sfx.playSwap();
  renderer.animateSwap(tileA, tileB);

  const keyResult = collectKeysAfterSwap(session.grid, {
    difficulty: getSessionDifficulty(session),
    nextTileId: session.nextTileId,
    operatorConfig: getActiveOperatorConfig(session),
    noRefill: session.level?.noRefill ?? false,
  });
  if (keyResult.collectedPositions.length > 0) {
    session.nextTileId = keyResult.nextTileId;
    session.keysCollected += keyResult.collectedPositions.length;
    session.score += keyResult.collectedPositions.length * 40;
    sfx.playKeyCollect();
    showToast(`Key Collected! (${session.keysCollected})`);
    renderer.syncBoard(session.grid, keyResult.falls);
    checkSessionEnd(session, false);
  }

  if (session.status === 'playing' && session.level?.noRefill && session.swapCharges === 0) {
    const noMoves =
      countRemainingNumberTiles(session.grid) > 0 &&
      !hasValidMove(session.grid, getActiveRule(session));
    if (noMoves) {
      checkSessionEnd(session, true);
    }
  }

  updateHud();
}

function handleMuteToggle(): void {
  const nextVol = progress.masterVolume > 0 ? 0 : 0.8;
  progress = { ...progress, masterVolume: nextVol };
  sfx.setVolume(nextVol);
  saveProgress(progress);
  if (nextVol > 0) {
    sfx.playPing();
  }
  updateHud();
}

function checkSessionEnd(s: GameSession, noValidMovesLeft: boolean): void {
  if (s.mode === 'journey' && s.level) {
    const remainingTiles = countRemainingNumberTiles(s.grid);
    const won = isObjectiveComplete(s.level.objective, {
      score: s.score,
      colorsCleared: s.colorsCleared,
      goldenCleared: s.goldenCleared,
      keysCollected: s.keysCollected,
      remainingTiles,
    });

    if (won) {
      s.status = 'won';
      s.movesBonus = s.movesLeft * MOVES_BONUS_PER_MOVE;
      const finalScore = calculateFinalLevelScore(s.score, s.movesLeft);
      s.earnedStars = calculateStars(finalScore, s.level.starThresholds);
      s.isNewBest = finalScore > progress.highestScore;
      progress = applyLevelCompletion(progress, s.level, finalScore, finalScore);
      saveProgress(progress);
      sfx.playWin();
      renderer?.triggerVictoryConfetti();
      renderModal();
      return;
    }

    if (noValidMovesLeft && s.level.noRefill) {
      if (s.swapCharges > 0) {
        showToast('No moves left — use Swap or Restart!');
      } else {
        s.status = 'lost';
        s.lostReason = 'stuck';
        sfx.playLose();
        renderModal();
        return;
      }
    }

    if (s.movesLeft <= 0) {
      s.status = 'lost';
      s.lostReason = 'moves';
      sfx.playLose();
      renderModal();
    }
    return;
  }

  if (s.movesLeft <= 0) {
    s.status = 'lost';
    s.lostReason = 'moves';
    s.isNewBest = s.score > progress.endlessHighScore;
    progress = applyEndlessScore(progress, s.score);
    saveProgress(progress);
    sfx.playLose();
    renderModal();
  }
}

function togglePause(pause: boolean): void {
  if (!session || session.status !== 'playing') return;
  session.paused = pause;
  if (pause) {
    session.selection = createEmptySelection();
    session.pointerPos = null;
    pointerController?.reset();
  }
  renderModal();
}

function restartCurrentSession(): void {
  if (!session) return;
  sfx.playPing();
  if (session.mode === 'journey' && session.level) {
    startJourneyLevel(session.level.id, false);
  } else {
    startEndlessMode(session.endlessTheorem, false);
  }
}

function updateHud(): void {
  if (!session) return;
  const s = session;
  const activeRule = getActiveRule(s);
  const meta = getRuleMetadata(activeRule);

  if (movesValueEl && movesBadgeEl) {
    movesValueEl.textContent = String(s.movesLeft);
    movesBadgeEl.classList.toggle('moves-badge--low', s.movesLeft <= 3);
  }

  if (theoremStripEl) {
    const textEl = theoremStripEl.querySelector('.theorem-strip__text');
    const opsEl = theoremStripEl.querySelector('.theorem-strip__ops');
    if (textEl) {
      textEl.textContent = meta.hudPill;
    }
    if (opsEl) {
      opsEl.textContent = formatOperatorsLabel(getActiveOperatorConfig(s));
    }
  }

  if (targetQueueEl && s.mode === 'endless' && s.endlessTheorem === 'target_queue') {
    const [cur = 10, next = 10, after = 10] = s.targetQueue;
    targetQueueEl.innerHTML = `
      <span class="target-queue__label">Target</span>
      <span class="target-chip target-chip--active">${cur}</span>
      <span>→</span>
      <span class="target-chip">${next}</span>
      <span>→</span>
      <span class="target-chip">${after}</span>
    `;
  }

  if (objectiveBarEl) {
    if (s.mode === 'endless' || !s.level) {
      const nextBest = Math.max(progress.endlessHighScore, s.score);
      objectiveBarEl.innerHTML = `
        <div class="objective-items">
          <span>Score: <strong>${s.score}</strong></span>
        </div>
        <span class="score-pill">Best: <strong>${nextBest}</strong></span>
      `;
    } else {
      const obj = s.level.objective;
      if (obj.type === 'score') {
        const pct = Math.min(100, Math.round((s.score / obj.targetScore) * 100));
        objectiveBarEl.innerHTML = `
          <span class="score-pill">Score: <strong>${s.score} / ${obj.targetScore}</strong></span>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        `;
      } else if (obj.type === 'clear_golden') {
        const pct = Math.min(100, Math.round((s.goldenCleared / obj.targetCount) * 100));
        objectiveBarEl.innerHTML = `
          <div class="objective-items">
            <span class="objective-chip">
              <span class="color-dot" style="background:#fbbf24"></span>
              Golden: <strong>${s.goldenCleared}/${obj.targetCount}</strong>
            </span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="score-pill"><strong>${s.score}</strong> pts</span>
        `;
      } else if (obj.type === 'drop_keys') {
        const pct = Math.min(100, Math.round((s.keysCollected / obj.targetCount) * 100));
        objectiveBarEl.innerHTML = `
          <div class="objective-items">
            <span class="objective-chip">
              <span class="color-dot" style="background:#fde047"></span>
              Keys: <strong>${s.keysCollected}/${obj.targetCount}</strong>
            </span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="score-pill"><strong>${s.score}</strong> pts</span>
        `;
      } else if (obj.type === 'clear_board') {
        const total = s.level.gridSize * s.level.gridSize;
        const left = countRemainingNumberTiles(s.grid);
        const pct = Math.min(100, Math.round(((total - left) / total) * 100));
        objectiveBarEl.innerHTML = `
          <div class="objective-items">
            <span class="objective-chip">
              <span class="color-dot" style="background:#34d399"></span>
              Tiles Left: <strong>${left}</strong>
            </span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="score-pill"><strong>${s.score}</strong> pts</span>
        `;
      } else if (obj.type === 'clear_color') {
        const cm = COLOR_META[obj.colorId];
        const count = s.colorsCleared[obj.colorId] ?? 0;
        const pct = Math.min(100, Math.round((count / obj.targetCount) * 100));
        objectiveBarEl.innerHTML = `
          <div class="objective-items">
            <span class="objective-chip">
              <span class="color-dot" style="background:${cm.fill}"></span>
              ${cm.label}: <strong>${Math.min(count, obj.targetCount)}/${obj.targetCount}</strong>
            </span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="score-pill"><strong>${s.score}</strong> pts</span>
        `;
      } else {
        const chips = obj.targets
          .map((target) => {
            const cm = COLOR_META[target.colorId];
            const count = s.colorsCleared[target.colorId] ?? 0;
            return `
              <span class="objective-chip">
                <span class="color-dot" style="background:${cm.fill}"></span>
                ${cm.label}: <strong>${Math.min(count, target.targetCount)}/${target.targetCount}</strong>
              </span>
            `;
          })
          .join('');
        objectiveBarEl.innerHTML = `
          <div class="objective-items">${chips}</div>
          <span class="score-pill"><strong>${s.score}</strong> pts</span>
        `;
      }
    }
  }

  if (swapBtnEl) {
    swapBtnEl.classList.toggle('action-btn--active', s.swapMode);
    swapBtnEl.disabled = s.status !== 'playing' || (!s.swapMode && s.swapCharges <= 0);
    swapBtnEl.innerHTML = s.swapMode
      ? `Cancel Swap`
      : `⇄ Swap <span class="swap-count">${s.swapCharges}</span>`;
  }

  if (muteBtnEl) {
    muteBtnEl.textContent = progress.masterVolume > 0 ? '🔊 SFX' : '🔇 Muted';
  }

  updateSumBar();
}

function updateSumBar(): void {
  if (!sumBarEl || !session) return;
  const s = session;
  const activeRule = getActiveRule(s);
  const meta = getRuleMetadata(activeRule);

  sumBarEl.className = 'sum-bar';

  if (s.tempErrorText) {
    sumBarEl.classList.add('sum-bar--error');
    sumBarEl.innerHTML = `
      <span>${s.tempErrorText}</span>
      <span class="sum-badge">EXACT ÷</span>
    `;
    return;
  }

  if (s.swapMode) {
    sumBarEl.classList.add('sum-bar--swap');
    sumBarEl.innerHTML = `
      <span>${s.swapFirstPick ? 'Tap an adjacent tile to swap' : 'Tap 2 adjacent tiles to swap'}</span>
      <span class="sum-badge">SWAP</span>
    `;
    return;
  }

  if (s.selection.path.length === 0) {
    sumBarEl.innerHTML = `
      <span style="color:var(--text-muted)">Drag digits to match <strong>${meta.shortLabel}</strong></span>
      <span class="sum-badge">READY</span>
    `;
    return;
  }

  const operands = getSelectionOperands(s);
  const info = classifyMove(operands, s.selection.isLoop, activeRule);
  const eq = formatEquation(operands);

  if (!info.valid) {
    const nextTarget = getNextTargetForRule(info.sum, activeRule);
    sumBarEl.innerHTML = `
      <span><strong>${eq}</strong></span>
      <span class="sum-badge">NEXT: ${nextTarget}</span>
    `;
    return;
  }

  const canSpawnSpecial =
    !(s.level?.noRefill ?? false) &&
    info.spawnSpecial !== undefined &&
    (!s.level || s.level.allowedSpecialPieces.includes(info.spawnSpecial));

  let badgeText = `${meta.shortLabel} ${info.sum}`;
  if (info.tier === 'loop_burst') {
    sumBarEl.classList.add('sum-bar--loop');
    badgeText = 'LOOP BURST · 3×';
  } else if (info.tier === 'overdrive') {
    sumBarEl.classList.add('sum-bar--gold');
    badgeText = canSpawnSpecial ? 'BOMB · 3×' : 'OVERDRIVE · 3×';
  } else if (info.tier === 'double_ten') {
    sumBarEl.classList.add('sum-bar--gold');
    badgeText = canSpawnSpecial ? 'LINE CLEAR · 2×' : 'SURGE · 2×';
  } else if (info.tier === 'precision') {
    sumBarEl.classList.add('sum-bar--ready');
    badgeText = `${meta.shortLabel} ${info.sum} · 1.5×`;
  } else {
    sumBarEl.classList.add('sum-bar--ready');
    badgeText = `${meta.shortLabel} ${info.sum} · 1×`;
  }

  sumBarEl.innerHTML = `
    <span><strong>${eq}</strong></span>
    <span class="sum-badge">${badgeText}</span>
  `;
}

function renderTheoremModalContent(s: GameSession): string {
  const rule = getActiveRule(s);
  const meta = getRuleMetadata(rule);
  const opCfg = getActiveOperatorConfig(s);
  const chapter = s.level ? getChapterById(s.level.chapterId) : undefined;
  const eyebrow = chapter
    ? `Chapter ${chapter.id} · ${chapter.title}`
    : 'Endless Mode';
  const objLine = s.level
    ? `Objective: <strong>${formatObjectiveText(s.level.objective)}</strong> · ${s.level.moves} moves`
    : `Move Bank: <strong>${ENDLESS_START_MOVES} moves</strong> (2× target refunds +1, 3× refunds +2)`;

  const pills = meta.sequencePreview.map((p) => `<span class="theorem-pill">${p}</span>`).join('');
  const ops = opCfg.allowed
    .map((op) => {
      if (op === '-') return `<span class="op-badge op-badge--minus">− Subtract</span>`;
      if (op === '*') return `<span class="op-badge op-badge--mul">× Multiply</span>`;
      if (op === '/') return `<span class="op-badge op-badge--div">÷ Exact Div</span>`;
      return `<span class="op-badge">+ Add (default)</span>`;
    })
    .join('');

  const divNote = opCfg.allowed.includes('/')
    ? '<p class="modal-stat" style="font-size:0.78rem">÷ only accepts clean integer division (no remainders).</p>'
    : '';

  return `
    <span class="hud-label">${eyebrow}</span>
    <h2 class="modal-title">${meta.title}</h2>
    <p class="modal-stat">${meta.summary}</p>
    <div class="theorem-card-pills">${pills}</div>
    <div class="theorem-example">Ex: ${meta.exampleEquation}</div>
    <div class="theorem-ops-row">${ops}</div>
    ${divNote}
    <p class="modal-stat">${objLine}</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-primary" data-action="start-theorem">Start</button>
    </div>
  `;
}

function renderModal(): void {
  if (!modalHostEl || !session) return;
  const s = session;

  if (!s.paused && !s.showTheoremModal && s.status === 'playing') {
    modalHostEl.replaceChildren();
    return;
  }

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const card = document.createElement('div');
  card.className = 'modal-card';

  if (s.showTheoremModal && s.status === 'playing' && !s.paused) {
    card.innerHTML = renderTheoremModalContent(s);
    card.querySelector('[data-action="start-theorem"]')?.addEventListener('click', () => {
      sfx.playPing();
      s.showTheoremModal = false;
      renderModal();
    });
  } else if (s.paused) {
    card.innerHTML = `
      <h2 class="modal-title">Paused</h2>
      <p class="modal-stat">Score: <strong>${s.score}</strong> · Moves left: <strong>${s.movesLeft}</strong></p>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary" data-action="resume">Resume</button>
        <button type="button" class="btn btn-secondary" data-action="restart">Restart</button>
        <button type="button" class="btn btn-ghost" data-action="exit">${s.mode === 'journey' ? 'Levels' : 'Home'}</button>
      </div>
    `;
    card.querySelector('[data-action="resume"]')?.addEventListener('click', () => togglePause(false));
    card.querySelector('[data-action="restart"]')?.addEventListener('click', () => restartCurrentSession());
    card.querySelector('[data-action="exit"]')?.addEventListener('click', () => {
      navigate(s.mode === 'journey' ? 'levels' : 'home');
    });
  } else if (s.status === 'won' && s.level) {
    const nextLevel = getLevelById(s.level.id + 1);
    const finalScore = calculateFinalLevelScore(s.score, s.movesLeft);
    const bonusText = s.movesBonus > 0 ? ` (+${s.movesBonus} moves bonus)` : '';
    card.innerHTML = `
      <h2 class="modal-title">Level Complete!</h2>
      <div class="modal-stars" aria-label="${s.earnedStars} out of 3 stars">${'★'.repeat(s.earnedStars)}${'☆'.repeat(3 - s.earnedStars)}</div>
      ${s.isNewBest ? '<span class="new-best-badge">New High Score</span>' : ''}
      <p class="modal-stat">Score: <strong>${finalScore}</strong>${bonusText}</p>
      <div class="modal-actions">
        ${nextLevel ? '<button type="button" class="btn btn-primary" data-action="next">Next Level</button>' : ''}
        <button type="button" class="btn btn-secondary" data-action="replay">Play Again</button>
        <button type="button" class="btn btn-ghost" data-action="levels">Levels</button>
      </div>
    `;
    card.querySelector('[data-action="next"]')?.addEventListener('click', () => {
      if (nextLevel) {
        startJourneyLevel(nextLevel.id);
      }
    });
    card.querySelector('[data-action="replay"]')?.addEventListener('click', () => restartCurrentSession());
    card.querySelector('[data-action="levels"]')?.addEventListener('click', () => navigate('levels'));
  } else {
    const title =
      s.mode === 'endless'
        ? 'Run Over'
        : s.lostReason === 'stuck'
          ? 'Stuck — No Moves Left'
          : 'Out of Moves';
    card.innerHTML = `
      <h2 class="modal-title">${title}</h2>
      ${s.isNewBest ? '<span class="new-best-badge">New Best Score</span>' : ''}
      <p class="modal-stat">Final Score: <strong>${s.score}</strong></p>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary" data-action="retry">Retry</button>
        <button type="button" class="btn btn-ghost" data-action="home">${s.mode === 'journey' ? 'Levels' : 'Home'}</button>
      </div>
    `;
    card.querySelector('[data-action="retry"]')?.addEventListener('click', () => restartCurrentSession());
    card.querySelector('[data-action="home"]')?.addEventListener('click', () => {
      navigate(s.mode === 'journey' ? 'levels' : 'home');
    });
  }

  backdrop.append(card);
  modalHostEl.replaceChildren(backdrop);
}

// Start on Home screen.
navigate('home');
