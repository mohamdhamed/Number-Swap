import type { BoardGrid, DetonationWave, MoveResolution, TileMoveAnimationMeta } from '../core/board';
import { COLOR_META } from '../core/palette';
import { getOperatorSymbol } from '../core/theorems';
import type { ChapterTheme, GridPos, SelectionState, Tile } from '../core/types';

interface VisualTile {
  id: number;
  col: number;
  row: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vy: number;
  delay: number;
  falling: boolean;
  scaleX: number;
  scaleY: number;
  vScaleX: number;
  vScaleY: number;
  swapTimer: number;
  swapFromX: number;
  swapFromY: number;
  pulsePhase: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  lineWidth: number;
}

interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  alpha: number;
  width: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RenderState {
  grid: BoardGrid;
  selection: SelectionState;
  pointerPos: { x: number; y: number } | null;
  ribbonColor: string;
  ribbonGlow: boolean;
  swapMode: boolean;
  swapFirstPick: GridPos | null;
  goldenCells: ReadonlySet<string>;
  theme: ChapterTheme;
}

const GRAVITY = 3200; // CSS px / s^2
const COLUMN_STAGGER = 0.025; // s per column
const SWAP_DURATION = 0.18; // s

const THEME_GLOW: Readonly<Record<ChapterTheme, string>> = {
  cyan: 'rgba(34, 211, 238, 0.14)',
  emerald: 'rgba(16, 185, 129, 0.14)',
  amber: 'rgba(245, 158, 11, 0.14)',
  violet: 'rgba(139, 92, 246, 0.16)',
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * High-DPI Jewel-on-Slate Canvas 2D renderer with accelerated gravity,
 * squash & stretch bounce, hit-stop, non-drifting micro-shake, particles, and elastic neon ribbon.
 */
export class BoardRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private gridSize = 6;
  private cssSize = 360;
  private dpr = 1;
  private padding = 10;
  private gap = 6;
  private cellSize = 56;

  private readonly visualTiles = new Map<number, VisualTile>();
  private readonly particles: Particle[] = [];
  private readonly shockwaves: Shockwave[] = [];
  private readonly beams: BeamEffect[] = [];
  private readonly popups: Popup[] = [];

  private hitStopTimer = 0;
  private shakeTimer = 0;
  private shakeDuration = 0.2;
  private shakeIntensity = 0;
  private elapsed = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
  }

  /** Resize canvas cleanly to fit its container while respecting devicePixelRatio. */
  resize(maxSizePx: number, gridSize: number): void {
    this.gridSize = gridSize;
    const size = Math.max(240, Math.min(440, Math.floor(maxSizePx)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    this.cssSize = size;
    this.dpr = dpr;
    this.canvas.width = Math.round(size * dpr);
    this.canvas.height = Math.round(size * dpr);
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;

    this.padding = Math.max(8, Math.round(size * 0.028));
    this.gap = gridSize >= 7 ? 5 : 6;
    const inner = size - this.padding * 2 - this.gap * (gridSize - 1);
    this.cellSize = inner / gridSize;

    // Recompute visual tile targets cleanly from authoritative grid coordinates.
    for (const vt of this.visualTiles.values()) {
      const center = this.gridToCenter(vt.col, vt.row);
      vt.targetX = center.x;
      vt.targetY = center.y;
      if (!vt.falling && vt.swapTimer <= 0) {
        vt.x = center.x;
        vt.y = center.y;
      }
    }
  }

  /** Convert zero-based grid coordinates into CSS pixel center coordinates. */
  gridToCenter(col: number, row: number): { x: number; y: number } {
    return {
      x: this.padding + col * (this.cellSize + this.gap) + this.cellSize / 2,
      y: this.padding + row * (this.cellSize + this.gap) + this.cellSize / 2,
    };
  }

  /** Convert viewport client coordinates into canvas-local CSS pixel coordinates. */
  clientToCanvas(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  /**
   * Map viewport client coordinates to a grid cell using the exact layout geometry.
   * When `forgivingRadiusFactor` is set (e.g. `0.43` during drag), corners are ignored to prevent diagonal slips.
   */
  screenToGrid(clientX: number, clientY: number, forgivingRadiusFactor?: number): GridPos | null {
    const pt = this.clientToCanvas(clientX, clientY);
    const step = this.cellSize + this.gap;
    const relX = pt.x - this.padding;
    const relY = pt.y - this.padding;

    if (relX < -this.gap / 2 || relY < -this.gap / 2) {
      return null;
    }

    const col = Math.floor((relX + this.gap / 2) / step);
    const row = Math.floor((relY + this.gap / 2) / step);

    if (col < 0 || col >= this.gridSize || row < 0 || row >= this.gridSize) {
      return null;
    }

    if (forgivingRadiusFactor !== undefined) {
      const center = this.gridToCenter(col, row);
      const dist = Math.hypot(pt.x - center.x, pt.y - center.y);
      if (dist > this.cellSize * forgivingRadiusFactor) {
        return null;
      }
    }

    return { col, row };
  }

  /** Sync visual tile map with the latest logical board state and optional fall records. */
  syncBoard(grid: BoardGrid, falls?: readonly TileMoveAnimationMeta[]): void {
    const height = grid.length;
    const width = grid[0]?.length ?? 0;
    if (width > 0 && width !== this.gridSize) {
      this.resize(this.cssSize, width);
    }

    const fallMap = new Map<number, TileMoveAnimationMeta>();
    if (falls) {
      for (const f of falls) {
        fallMap.set(f.tileId, f);
      }
    }

    const aliveIds = new Set<number>();

    for (let r = 0; r < height; r++) {
      const row = grid[r];
      if (!row) continue;
      for (let c = 0; c < row.length; c++) {
        const tile = row[c];
        if (!tile) continue;
        aliveIds.add(tile.id);

        const target = this.gridToCenter(c, r);
        const existing = this.visualTiles.get(tile.id);
        const fallMeta = fallMap.get(tile.id);

        if (!existing) {
          const startRow = fallMeta ? fallMeta.fromRow : r;
          const start = this.gridToCenter(c, startRow);
          this.visualTiles.set(tile.id, {
            id: tile.id,
            col: c,
            row: r,
            x: target.x,
            y: start.y,
            targetX: target.x,
            targetY: target.y,
            vy: 0,
            delay: fallMeta ? c * COLUMN_STAGGER : 0,
            falling: fallMeta !== undefined,
            scaleX: 1,
            scaleY: 1,
            vScaleX: 0,
            vScaleY: 0,
            swapTimer: 0,
            swapFromX: target.x,
            swapFromY: target.y,
            pulsePhase: Math.random() * Math.PI * 2,
          });
        } else {
          existing.col = c;
          existing.row = r;
          existing.targetX = target.x;
          existing.targetY = target.y;
          if (fallMeta) {
            existing.falling = true;
            existing.delay = fallMeta.col * COLUMN_STAGGER;
            existing.vy = Math.max(existing.vy, 60);
          } else if (!existing.falling && existing.swapTimer <= 0) {
            existing.x = target.x;
            existing.y = target.y;
          }
        }
      }
    }

    for (const id of Array.from(this.visualTiles.keys())) {
      if (!aliveIds.has(id)) {
        this.visualTiles.delete(id);
      }
    }
  }

  /** Trigger a smooth 180ms visual swap interpolation between two tiles. */
  animateSwap(tileA: Tile, tileB: Tile): void {
    const vtA = this.visualTiles.get(tileA.id);
    const vtB = this.visualTiles.get(tileB.id);
    if (!vtA || !vtB) return;

    const targetA = this.gridToCenter(tileA.col, tileA.row);
    const targetB = this.gridToCenter(tileB.col, tileB.row);

    vtA.col = tileA.col;
    vtA.row = tileA.row;
    vtA.swapFromX = vtA.x;
    vtA.swapFromY = vtA.y;
    vtA.targetX = targetA.x;
    vtA.targetY = targetA.y;
    vtA.swapTimer = SWAP_DURATION;

    vtB.col = tileB.col;
    vtB.row = tileB.row;
    vtB.swapFromX = vtB.x;
    vtB.swapFromY = vtB.y;
    vtB.targetX = targetB.x;
    vtB.targetY = targetB.y;
    vtB.swapTimer = SWAP_DURATION;
  }

  /** Spawn particles, shockwaves, beams, popups, hit-stop, and micro-shake for a resolved move. */
  triggerMoveEffects(resolution: MoveResolution): void {
    const {
      classification,
      clearedTiles,
      detonationWaves,
      thawedPositions,
      clearedGoldenCells,
      collectedKeys,
      defusedCountdowns,
      expiredCountdowns,
      totalScore,
    } = resolution;

    // Hit-stop & shake tuned by tier.
    if (expiredCountdowns.length > 0) {
      this.triggerShake(8, 0.3);
    } else if (classification.tier === 'overdrive' || classification.tier === 'loop_burst') {
      this.hitStopTimer = 0.035;
      this.triggerShake(7, 0.24);
    } else if (classification.tier === 'double_ten' || detonationWaves.length > 0) {
      this.triggerShake(4.5, 0.16);
    } else if (classification.tier === 'precision') {
      this.triggerShake(2.2, 0.1);
    }

    // Tile burst particles.
    for (const tile of clearedTiles) {
      const center = this.gridToCenter(tile.col, tile.row);
      const color =
        tile.obstacle === 'stone'
          ? '#64748b'
          : tile.colorId
            ? COLOR_META[tile.colorId].fill
            : '#94a3b8';
      this.spawnBurst(center.x, center.y, color, tile.special ? 14 : 7);
    }

    // Frost shimmer for thawed ice tiles.
    for (const pos of thawedPositions) {
      const center = this.gridToCenter(pos.col, pos.row);
      this.spawnBurst(center.x, center.y, '#a5f3fc', 8);
    }

    // Golden bursts for cleared golden cells and collected keys.
    for (const pos of clearedGoldenCells) {
      const center = this.gridToCenter(pos.col, pos.row);
      this.spawnBurst(center.x, center.y, '#fbbf24', 12);
    }
    for (const pos of collectedKeys) {
      const center = this.gridToCenter(pos.col, pos.row);
      this.spawnBurst(center.x, center.y, '#fde047', 16);
      this.popups.push({
        x: center.x,
        y: center.y - 12,
        text: 'KEY!',
        subtext: '+40',
        color: '#fde047',
        life: 0,
        maxLife: 1.0,
      });
    }

    // Defused countdown popups.
    for (const pos of defusedCountdowns) {
      const center = this.gridToCenter(pos.col, pos.row);
      this.spawnBurst(center.x, center.y, '#34d399', 10);
      this.popups.push({
        x: center.x,
        y: center.y - 10,
        text: 'DEFUSED!',
        subtext: '+25',
        color: '#34d399',
        life: 0,
        maxLife: 0.9,
      });
    }

    // Expired countdown penalty bursts.
    for (const pos of expiredCountdowns) {
      const center = this.gridToCenter(pos.col, pos.row);
      this.spawnBurst(center.x, center.y, '#f43f5e', 14);
      this.popups.push({
        x: center.x,
        y: center.y,
        text: '-2 MOVES!',
        subtext: 'STONE LOCKED',
        color: '#fb7185',
        life: 0,
        maxLife: 1.15,
      });
    }

    // Special detonation beams & shockwaves.
    for (const wave of detonationWaves) {
      this.spawnWaveEffect(wave);
    }

    // Floating score / tier popup centered on cleared cluster.
    if (clearedTiles.length > 0) {
      let sumX = 0;
      let sumY = 0;
      for (const tile of clearedTiles) {
        const c = this.gridToCenter(tile.col, tile.row);
        sumX += c.x;
        sumY += c.y;
      }
      const cx = sumX / clearedTiles.length;
      const cy = sumY / clearedTiles.length;

      let subtext: string | undefined;
      let color = '#f8fafc';
      if (classification.tier === 'loop_burst') {
        subtext = 'LOOP BURST!';
        color = '#e879f9';
      } else if (classification.tier === 'overdrive') {
        subtext = 'OVERDRIVE · BOMB';
        color = '#fbbf24';
      } else if (classification.tier === 'double_ten') {
        subtext = 'LINE CLEAR!';
        color = '#fbbf24';
      } else if (classification.tier === 'precision') {
        subtext = '1.5× PRECISION';
        color = '#34d399';
      }

      this.popups.push({
        x: cx,
        y: cy,
        text: `+${totalScore}`,
        ...(subtext ? { subtext } : {}),
        color,
        life: 0,
        maxLife: 0.95,
      });
    }
  }

  /** Trigger a short subtle shake (e.g., invalid move or swap). */
  triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(duration, 0.05);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  /** Spawn celebratory confetti particles across the board on victory. */
  triggerVictoryConfetti(): void {
    const colors = ['#22d3ee', '#34d399', '#facc15', '#fb7185', '#d946ef', '#818cf8'];
    for (let i = 0; i < 65; i++) {
      const color = colors[i % colors.length] ?? '#22d3ee';
      this.particles.push({
        x: this.cssSize * (0.15 + Math.random() * 0.7),
        y: this.cssSize * 0.25,
        vx: (Math.random() - 0.5) * 320,
        vy: -180 - Math.random() * 240,
        size: 4 + Math.random() * 5,
        color,
        alpha: 1,
        life: 0,
        maxLife: 1.4 + Math.random() * 0.8,
        gravity: 540,
      });
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 75 + Math.random() * 170;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 3 + Math.random() * 3.8,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.26,
        gravity: 420,
      });
    }
  }

  private spawnWaveEffect(wave: DetonationWave): void {
    const src = this.gridToCenter(wave.source.col, wave.source.row);

    if (wave.type === 'bomb') {
      this.shockwaves.push({
        x: src.x,
        y: src.y,
        radius: this.cellSize * 0.35,
        maxRadius: this.cellSize * 2.1,
        color: '#fbbf24',
        alpha: 0.9,
        lineWidth: 6,
      });
    } else if (wave.type === 'loop_burst') {
      this.shockwaves.push({
        x: src.x,
        y: src.y,
        radius: this.cellSize * 0.4,
        maxRadius: this.cssSize * 0.78,
        color: '#e879f9',
        alpha: 0.95,
        lineWidth: 7,
      });
    } else if (wave.type === 'line_clear') {
      const isCol = wave.lineOrientation === 'col';
      this.beams.push({
        x1: isCol ? src.x : this.padding,
        y1: isCol ? this.padding : src.y,
        x2: isCol ? src.x : this.cssSize - this.padding,
        y2: isCol ? this.cssSize - this.padding : src.y,
        color: '#fde047',
        alpha: 0.95,
        width: this.cellSize * 0.55,
      });
    }
  }

  /** Advance physics & visual effects by `rawDt` seconds and render the full frame. */
  render(rawDt: number, state: RenderState): void {
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) {
        this.shakeIntensity = 0;
      }
    }

    const simDt = this.hitStopTimer > 0 ? 0 : dt;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
    }

    this.updatePhysics(simDt);

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Clear canvas cleanly.
    ctx.clearRect(0, 0, this.cssSize, this.cssSize);

    // Non-drifting micro-shake around (0, 0).
    if (this.shakeTimer > 0 && this.shakeIntensity > 0) {
      const decay = this.shakeTimer / this.shakeDuration;
      const mag = this.shakeIntensity * decay;
      ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
    }

    this.drawBoardBackground(ctx, state.theme, state.goldenCells);
    this.drawElasticRibbon(ctx, state, 'under');
    this.drawTiles(ctx, state);
    this.drawGoldenCellOverlays(ctx, state.goldenCells);
    this.drawElasticRibbon(ctx, state, 'over');
    this.drawBeams(ctx);
    this.drawShockwaves(ctx);
    this.drawParticles(ctx);
    this.drawPopups(ctx);

    ctx.restore();
  }

  private updatePhysics(dt: number): void {
    if (dt <= 0) return;

    // Spring-gravity tiles.
    for (const vt of this.visualTiles.values()) {
      if (vt.swapTimer > 0) {
        vt.swapTimer = Math.max(0, vt.swapTimer - dt);
        const t = 1 - vt.swapTimer / SWAP_DURATION;
        const ease = 1 - Math.pow(1 - t, 3);
        vt.x = vt.swapFromX + (vt.targetX - vt.swapFromX) * ease;
        vt.y = vt.swapFromY + (vt.targetY - vt.swapFromY) * ease;
      } else if (vt.falling) {
        if (vt.delay > 0) {
          vt.delay = Math.max(0, vt.delay - dt);
        } else {
          vt.vy += GRAVITY * dt;
          vt.y += vt.vy * dt;
          if (vt.y >= vt.targetY) {
            vt.y = vt.targetY;
            const impact = Math.min(1, vt.vy / 1100);
            vt.vy = 0;
            vt.falling = false;
            // Squash & Stretch on landing.
            vt.scaleX = 1 + 0.16 * impact;
            vt.scaleY = 1 - 0.16 * impact;
            vt.vScaleX = 0;
            vt.vScaleY = 0;
          }
        }
      }

      // Damped spring back toward scale (1, 1).
      const stiffness = 240;
      const damping = 16;
      const ax = (1 - vt.scaleX) * stiffness - vt.vScaleX * damping;
      const ay = (1 - vt.scaleY) * stiffness - vt.vScaleY * damping;
      vt.vScaleX += ax * dt;
      vt.vScaleY += ay * dt;
      vt.scaleX += vt.vScaleX * dt;
      vt.scaleY += vt.vScaleY * dt;
    }

    // Particles.
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    // Shockwaves.
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      if (!s) continue;
      s.radius += (s.maxRadius - s.radius) * Math.min(1, dt * 11) + 90 * dt;
      s.alpha -= dt * 2.8;
      if (s.alpha <= 0 || s.radius >= s.maxRadius) {
        this.shockwaves.splice(i, 1);
      }
    }

    // Beams.
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      if (!b) continue;
      b.alpha -= dt * 3.4;
      b.width *= Math.max(0.2, 1 - dt * 5);
      if (b.alpha <= 0) {
        this.beams.splice(i, 1);
      }
    }

    // Popups.
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      if (!pop) continue;
      pop.life += dt;
      pop.y -= 48 * dt;
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
      }
    }
  }

  private drawBoardBackground(
    ctx: CanvasRenderingContext2D,
    theme: ChapterTheme,
    goldenCells: ReadonlySet<string>,
  ): void {
    // Main slate panel.
    drawRoundedRect(ctx, 0, 0, this.cssSize, this.cssSize, 20);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    // Subtle ambient chapter glow inside the board frame.
    const grad = ctx.createRadialGradient(
      this.cssSize * 0.5,
      this.cssSize * 0.5,
      this.cssSize * 0.08,
      this.cssSize * 0.5,
      this.cssSize * 0.5,
      this.cssSize * 0.72,
    );
    grad.addColorStop(0, THEME_GLOW[theme]);
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Recessed empty cell slots (warm amber backing for active golden cells).
    const radius = Math.max(8, this.cellSize * 0.22);
    for (let r = 0; r < this.gridSize; r++) {
      for (let c = 0; c < this.gridSize; c++) {
        const center = this.gridToCenter(c, r);
        const half = this.cellSize / 2;
        drawRoundedRect(ctx, center.x - half, center.y - half, this.cellSize, this.cellSize, radius);
        if (goldenCells.has(`${c},${r}`)) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
          ctx.fill();
        } else {
          ctx.fillStyle = '#131c31';
          ctx.fill();
        }
      }
    }
  }

  private drawGoldenCellOverlays(ctx: CanvasRenderingContext2D, goldenCells: ReadonlySet<string>): void {
    if (goldenCells.size === 0) return;

    const pulse = 0.72 + Math.sin(this.elapsed * 4) * 0.28;
    const radius = Math.max(8, this.cellSize * 0.22);
    const half = this.cellSize / 2;

    ctx.save();
    for (const key of goldenCells) {
      const [colStr, rowStr] = key.split(',');
      const col = Number(colStr);
      const row = Number(rowStr);
      if (Number.isNaN(col) || Number.isNaN(row)) continue;

      const center = this.gridToCenter(col, row);
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 10 * pulse;
      drawRoundedRect(ctx, center.x - half - 1.5, center.y - half - 1.5, this.cellSize + 3, this.cellSize + 3, radius + 1.5);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.72 + pulse * 0.28})`;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Tiny gold diamond glint at bottom-left corner so golden cells remain unmistakable.
      ctx.shadowBlur = 0;
      const gx = center.x - half + 8;
      const gy = center.y + half - 8;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(gx, gy - 4);
      ctx.lineTo(gx + 4, gy);
      ctx.lineTo(gx, gy + 4);
      ctx.lineTo(gx - 4, gy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawElasticRibbon(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    layer: 'under' | 'over',
  ): void {
    const { path, isLoop, loopAnchor } = state.selection;
    if (path.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const buildPath = () => {
      ctx.beginPath();
      const first = path[0];
      if (!first) return;
      const start = this.gridToCenter(first.col, first.row);
      ctx.moveTo(start.x, start.y);

      for (let i = 1; i < path.length; i++) {
        const p = path[i];
        if (!p) continue;
        const pt = this.gridToCenter(p.col, p.row);
        ctx.lineTo(pt.x, pt.y);
      }

      if (isLoop && loopAnchor) {
        const anchorPt = this.gridToCenter(loopAnchor.col, loopAnchor.row);
        ctx.lineTo(anchorPt.x, anchorPt.y);
      } else if (state.pointerPos) {
        ctx.lineTo(state.pointerPos.x, state.pointerPos.y);
      }
    };

    if (layer === 'under') {
      if (state.ribbonGlow) {
        ctx.shadowColor = state.ribbonColor;
        ctx.shadowBlur = 18;
      }
      buildPath();
      ctx.strokeStyle = state.ribbonColor;
      ctx.globalAlpha = state.ribbonGlow ? 0.52 : 0.3;
      ctx.lineWidth = Math.max(10, this.cellSize * 0.28);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Over-tile crisp translucent ribbon so the chain is unmistakably clear without hiding digits.
    if (state.ribbonGlow) {
      ctx.shadowColor = state.ribbonColor;
      ctx.shadowBlur = 12;
    }
    buildPath();
    ctx.strokeStyle = state.ribbonColor;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = Math.max(7, this.cellSize * 0.16);
    ctx.stroke();

    ctx.shadowBlur = 0;
    buildPath();
    ctx.strokeStyle = state.ribbonColor;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = Math.max(3, this.cellSize * 0.07);
    ctx.stroke();

    // Small glowing node rings at each selected cell center.
    const ringRadius = Math.max(3.5, this.cellSize * 0.09);
    for (const p of path) {
      const pt = this.gridToCenter(p.col, p.row);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ringRadius, 0, Math.PI * 2);
      ctx.fillStyle = state.ribbonColor;
      ctx.globalAlpha = 0.32;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.8;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawTiles(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const selectedSet = new Set<string>();
    for (const pos of state.selection.path) {
      selectedSet.add(`${pos.col},${pos.row}`);
    }

    // Clip tiles cleanly to the board's inner area so top spawns appear inside the frame.
    ctx.save();
    drawRoundedRect(ctx, 2, 2, this.cssSize - 4, this.cssSize - 4, 18);
    ctx.clip();

    for (let r = 0; r < state.grid.length; r++) {
      const row = state.grid[r];
      if (!row) continue;
      for (let c = 0; c < row.length; c++) {
        const tile = row[c];
        if (!tile) continue;

        const vt = this.visualTiles.get(tile.id);
        const center = this.gridToCenter(c, r);
        const x = vt ? vt.x : center.x;
        const y = vt ? vt.y : center.y;
        const isSelected = selectedSet.has(`${c},${r}`);
        const isSwapFirst =
          state.swapMode &&
          state.swapFirstPick !== null &&
          state.swapFirstPick.col === c &&
          state.swapFirstPick.row === r;

        const baseScale = isSelected ? 1.09 : 1.0;
        const scaleX = (vt ? vt.scaleX : 1) * baseScale;
        const scaleY = (vt ? vt.scaleY : 1) * baseScale;

        this.drawSingleTile(ctx, tile, x, y, scaleX, scaleY, isSelected, isSwapFirst, state);
      }
    }

    ctx.restore();
  }

  private drawSingleTile(
    ctx: CanvasRenderingContext2D,
    tile: Tile,
    x: number,
    y: number,
    scaleX: number,
    scaleY: number,
    isSelected: boolean,
    isSwapFirst: boolean,
    state: RenderState,
  ): void {
    const size = this.cellSize;
    const half = size / 2;
    const radius = Math.max(8, size * 0.22);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);

    if (tile.obstacle === 'stone') {
      // Obsidian beveled stone block.
      drawRoundedRect(ctx, -half, -half, size, size, radius);
      const stoneGrad = ctx.createLinearGradient(0, -half, 0, half);
      stoneGrad.addColorStop(0, '#475569');
      stoneGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = stoneGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner bevel cross mark.
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-size * 0.2, -size * 0.2);
      ctx.lineTo(size * 0.2, size * 0.2);
      ctx.moveTo(size * 0.2, -size * 0.2);
      ctx.lineTo(-size * 0.2, size * 0.2);
      ctx.stroke();

      ctx.restore();
      return;
    }

    if (tile.obstacle === 'key') {
      // Brushed-gold Key tile with geometric key emblem and subtle drop chevron.
      drawRoundedRect(ctx, -half, -half, size, size, radius);
      const keyGrad = ctx.createLinearGradient(0, -half, 0, half);
      keyGrad.addColorStop(0, '#fde047');
      keyGrad.addColorStop(0.55, '#f59e0b');
      keyGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = keyGrad;
      ctx.fill();
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Key icon (bow + shaft + teeth).
      ctx.save();
      ctx.strokeStyle = '#451a03';
      ctx.fillStyle = '#451a03';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -size * 0.14, size * 0.16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, size * 0.02);
      ctx.lineTo(0, size * 0.25);
      ctx.moveTo(0, size * 0.14);
      ctx.lineTo(size * 0.1, size * 0.14);
      ctx.moveTo(0, size * 0.22);
      ctx.lineTo(size * 0.08, size * 0.22);
      ctx.stroke();
      ctx.restore();

      // Downward chevron pulse indicating drop direction.
      const chevY = half - 6 + Math.sin(this.elapsed * 5) * 1.5;
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, chevY - 3);
      ctx.lineTo(0, chevY + 1);
      ctx.lineTo(5, chevY - 3);
      ctx.stroke();

      if (isSwapFirst) {
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -this.elapsed * 24;
        drawRoundedRect(ctx, -half - 2, -half - 2, size + 4, size + 4, radius + 2);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      return;
    }

    const style = tile.colorId ? COLOR_META[tile.colorId] : COLOR_META.cyan;

    // Selection glow halo.
    if (isSelected) {
      ctx.shadowColor = state.ribbonGlow ? state.ribbonColor : style.fill;
      ctx.shadowBlur = 16;
    }

    // Main jewel card.
    drawRoundedRect(ctx, -half, -half, size, size, radius);
    ctx.fillStyle = style.fill;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Bottom depth shade.
    drawRoundedRect(ctx, -half, -half, size, size, radius);
    const shadeGrad = ctx.createLinearGradient(0, -half, 0, half);
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    shadeGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
    shadeGrad.addColorStop(1, 'rgba(2, 6, 23, 0.28)');
    ctx.fillStyle = shadeGrad;
    ctx.fill();

    // Subtle crisp border (brighter when selected).
    ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = isSelected ? 2.5 : 1;
    ctx.stroke();

    // Special piece overlay.
    if (tile.special === 'line_clear') {
      const pulse = 0.72 + Math.sin(this.elapsed * 6) * 0.28;
      ctx.save();
      ctx.strokeStyle = `rgba(254, 240, 138, ${pulse})`;
      ctx.lineWidth = 3;
      if (tile.lineOrientation === 'col') {
        ctx.beginPath();
        ctx.moveTo(0, -half + 6);
        ctx.lineTo(0, -size * 0.28);
        ctx.moveTo(0, half - 6);
        ctx.lineTo(0, size * 0.28);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-half + 6, 0);
        ctx.lineTo(-size * 0.28, 0);
        ctx.moveTo(half - 6, 0);
        ctx.lineTo(size * 0.28, 0);
        ctx.stroke();
      }
      ctx.restore();
    } else if (tile.special === 'bomb') {
      const pulse = 0.65 + Math.sin(this.elapsed * 7) * 0.35;
      ctx.save();
      ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, half - 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ice frost overlay.
    if (tile.obstacle === 'ice') {
      drawRoundedRect(ctx, -half + 1, -half + 1, size - 2, size - 2, radius - 1);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.38)';
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Diagonal frost gleam.
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-half - 4, -half + 12);
      ctx.lineTo(-half + 16, -half - 4);
      ctx.moveTo(half - 16, half + 4);
      ctx.lineTo(half + 4, half - 14);
      ctx.stroke();
      ctx.restore();
    }

    // Swap mode first-picked ring.
    if (isSwapFirst) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -this.elapsed * 24;
      drawRoundedRect(ctx, -half - 2, -half - 2, size + 4, size + 4, radius + 2);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // Bold high-contrast digit.
    if (tile.value !== null) {
      const hasOp = tile.operator !== '+';
      ctx.font = `800 ${Math.round(size * 0.46)}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = tile.obstacle === 'ice' ? '#082f49' : style.text;
      ctx.fillText(String(tile.value), hasOp ? 2 : 0, hasOp ? 2.5 : 1);
    }

    // Operator badge in top-left corner (`+` is default clean tile with no badge).
    if (tile.operator !== '+') {
      const firstInPath = state.selection.path[0];
      const isStartTile =
        firstInPath !== undefined && firstInPath.col === tile.col && firstInPath.row === tile.row;

      let bg = '#9f1239';
      let border = '#fda4af';
      if (tile.operator === '*') {
        bg = '#92400e';
        border = '#fde047';
      } else if (tile.operator === '/') {
        bg = '#155e75';
        border = '#67e8f9';
      }

      const r = Math.max(7.5, Math.min(8.8, size * 0.155));
      const ox = -half + r + 1.5;
      const oy = -half + r + 1.5;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.globalAlpha = isStartTile ? 0.35 : 0.96;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.font = `900 ${Math.round(r * 1.38)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(getOperatorSymbol(tile.operator), 0, 0.5);
      ctx.restore();
    }

    // Countdown timer pill in top-right corner.
    if (tile.countdown !== undefined) {
      const urgent = tile.countdown <= 2;
      const badgeScale = urgent ? 1 + Math.sin(this.elapsed * 10) * 0.1 : 1;
      const bx = half - 10;
      const by = -half + 10;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(badgeScale, badgeScale);
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = urgent ? '#e11d48' : '#7f1d1d';
      ctx.fill();
      ctx.strokeStyle = urgent ? '#fda4af' : '#fca5a5';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.font = `900 10.5px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(tile.countdown), 0, 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawBeams(ctx: CanvasRenderingContext2D): void {
    for (const b of this.beams) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.alpha);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width;
      ctx.lineCap = 'round';
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const s of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.alpha);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D): void {
    for (const pop of this.popups) {
      const t = pop.life / pop.maxLife;
      const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      const scale = t < 0.15 ? 0.7 + (t / 0.15) * 0.4 : 1.1 - t * 0.15;

      ctx.save();
      ctx.translate(pop.x, pop.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = `900 22px system-ui, -apple-system, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(11, 17, 32, 0.88)';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);

      if (pop.subtext) {
        ctx.font = `800 11px system-ui, -apple-system, sans-serif`;
        ctx.strokeText(pop.subtext, 0, 20);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(pop.subtext, 0, 20);
      }

      ctx.restore();
    }
  }
}
