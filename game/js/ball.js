// ball.js — the ball: physics, spin, bounce, and the way a shot rises.
// One clear job: own the ball's position, velocity and height, nothing else.

import { PITCH, inGoalMouth } from './pitch.js';

export const BALL_RADIUS = 9;

export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    vx: 0, vy: 0,
    z: 0, vz: 0, // z is height above the grass: a shot rises, then drops.
    spin: 0,
    owner: null, // the player currently dribbling, or null when the ball is free
    lastTouch: null, // 'home' | 'away' — who touched it last (for stats + kickoffs)
    trail: [],
  };
}

export function resetBall(ball, x, y) {
  ball.x = x ?? PITCH.x + PITCH.w / 2;
  ball.y = y ?? PITCH.y + PITCH.h / 2;
  ball.vx = 0; ball.vy = 0;
  ball.z = 0; ball.vz = 0;
  ball.spin = 0;
  ball.owner = null;
  ball.trail.length = 0;
}

// A kick: give the ball a velocity in a direction, with an optional lift
// (a charged shot climbs) and a touch of curve from spin.
export function kickBall(ball, angle, power, lift = 0, spin = 0) {
  ball.vx = Math.cos(angle) * power;
  ball.vy = Math.sin(angle) * power;
  ball.vz = lift;
  ball.spin = spin;
  ball.owner = null;
}

const FRICTION = 0.985; // rolling friction per frame at 60fps
const AIR_FRICTION = 0.992;
const GRAVITY = 0.55; // pulls a rising ball back to the grass
const BOUNCE = 0.62;

export function updateBall(ball, dt) {
  const step = dt * 60;
  if (ball.owner) {
    // Dribbling: the ball sticks a step ahead of its owner's feet.
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.facing) * 16;
    ball.y = o.y + Math.sin(o.facing) * 16;
    ball.vx = 0; ball.vy = 0;
    ball.z = 0; ball.vz = 0;
  } else {
    ball.x += ball.vx * step;
    ball.y += ball.vy * step;
    // Spin bends a moving ball sideways, a little at a time.
    if (ball.spin !== 0 && (ball.vx !== 0 || ball.vy !== 0)) {
      const sp = ball.vx * ball.vx + ball.vy * ball.vy;
      const curve = ball.spin * 0.0016 * Math.sqrt(sp) * step;
      const nx = -ball.vy / Math.sqrt(sp);
      const ny = ball.vx / Math.sqrt(sp);
      ball.vx += nx * curve;
      ball.vy += ny * curve;
    }
    ball.vx *= Math.pow(FRICTION, step);
    ball.vy *= Math.pow(FRICTION, step);
    if (Math.abs(ball.vx) < 0.05) ball.vx = 0;
    if (Math.abs(ball.vy) < 0.05) ball.vy = 0;
    // Height: rise, fall, and bounce once on landing.
    if (ball.z > 0 || ball.vz !== 0) {
      ball.z += ball.vz * step;
      ball.vz -= GRAVITY * step;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 2.2) ball.vz = -ball.vz * BOUNCE;
        else ball.vz = 0;
      }
    }
  }
  // Bounce off the touchlines and the goal line — except through the mouth.
  // A ball in the mouth keeps flying into the net instead of bouncing back.
  const { x, y, w, h, goalHalf } = PITCH;
  const cy = y + h / 2;
  const inMouth = Math.abs(ball.y - cy) < goalHalf;
  if (ball.y < y + BALL_RADIUS) { ball.y = y + BALL_RADIUS; ball.vy = Math.abs(ball.vy) * BOUNCE; }
  if (ball.y > y + h - BALL_RADIUS) { ball.y = y + h - BALL_RADIUS; ball.vy = -Math.abs(ball.vy) * BOUNCE; }
  if (!inMouth) {
    if (ball.x < x + BALL_RADIUS) { ball.x = x + BALL_RADIUS; ball.vx = Math.abs(ball.vx) * BOUNCE; }
    if (ball.x > x + w - BALL_RADIUS) { ball.x = x + w - BALL_RADIUS; ball.vx = -Math.abs(ball.vx) * BOUNCE; }
  } else {
    // Inside the net pocket the ball slows and stops: it is a goal.
    const netLeft = x - PITCH.goalDepth;
    const netRight = x + w + PITCH.goalDepth;
    if (ball.x < netLeft + BALL_RADIUS) { ball.x = netLeft + BALL_RADIUS; ball.vx = 0; }
    if (ball.x > netRight - BALL_RADIUS) { ball.x = netRight - BALL_RADIUS; ball.vx = 0; }
  }
  // Keep the trail short: only a fast ball leaves one, so the ball reads at speed.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 6) {
    ball.trail.unshift({ x: ball.x, y: ball.y });
    if (ball.trail.length > 7) ball.trail.pop();
  } else if (ball.trail.length > 0) {
    ball.trail.pop();
  }
  return inGoalMouth(ball.x, ball.y);
}

export function drawBall(ctx, ball) {
  // Motion trail: fading white ghosts behind a fast ball.
  for (let i = ball.trail.length - 1; i >= 0; i--) {
    const t = ball.trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.20 - i * 0.025})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_RADIUS - 2 - i * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow on the grass, shrinking as the ball climbs.
  const shadowScale = Math.max(0.45, 1 - ball.z / 90);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL_RADIUS * shadowScale, (BALL_RADIUS * 0.55) * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself: white with black patches, drawn higher the higher it flies.
  const bx = ball.x;
  const by = ball.y - ball.z;
  const r = BALL_RADIUS + ball.z * 0.03;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(bx - 2, by - 2, 2.6, 0, Math.PI * 2);
  ctx.arc(bx + 4, by + 3, 2, 0, Math.PI * 2);
  ctx.arc(bx - 4, by + 4, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx - 2, by - 2);
  ctx.lineTo(bx + 4, by + 3);
  ctx.moveTo(bx - 2, by - 2);
  ctx.lineTo(bx - 4, by + 4);
  ctx.stroke();
}
