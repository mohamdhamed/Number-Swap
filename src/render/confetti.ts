interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  life: number;
  maxLife: number;
}

const COLORS = ['#22d3ee', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#fde047'];

/** Lightweight full-screen Canvas 2D confetti burst for puzzle completion. */
export function fireConfetti(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.append(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const pieces: ConfettiPiece[] = [];
  const cx = canvas.width * 0.5;
  const cy = canvas.height * 0.32;

  for (let i = 0; i < 80; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
    const speed = 220 + Math.random() * 340;
    pieces.push({
      x: cx + (Math.random() - 0.5) * 120,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 6 + Math.random() * 6,
      color: COLORS[i % COLORS.length] ?? '#22d3ee',
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 10,
      life: 0,
      maxLife: 1.5 + Math.random() * 0.8,
    });
  }

  let last = performance.now();
  const step = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;
    for (const p of pieces) {
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      alive++;
      p.vy += 680 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vr * dt;
      const alpha = p.life < p.maxLife * 0.7 ? 1 : 1 - (p.life - p.maxLife * 0.7) / (p.maxLife * 0.3);

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
    }

    if (alive > 0) {
      requestAnimationFrame(step);
    } else {
      canvas.remove();
    }
  };

  requestAnimationFrame(step);
}
