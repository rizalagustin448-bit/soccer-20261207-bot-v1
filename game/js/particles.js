// particles.js — juice: grass kicked up by boots, impact bursts, and goal confetti.
// One clear job: spawn, move and draw short-lived particles, nothing else.

export function makeParticles() {
  return [];
}

export function spawnGrass(particles, x, y, n = 6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.6 + Math.random() * 1.6;
    particles.push({
      kind: 'grass',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 0.8,
      life: 1,
      decay: 0.05 + Math.random() * 0.05,
      size: 2 + Math.random() * 2.5,
      color: '#8fe388',
    });
  }
}

export function spawnBurst(particles, x, y, color = '#ffffff', n = 10) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1 + Math.random() * 3;
    particles.push({
      kind: 'burst',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 1,
      decay: 0.06 + Math.random() * 0.06,
      size: 2 + Math.random() * 3,
      color,
    });
  }
}

export function spawnConfetti(particles, x, y, n = 90) {
  const colors = ['#ffd94d', '#ff5d5d', '#7ec8ff', '#7cf29b', '#ffffff', '#ff9d5c'];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
    const sp = 2 + Math.random() * 5;
    particles.push({
      kind: 'confetti',
      x: x + (Math.random() - 0.5) * 60,
      y: y + (Math.random() - 0.5) * 20,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 1,
      decay: 0.008 + Math.random() * 0.012,
      size: 3 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      spin: (Math.random() - 0.5) * 0.3,
      angle: Math.random() * Math.PI,
    });
  }
}

export function spawnRing(particles, x, y, color = '#ffe08a') {
  // An expanding ring marks a goal or a big tackle so the eye finds the moment.
  particles.push({ kind: 'ring', x, y, vx: 0, vy: 0, life: 1, decay: 0.045, size: 6, color });
}

export function spawnSweat(particles, x, y) {
  // Tiny white puffs when a sprinting player changes direction hard.
  for (let i = 0; i < 3; i++) {
    particles.push({
      kind: 'burst', x, y,
      vx: (Math.random() - 0.5) * 1.2,
      vy: -0.4 - Math.random() * 0.8,
      life: 0.7, decay: 0.09, size: 1.6, color: '#ffffff',
    });
  }
}

export function updateParticles(particles, dt) {
  const step = dt * 60;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * step;
    p.y += p.vy * step;
    if (p.kind === 'confetti') {
      p.vy += 0.06 * step; // confetti flutters down
      p.vx *= 0.985;
      p.angle += p.spin * step;
    } else if (p.kind === 'grass') {
      p.vy += 0.12 * step;
    } else if (p.kind === 'ring') {
      p.size += 2.2 * step;
    }
    p.life -= p.decay * step;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
