import './style.css';
import { LEVELS } from './core/levels';
import { COLOR_META } from './core/palette';
import type { LevelObjective } from './core/types';
import { isLevelUnlocked, loadProgress } from './storage/progress';

function formatObjective(objective: LevelObjective): string {
  switch (objective.type) {
    case 'score':
      return `Score ${objective.targetScore}`;
    case 'clear_color':
      return `Clear ${objective.targetCount} ${COLOR_META[objective.colorId].label}`;
    case 'clear_multiple_colors':
      return objective.targets
        .map((target) => `${target.targetCount} ${COLOR_META[target.colorId].label}`)
        .join(' + ');
  }
}

function bootstrap(): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) {
    return;
  }

  const progress = loadProgress();

  const header = document.createElement('header');
  header.className = 'header';
  header.innerHTML = `
    <h1 class="title">Number Swap</h1>
    <p class="subtitle">Swipe straight lines of digits to sum multiples of 10.</p>
  `;

  const stats = document.createElement('div');
  stats.className = 'stats';
  stats.innerHTML = `
    <span class="stat-pill">Stars: <strong>${progress.totalStars}</strong></span>
    <span class="stat-pill">Best: <strong>${progress.highestScore}</strong></span>
    <span class="stat-pill">Completed: <strong>${progress.levelsCompleted}/${LEVELS.length}</strong></span>
  `;

  const list = document.createElement('section');
  list.className = 'levels-list';
  list.setAttribute('aria-label', 'Levels');

  for (const level of LEVELS) {
    const unlocked = isLevelUnlocked(progress, level.id);
    const stars = progress.levelStars[level.id] ?? 0;

    const card = document.createElement('article');
    card.className = unlocked ? 'level-card' : 'level-card level-card--locked';

    const meta = document.createElement('div');
    meta.className = 'level-meta';

    const name = document.createElement('div');
    name.className = 'level-name';
    name.textContent = `${level.id}. ${level.name}`;

    const objective = document.createElement('div');
    objective.className = 'level-objective';
    objective.textContent = `${formatObjective(level.objective)} · ${level.moves} moves · ${level.gridSize}×${level.gridSize}`;

    meta.append(name, objective);

    const badge = document.createElement('div');
    badge.className = 'level-badge';
    badge.textContent = unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : 'Locked';

    card.append(meta, badge);
    list.append(card);
  }

  const note = document.createElement('p');
  note.className = 'footer-note';
  note.textContent = 'Web PWA foundation ready — Phase 1 Canvas board mounts next.';

  app.replaceChildren(header, stats, list, note);
}

bootstrap();
