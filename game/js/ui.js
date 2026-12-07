// ui.js — everything drawn on top of the game: scoreboard, banners, power bar,
// menus and the full-time card. One clear job: the DOM + canvas overlay layer.

import { formatClock, matchTitle } from './match.js';
import { PITCH } from './pitch.js';

export function makeUI() {
  const $ = (id) => document.getElementById(id);
  return {
    score: $('score'),
    clock: $('clock'),
    homeName: $('home-name'),
    awayName: $('away-name'),
    banner: $('banner'),
    hint: $('hint'),
    menu: $('menu'),
    endcard: $('endcard'),
    endTitle: $('end-title'),
    endScore: $('end-score'),
    endStats: $('end-stats'),
    playBtn: $('play-btn'),
    againBtn: $('again-btn'),
    menuBtn: $('menu-btn'),
    modeChoices: $('mode-choices'),
    diffChoices: $('diff-choices'),
    bannerTimer: 0,
  };
}

export function updateScoreboard(ui, match) {
  ui.score.textContent = `${match.scoreHome} - ${match.scoreAway}`;
  if (match.mode === 'penalties' && match.pen) {
    ui.clock.textContent = `PEN ${match.pen.goalsHome}-${match.pen.goalsAway}`;
  } else if (match.mode === 'practice') {
    ui.clock.textContent = '∞';
  } else {
    ui.clock.textContent = formatClock(match.clock);
  }
  ui.homeName.textContent = 'AZURE FC';
  ui.awayName.textContent = 'CRIMSON ROVERS';
}

export function showBanner(ui, text, small = false) {
  ui.banner.textContent = text;
  ui.banner.classList.remove('hidden');
  ui.banner.classList.toggle('small', small);
  ui.bannerTimer = 2.2;
}

export function hideBanner(ui) {
  ui.banner.classList.add('hidden');
  ui.bannerTimer = 0;
}

export function tickBanner(ui, dt) {
  if (ui.bannerTimer > 0) {
    ui.bannerTimer -= dt;
    if (ui.bannerTimer <= 0) hideBanner(ui);
  }
}

export function showMenu(ui) {
  ui.menu.classList.remove('hidden');
  ui.endcard.classList.add('hidden');
  ui.hint.classList.add('hidden');
}

export function hideMenu(ui) {
  ui.menu.classList.add('hidden');
  ui.hint.classList.remove('hidden');
}

// The full-time card: result, scoreline and the match in numbers.
export function showEndcard(ui, match) {
  const title = match.mode === 'cup' && match.cupWon ? 'CUP WINNERS!'
    : match.mode === 'cup' && match.winner === 'home' && match.cupContinues ? 'THROUGH TO THE NEXT ROUND!'
    : match.winner === 'home' ? 'FULL TIME — AZURE FC WIN!'
    : match.winner === 'away' ? 'FULL TIME — CRIMSON ROVERS WIN'
    : 'FULL TIME — DRAW';
  ui.endTitle.textContent = title;
  ui.endScore.textContent = `Azure FC ${match.scoreHome} - ${match.scoreAway} Crimson Rovers`;
  const s = match.stats;
  const totalPoss = s.possessionHome + s.possessionAway;
  const possHome = totalPoss > 0 ? Math.round((s.possessionHome / totalPoss) * 100) : 50;
  const stat = (label, home, away) => `<div><b>${home} - ${away}</b>${label}</div>`;
  ui.endStats.innerHTML =
    stat('Shots', s.shotsHome, s.shotsAway) +
    stat('Passes', s.passesHome, s.passesAway) +
    stat('Tackles', s.tacklesHome, s.tacklesAway) +
    `<div><b>${possHome}%</b>Possession</div>` +
    `<div><b>${s.saves}</b>Saves</div>`;
  ui.againBtn.textContent = match.mode === 'cup' && match.cupContinues ? 'NEXT ROUND' : 'PLAY AGAIN';
  ui.endcard.classList.remove('hidden');
  ui.hint.classList.add('hidden');
}

export function hideEndcard(ui) {
  ui.endcard.classList.add('hidden');
}

// Wire the menu buttons: mode + difficulty pickers and Kick Off.
export function wireMenu(ui, state) {
  ui.modeChoices.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-mode]');
    if (!btn) return;
    state.mode = btn.dataset.mode;
    for (const b of ui.modeChoices.querySelectorAll('button')) b.classList.toggle('sel', b === btn);
  });
  ui.diffChoices.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-diff]');
    if (!btn) return;
    state.difficulty = btn.dataset.diff;
    for (const b of ui.diffChoices.querySelectorAll('button')) b.classList.toggle('sel', b === btn);
  });
  ui.playBtn.addEventListener('click', () => state.onKickOff());
  ui.againBtn.addEventListener('click', () => state.onAgain());
  ui.menuBtn.addEventListener('click', () => state.onMenu());
}

// --- Canvas overlays ---------------------------------------------------------

// The shot-charge bar above the controlled player while SPACE is held.
export function drawChargeBar(ctx, player, charge) {
  if (charge <= 0) return;
  const x = player.x - 22;
  const y = player.y - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, 48, 10);
  const grad = ctx.createLinearGradient(x, y, x + 44, y);
  grad.addColorStop(0, '#7cf29b');
  grad.addColorStop(0.6, '#ffd94d');
  grad.addColorStop(1, '#ff5d5d');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, 44 * charge, 6);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(charge > 0.85 ? 'POWER!' : 'CHARGING…', player.x, y - 5);
}

// A line from the ball carrier to the team-mate a pass would find.
export function drawPassTarget(ctx, from, to) {
  if (!to) return;
  ctx.strokeStyle = 'rgba(255,224,138,0.9)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffe08a';
  ctx.beginPath();
  ctx.arc(to.x, to.y, 17, 0, Math.PI * 2);
  ctx.stroke();
}

// A small mode/difficulty tag drawn in the corner while playing.
export function drawMatchTag(ctx, match) {
  ctx.fillStyle = 'rgba(5,20,10,0.6)';
  ctx.fillRect(8, 8, 250, 22);
  ctx.fillStyle = '#c9f5d6';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${matchTitle(match)}  •  ${match.difficulty.toUpperCase()}`, 16, 19);
}

// "PAUSED" veil.
export function drawPaused(ctx, W, H) {
  ctx.fillStyle = 'rgba(4,20,10,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.font = '900 44px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', W / 2, H / 2 - 8);
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillStyle = '#c9f5d6';
  ctx.fillText('Press P to resume', W / 2, H / 2 + 24);
}

// Penalty aim: a target that follows the mouse inside the goal mouth.
export function drawPenaltyAim(ctx, match, mouse) {
  const pen = match.pen;
  if (!pen || pen.stage !== 'aim') return;
  const goalX = pen.turn === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  const ax = Math.max(goalX - 20, Math.min(goalX + 20, mouse.x));
  const ay = Math.max(cy - PITCH.goalHalf, Math.min(cy + PITCH.goalHalf, mouse.y));
  ctx.strokeStyle = '#ffe08a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ax, ay, 12, 0, Math.PI * 2);
  ctx.moveTo(ax - 18, ay);
  ctx.lineTo(ax + 18, ay);
  ctx.moveTo(ax, ay - 18);
  ctx.lineTo(ax, ay + 18);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Aim with the mouse — click to shoot', 480, 545);
}
