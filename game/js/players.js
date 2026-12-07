// players.js — the 11 players: bodies, stamina, formations, and the AI that
// presses, marks, supports and dives. One clear job: everything a player does.
// The home team (Azure FC, blue) attacks to the RIGHT; away (Crimson, red) to the LEFT.

import { PITCH, clampToPitch } from './pitch.js';

export const PLAYER_RADIUS = 13;

// Difficulty tunes how fast, how reactive and how accurate the away AI is.
export const DIFFICULTY = {
  amateur: { speed: 0.86, react: 0.45, shotError: 0.34, press: 0.45, gk: 0.55 },
  pro: { speed: 1.0, react: 0.7, shotError: 0.22, press: 0.7, gk: 0.75 },
  legend: { speed: 1.12, react: 0.92, shotError: 0.12, press: 0.92, gk: 0.92 },
};

const HOME_KIT = { shirt: '#2f7fe0', shorts: '#ffffff', socks: '#2f7fe0', trim: '#bfe0ff' };
const AWAY_KIT = { shirt: '#e03a3a', shorts: '#1c1c22', socks: '#e03a3a', trim: '#ffc2c2' };

// Formation slots as fractions of the pitch (x from own goal, y from top).
// Index 0 is the goalkeeper; 1-2 defenders, 3 midfielder, 4 striker.
const FORMATION = [
  { x: 0.05, y: 0.50 },
  { x: 0.28, y: 0.24 },
  { x: 0.28, y: 0.76 },
  { x: 0.52, y: 0.50 },
  { x: 0.72, y: 0.50 },
];

const NAMES_HOME = ['A. Vale', 'B. Okafor', 'C. Lindt', 'D. Marsh', 'E. Sato'];
const NAMES_AWAY = ['F. Drago', 'G. Petrov', 'H. Quinn', 'I. Novak', 'J. Ferreira'];
const NUMBERS = [1, 4, 5, 8, 9];

export function makePlayer(team, index, x, y) {
  return {
    team, index,
    name: team === 'home' ? NAMES_HOME[index] : NAMES_AWAY[index],
    number: NUMBERS[index],
    kit: team === 'home' ? HOME_KIT : AWAY_KIT,
    x, y,
    vx: 0, vy: 0,
    facing: team === 'home' ? 0 : Math.PI,
    speed: 2.5 + (index === 4 ? 0.25 : 0),
    stamina: 100,
    tired: false,
    homeX: x, homeY: y,
    targetX: x, targetY: y,
    hasBall: false,
    dive: 0, // goalkeeper dive timer: >0 while diving
    diveDir: 0,
    kickCooldown: 0,
    anim: Math.random() * Math.PI * 2,
    controlled: false,
  };
}

export function makeTeams() {
  const home = [];
  const away = [];
  for (let i = 0; i < 5; i++) {
    const fx = FORMATION[i].x;
    const fy = FORMATION[i].y;
    home.push(makePlayer('home', i,
      PITCH.x + fx * PITCH.w,
      PITCH.y + fy * PITCH.h));
    away.push(makePlayer('away', i,
      PITCH.x + (1 - fx) * PITCH.w,
      PITCH.y + fy * PITCH.h));
  }
  return { home, away };
}

export function resetPositions(teams, kickoffTeam) {
  for (const team of [teams.home, teams.away]) {
    for (const p of team) {
      p.x = p.homeX; p.y = p.homeY;
      p.vx = 0; p.vy = 0;
      p.stamina = 100; p.tired = false;
      p.hasBall = false; p.dive = 0;
      p.facing = p.team === 'home' ? 0 : Math.PI;
    }
  }
  // The kickoff taker stands on the ball at the centre spot.
  const taker = kickoffTeam === 'home' ? teams.home[4] : teams.away[4];
  taker.x = PITCH.x + PITCH.w / 2 - (kickoffTeam === 'home' ? 20 : -20);
  taker.y = PITCH.y + PITCH.h / 2;
  return taker;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const s = Math.min(speed, d / (dt * 60) * 0.12 + speed * 0.2);
  p.vx += (dx / d) * s * 0.35;
  p.vy += (dy / d) * s * 0.35;
  p.facing = Math.atan2(dy, dx);
}

// --- The controlled player -------------------------------------------------

export function updateControlled(p, mv, sprinting, dt, particles) {
  const step = dt * 60;
  // Sprint costs stamina; walking or standing still recovers it.
  if (sprinting && (mv.x !== 0 || mv.y !== 0) && p.stamina > 0) {
    p.stamina = Math.max(0, p.stamina - 0.85 * step);
    if (p.stamina <= 0) p.tired = true;
  } else {
    p.stamina = Math.min(100, p.stamina + (mv.x === 0 && mv.y === 0 ? 0.9 : 0.45) * step);
    if (p.stamina > 25) p.tired = false;
  }
  const speed = p.speed * (sprinting && !p.tired && p.stamina > 0 ? 1.55 : 1);
  p.vx += mv.x * speed * 0.32 * step;
  p.vy += mv.y * speed * 0.32 * step;
  if (mv.x !== 0 || mv.y !== 0) p.facing = Math.atan2(mv.y, mv.x);
  if (sprinting && (mv.x !== 0 || mv.y !== 0) && Math.random() < 0.3 && particles) {
    const { spawnGrass } = particles;
    if (spawnGrass) spawnGrass(p.x, p.y + 10, 1);
  }
}

// --- Teammate AI: hold shape, push up with the ball, offer a pass ----------

function updateTeammate(p, ball, attackDir, dt, team, pendingPass) {
  const step = dt * 60;
  const { x, y, w, h } = PITCH;
  // The intended receiver of a pass runs to meet the ball instead of
  // waiting for it — a pass is a move the whole team makes, not a punt.
  if (!ball.owner && pendingPass && pendingPass.receiver === p) {
    moveToward(p, ball.x + ball.vx * 12, ball.y + ball.vy * 12, p.speed * 1.15, dt);
    return;
  }
  // Loose ball: the closest outfielder goes and wins it. This is what makes
  // a lead pass receivable instead of a hopeful punt — and it lets the team
  // mop up rebounds and clearances instead of watching them roll by.
  if (!ball.owner) {
    let closest = null;
    let closestD = Infinity;
    for (const mate of team) {
      if (mate.index === 0) continue;
      const d = dist(mate.x, mate.y, ball.x, ball.y);
      if (d < closestD) { closestD = d; closest = mate; }
    }
    if (closest === p) {
      moveToward(p, ball.x + ball.vx * 12, ball.y + ball.vy * 12, p.speed * 1.1, dt);
      return;
    }
  }
  let tx = p.homeX;
  let ty = p.homeY;
  const teamHasBall = ball.owner && ball.owner.team === p.team;
  const shift = teamHasBall ? 90 * attackDir : -30 * attackDir;
  tx = Math.max(x + 20, Math.min(x + w - 20, p.homeX + shift));
  // The striker makes a run behind the defence when we have the ball.
  if (p.index === 4 && teamHasBall) {
    tx = Math.max(x + 20, Math.min(x + w - 20, p.homeX + 170 * attackDir));
    ty = ball.y + (p.index % 2 === 0 ? -60 : 60);
    ty = Math.max(y + 30, Math.min(y + h - 30, ty));
  }
  // Never crowd the ball carrier: keep a lane open for a pass.
  if (ball.owner && ball.owner !== p && ball.owner.team === p.team) {
    const d = dist(p.x, p.y, ball.owner.x, ball.owner.y);
    if (d < 70) {
      tx = p.x + (p.x - ball.owner.x) * 0.6;
      ty = p.y + (p.y - ball.owner.y) * 0.6;
    }
  }
  moveToward(p, tx, ty, p.speed * 0.85, dt);
}

// --- Opponent AI: press the carrier, mark, and shoot when in range --------

function updateOpponent(p, ball, diff, dt, ctx) {
  const { x, y, w, h } = PITCH;
  const attackDir = p.team === 'home' ? 1 : -1;
  const theirGoalX = p.team === 'home' ? x + w : x;
  const ballOwnedByUs = ball.owner && ball.owner.team === p.team;
  const ballOwnedByThem = ball.owner && ball.owner.team !== p.team;
  const ballFree = !ball.owner;

  if (p.index === 0) { updateGoalkeeper(p, ball, diff, dt, ctx); return; }

  // The two closest outfielders press; the rest hold a compact shape.
  const mates = ctx.team.filter((q) => q.index !== 0);
  const sorted = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const pressing = sorted[0] === p || (sorted[1] === p && Math.random() < diff.press);

  if (ballOwnedByUs) {
    // We have it: push up and look for a shot.
    const dGoal = dist(p.x, p.y, theirGoalX, y + h / 2);
    if (dGoal < 240 && p.kickCooldown <= 0 && Math.random() < diff.react * 0.06) {
      ctx.tryShoot(p, diff);
    } else if (p.hasBall) {
      // Dribble toward goal, veering away from the nearest defender.
      const foe = ctx.foes.reduce((a, b) => (dist(a.x, a.y, p.x, p.y) < dist(b.x, b.y, p.x, p.y) ? a : b));
      const away = Math.atan2(p.y - foe.y, p.x - foe.x);
      const toGoal = Math.atan2(y + h / 2 - p.y, theirGoalX - p.x);
      const dir = toGoal * 0.7 + away * 0.3;
      p.facing = dir;
      p.vx += Math.cos(dir) * p.speed * 0.3;
      p.vy += Math.sin(dir) * p.speed * 0.3;
      return;
    } else {
      moveToward(p, p.homeX + 150 * attackDir, p.homeY, p.speed, dt);
    }
  } else if (ballOwnedByThem || ballFree) {
    if (pressing) {
      // Press the ball: chase it, and tackle when close.
      moveToward(p, ball.x, ball.y, p.speed * diff.speed * 1.06, dt);
      if (dist(p.x, p.y, ball.x, ball.y) < 24 && ball.owner && Math.random() < diff.react * 0.12) {
        ctx.tryTackle(p);
      }
    } else {
      // Mark the nearest opponent and stay goal-side of them.
      const mark = ctx.foes.reduce((a, b) => (dist(a.x, a.y, p.x, p.y) < dist(b.x, b.y, p.x, p.y) ? a : b));
      const gx = p.team === 'home' ? x : x + w;
      const mx = mark.x + (gx - mark.x) * 0.25;
      const my = mark.y + (y + h / 2 - mark.y) * 0.25;
      moveToward(p, mx, my, p.speed * 0.9, dt);
    }
  }
  // A free ball near me: go and win it.
  if (ballFree && dist(p.x, p.y, ball.x, ball.y) < 130) {
    moveToward(p, ball.x, ball.y, p.speed * diff.speed, dt);
  }
}

// --- Goalkeeper AI: hold the line, track the ball, dive at shots ----------

function updateGoalkeeper(p, ball, diff, dt, ctx) {
  const { x, y, h } = PITCH;
  const lineX = p.team === 'home' ? x + 16 : x + PITCH.w - 16;
  const cy = y + h / 2;
  if (p.dive > 0) {
    p.dive -= dt * 60;
    p.x += Math.cos(p.diveDir) * 5.2 * (dt * 60) * 0.4;
    p.y += Math.sin(p.diveDir) * 5.2 * (dt * 60) * 0.4;
    return;
  }
  // Shuffle along the line to stay between the ball and the goal's centre.
  const ballAngle = Math.atan2(ball.y - cy, ball.x - lineX);
  const targetY = cy + Math.sin(ballAngle) * 26;
  const targetX = lineX + (ball.x < PITCH.x + PITCH.w / 2 ? 6 : -6) * (p.team === 'home' ? 1 : -1);
  moveToward(p, targetX, targetY, p.speed * 1.15, dt);
  // A shot flying at the goal: dive if it is on target and close enough.
  if (!ball.owner && (ball.vx !== 0 || ball.vy !== 0)) {
    const movingAtGoal = (p.team === 'home' && ball.vx < -2) || (p.team === 'away' && ball.vx > 2);
    const timeToLine = Math.abs((lineX - ball.x) / (ball.vx || 0.001));
    const yAtLine = ball.y + ball.vy * timeToLine;
    if (movingAtGoal && timeToLine < 26 && Math.abs(yAtLine - cy) < 70 && Math.random() < diff.gk) {
      const dir = Math.atan2(yAtLine - p.y, lineX - p.x);
      p.dive = 22;
      p.diveDir = dir;
      ctx.onGoalkeeperDive(p);
    }
  }
}

// --- Shared step ------------------------------------------------------------

export function updatePlayers(teams, ball, controlled, diff, dt, hooks) {
  const all = [...teams.home, ...teams.away];
  for (const p of all) {
    if (p.kickCooldown > 0) p.kickCooldown -= dt * 60;
    p.anim += dt * 6;
    if (p === controlled) continue;
    if (p.index === 0) {
      updateGoalkeeper(p, ball, diff, dt, {
        onGoalkeeperDive: hooks.onGoalkeeperDive,
      });
      continue;
    }
    const isHome = p.team === 'home';
    const attackDir = isHome ? 1 : -1;
    // In the menu demo both teams play to win, so the pitch behind the
    // title screen is a live match, not a training drill.
    if (p.team === 'home' && !hooks.demo) {
      updateTeammate(p, ball, attackDir, dt, teams.home, hooks.pendingPass);
    } else {
      updateOpponent(p, ball, diff, dt, {
        team: isHome ? teams.home : teams.away,
        foes: isHome ? teams.away : teams.home,
        tryShoot: hooks.tryShoot,
        tryTackle: hooks.tryTackle,
        onGoalkeeperDive: hooks.onGoalkeeperDive,
      });
    }
  }
  // Integrate velocity with friction, then keep everyone on the pitch.
  for (const p of all) {
    p.vx *= 0.86;
    p.vy *= 0.86;
    p.x += p.vx * dt * 60;
    p.y += p.vy * dt * 60;
    const c = clampToPitch(p.x, p.y, PLAYER_RADIUS);
    // Goalkeepers may step a little into their net mouth while diving.
    if (p.index === 0 && p.dive > 0) {
      p.x = Math.max(PITCH.x - 14, Math.min(PITCH.x + PITCH.w + 14, p.x));
      p.y = Math.max(PITCH.y + PITCH.h / 2 - 62, Math.min(PITCH.y + PITCH.h / 2 + 62, p.y));
    } else {
      p.x = c.x; p.y = c.y;
    }
  }
  // Soft separation so players never stack on one spot.
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

// Pick who the human controls: the closest home outfielder to the ball.
export function pickControlled(teams, ball, current) {
  if (current && current.hasBall) return current;
  let best = null;
  let bestD = Infinity;
  for (const p of teams.home) {
    if (p.index === 0) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best || current;
}

// --- Drawing ----------------------------------------------------------------

export function drawPlayer(ctx, p, time) {
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 10, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Running bob.
  const moving = Math.hypot(p.vx, p.vy) > 0.4;
  const bob = moving ? Math.sin(p.anim * 2) * 1.6 : 0;
  const x = p.x;
  const y = p.y - bob;
  // Legs.
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 3;
  const legSwing = moving ? Math.sin(p.anim * 2) * 4 : 0;
  ctx.beginPath();
  ctx.moveTo(x, y + 4);
  ctx.lineTo(x - 4 + legSwing, y + 12);
  ctx.moveTo(x, y + 4);
  ctx.lineTo(x + 4 - legSwing, y + 12);
  ctx.stroke();
  // Body: shirt with trim, shorts, head.
  ctx.fillStyle = p.kit.shirt;
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.kit.trim;
  ctx.beginPath();
  ctx.arc(x, y, 10, -0.4, 0.4);
  ctx.fill();
  ctx.fillStyle = p.kit.shorts;
  ctx.fillRect(x - 7, y + 3, 14, 6);
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(x, y - 11, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Shirt number, big enough to read at a glance.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), x, y + 0.5);
  // The controlled player gets a ring and a stamina bar.
  if (p.controlled) {
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 22);
    ctx.lineTo(x + 8, y - 22);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 22);
    ctx.lineTo(x - 8 + 16 * (p.stamina / 100), y - 22);
    ctx.strokeStyle = p.stamina > 30 ? '#7cf29b' : '#ff5d5d';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Arrow showing which way the controlled player faces.
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(p.facing) * 18, y + Math.sin(p.facing) * 18);
    ctx.lineTo(x + Math.cos(p.facing) * 26, y + Math.sin(p.facing) * 26);
    ctx.stroke();
  }
  // A diving goalkeeper stretches out.
  if (p.index === 0 && p.dive > 0) {
    ctx.strokeStyle = p.kit.shirt;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(p.diveDir) * 20, y + Math.sin(p.diveDir) * 20);
    ctx.stroke();
  }
}

export function drawPlayers(ctx, teams, time) {
  for (const p of [...teams.away, ...teams.home]) drawPlayer(ctx, p, time);
}
