// pitch.js — the stadium: striped grass, marked lines, goals with nets, and the crowd.
// One clear job: draw everything that never moves (pitch + stands) and the crowd that reacts.

export const PITCH = {
  x: 70, y: 56, w: 820, h: 488,
  goalDepth: 26, goalHalf: 52,
};

export const CROWD_COLS = 46;
export const CROWD_ROWS = 3;

// Crowd members are seeded once so the stands look the same every frame.
export function makeCrowd(rng) {
  const crowd = [];
  const shirts = ['#ff5d5d', '#ffd94d', '#7ec8ff', '#ffffff', '#ff9d5c', '#c58cff', '#7cf29b'];
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < CROWD_COLS; i++) {
      for (let r = 0; r < CROWD_ROWS; r++) {
        crowd.push({
          side,
          t: i / (CROWD_COLS - 1),
          row: r,
          shirt: shirts[Math.floor(rng() * shirts.length)],
          skin: ['#f2c89b', '#c98d5f', '#8a5a34', '#f7d7b0'][Math.floor(rng() * 4)],
          phase: rng() * Math.PI * 2,
          excitement: 0,
        });
      }
    }
  }
  return crowd;
}

function crowdPosition(c, W, H) {
  const m = 14;
  if (c.side === 0) return { x: m + c.t * (W - 2 * m), y: 8 + c.row * 12 };
  if (c.side === 1) return { x: m + c.t * (W - 2 * m), y: H - 8 - c.row * 12 };
  if (c.side === 2) return { x: 8 + c.row * 12, y: m + c.t * (H - 2 * m) };
  return { x: W - 8 - c.row * 12, y: m + c.t * (H - 2 * m) };
}

export function drawCrowd(ctx, crowd, time, cheer) {
  for (const c of crowd) {
    const p = crowdPosition(c, ctx.canvas.width, ctx.canvas.height);
    // A goal makes the stands jump: excitement lifts every fan and waves their arms.
    const jump = cheer > 0 ? Math.abs(Math.sin(time * 9 + c.phase)) * 7 * cheer : Math.sin(time * 2 + c.phase) * 1.2;
    ctx.fillStyle = c.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y - jump, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(p.x, p.y - jump - 5, 3, 0, Math.PI * 2);
    ctx.fill();
    if (cheer > 0.25) {
      ctx.strokeStyle = c.skin;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x - 4, p.y - jump - 2);
      ctx.lineTo(p.x - 7, p.y - jump - 10);
      ctx.moveTo(p.x + 4, p.y - jump - 2);
      ctx.lineTo(p.x + 7, p.y - jump - 10);
      ctx.stroke();
    }
  }
}

export function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  // Mowed stripes, alternating light and dark green.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f9c40' : '#1a8a37';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }
  // Outer boundary.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(side === 0 ? x : x + w - 132, y + 96, 132, h - 192);
    ctx.strokeRect(side === 0 ? x : x + w - 52, y + 168, 52, h - 336);
    ctx.beginPath();
    ctx.arc(x + w / 2 + dir * (w / 2 - 96), y + h / 2, 26, side === 0 ? -Math.PI / 2.6 : Math.PI - Math.PI / 2.6, side === 0 ? Math.PI / 2.6 : Math.PI + Math.PI / 2.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gx + dir * 92, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [[x, y, 0], [x + w, y, Math.PI / 2], [x + w, y + h, Math.PI], [x, y + h, -Math.PI / 2]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

export function drawGoals(ctx) {
  const { x, y, w, h, goalDepth, goalHalf } = PITCH;
  const cy = y + h / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? x - goalDepth : x + w;
    // Net: white mesh on a dark pocket behind the goal line.
    ctx.fillStyle = 'rgba(10,30,16,0.55)';
    ctx.fillRect(gx, cy - goalHalf, goalDepth, goalHalf * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (goalDepth / 4) * i, cy - goalHalf);
      ctx.lineTo(gx + (goalDepth / 4) * i, cy + goalHalf);
      ctx.stroke();
    }
    for (let i = 0; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, cy - goalHalf + (goalHalf * 2 / 6) * i);
      ctx.lineTo(gx + goalDepth, cy - goalHalf + (goalHalf * 2 / 6) * i);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx + (side === 0 ? goalDepth : 0), cy - goalHalf);
    ctx.lineTo(gx + (side === 0 ? goalDepth : 0), cy + goalHalf);
    ctx.stroke();
    ctx.fillStyle = '#ffdf3d';
    ctx.fillRect(gx + (side === 0 ? goalDepth : 0) - 3, cy - goalHalf - 3, 6, 6);
    ctx.fillRect(gx + (side === 0 ? goalDepth : 0) - 3, cy + goalHalf - 3, 6, 6);
  }
}

// Is a point inside the goal mouth (between the posts, on the goal line)?
// Returns -1 when the ball crossed the LEFT goal line (a goal for the team
// attacking left-to-right's opponents is decided by match.js), +1 for the
// RIGHT line, 0 when it is not a goal. The caller owns the scoring rule.
export function inGoalMouth(px, py) {
  const { x, y, w, h, goalHalf } = PITCH;
  const cy = y + h / 2;
  if (Math.abs(py - cy) > goalHalf - 4) return 0;
  if (px <= x + 2) return -1; // left goal: away team (right) concedes... see match.js
  if (px >= x + w - 2) return 1;
  return 0;
}

export function clampToPitch(px, py, r) {
  const { x, y, w, h } = PITCH;
  return {
    x: Math.max(x + r, Math.min(x + w - r, px)),
    y: Math.max(y + r, Math.min(y + h - r, py)),
  };
}
