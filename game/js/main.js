// main.js — boot, the game loop, and the glue: shooting, passing, tackling,
// goals and the screenshot scenes. One clear job: run the match.

import { PITCH, makeCrowd, drawCrowd, drawPitch, drawGoals } from './pitch.js';
import { makeBall, resetBall, kickBall, updateBall, drawBall } from './ball.js';
import { makeParticles, spawnGrass, spawnBurst, spawnConfetti, spawnRing, spawnSweat, updateParticles, drawParticles } from './particles.js';
import { makeAudio, playKick, playWhistle, playCheer, playHorn, playClick, playChargeTick, playPost, toggleMute } from './audio.js';
import { makeInput, moveVector, isDown, wasPressed, endFrame } from './input.js';
import { makeTeams, resetPositions, pickControlled, updateControlled, updatePlayers, drawPlayers, PLAYER_RADIUS, DIFFICULTY } from './players.js';
import { makeMatch, startMatch, setupKickoff, onGoal, afterGoal, endMatch, nextCupRound, setupPenalty, takePenalty, resolvePenalty, tickClock } from './match.js';
import { makeUI, updateScoreboard, showBanner, hideBanner, tickBanner, showMenu, hideMenu, showEndcard, hideEndcard, wireMenu, drawChargeBar, drawPassTarget, drawMatchTag, drawPaused, drawPenaltyAim } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const ui = makeUI();
const input = makeInput(canvas);
const audio = makeAudio();
const match = makeMatch();
const teams = makeTeams();
const ball = makeBall();
const particles = makeParticles();
const crowd = makeCrowd(Math.random);

const state = {
  mode: 'quick',
  difficulty: 'pro',
  onKickOff: () => kickOff(),
  onAgain: () => again(),
  onMenu: () => toMenu(),
};
wireMenu(ui, state);

let controlled = null;
let charge = 0;
let charging = false;
let chargeSource = null; // 'mouse' aims at the cursor, 'key' aims at the goal
let chargeTickLevel = 0;
let cheer = 0;
let time = 0;
let shotMode = null; // ?shot=menu|play|goal|fulltime — frozen scenes for screenshots
let demoBall = false;
let gkHoldTimer = 0;
let pendingPass = null; // { team, receiver } — a pass counts when the receiver traps it
let endcardShown = false;

function kickOff() {
  playClick(audio);
  hideMenu(ui);
  hideEndcard(ui);
  endcardShown = false;
  startMatch(match, teams, ball, state.mode, state.difficulty);
  controlled = pickControlled(teams, ball, null);
  if (controlled) controlled.controlled = true;
  if (match.mode === 'penalties') showBanner(ui, 'PENALTY SHOOTOUT — CLICK TO SHOOT', true);
  else showBanner(ui, 'KICK OFF!', true);
  playWhistle(audio, false);
}

function again() {
  playClick(audio);
  hideEndcard(ui);
  if (match.mode === 'cup' && match.cupContinues) {
    nextCupRound(match, teams, ball);
    controlled = pickControlled(teams, ball, null);
    if (controlled) controlled.controlled = true;
    showBanner(ui, `ROUND ${match.round} — KICK OFF!`, true);
  } else {
    kickOff();
  }
}

function toMenu() {
  playClick(audio);
  match.phase = 'menu';
  match.winner = null;
  endcardShown = false;
  hideEndcard(ui);
  showMenu(ui);
  hideBanner(ui);
  setupDemo();
}

function setupDemo() {
  resetPositions(teams, 'home');
  resetBall(ball);
  ball.owner = teams.home[4];
  teams.home[4].hasBall = true;
  demoBall = true;
}

// --- Shooting, passing, tackling ---------------------------------------------

function bestPassTarget(from) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teams.home) {
    if (mate === from || mate.index === 0) continue;
    const dx = mate.x - from.x;
    const dy = mate.y - from.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 420) continue;
    // Prefer team-mates ahead (toward the away goal) and roughly where we face.
    const forward = dx / (d || 1);
    const facing = Math.cos(from.facing) * (dx / d) + Math.sin(from.facing) * (dy / d);
    const score = forward * 1.4 + facing * 1.0 - d / 420;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function doPass(from) {
  const target = bestPassTarget(from);
  if (!target) return false;
  const tx = target.x + target.vx * 8;
  const ty = target.y + target.vy * 8;
  const d = Math.hypot(tx - ball.x, ty - ball.y);
  const angle = Math.atan2(ty - ball.y, tx - ball.x);
  // Power tuned so the ball ARRIVES at the target at a trappable speed:
  // rolling friction bleeds 0.015 of speed per pixel, so a ball kicked at
  // 4 + 0.015*d reaches the target at speed 4 instead of sailing past it.
  const power = Math.max(5, Math.min(11, 4 + 0.015 * d));
  from.hasBall = false;
  kickBall(ball, angle, power, 0.6, 0);
  ball.lastTouch = 'home';
  pendingPass = { team: 'home', receiver: target };
  playKick(audio, 0.4);
  spawnGrass(particles, ball.x, ball.y, 4);
  return true;
}

function doShoot(from, aimX, aimY, power01) {
  const goalX = PITCH.x + PITCH.w;
  const cy = PITCH.y + PITCH.h / 2;
  let angle;
  if (aimX !== null && aimY !== null) {
    angle = Math.atan2(aimY - from.y, aimX - from.x);
  } else {
    // Aim at the goal mouth, spreading the shot across it by facing.
    const spread = Math.sin(from.facing) * 34;
    angle = Math.atan2(cy + spread - from.y, goalX - from.x);
  }
  // Tired legs spray the shot wide.
  const error = (from.stamina < 30 ? 0.16 : 0.05) * (Math.random() - 0.5) * 2;
  angle += error;
  const power = 6.5 + power01 * 9;
  const lift = power01 * 5.5;
  from.hasBall = false;
  kickBall(ball, angle, power, lift, (Math.random() - 0.5) * 0.5);
  ball.lastTouch = 'home';
  match.stats.shotsHome += 1;
  playKick(audio, 0.5 + power01 * 0.5);
  spawnGrass(particles, ball.x, ball.y, 7);
  spawnBurst(particles, ball.x, ball.y, '#ffffff', 6);
}

function aiShoot(p, diff) {
  if (!p.hasBall || p.kickCooldown > 0) return;
  const goalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  const angle = Math.atan2(cy + (Math.random() - 0.5) * 70 - p.y, goalX - p.x)
    + (Math.random() - 0.5) * diff.shotError;
  const power = 8 + Math.random() * 5;
  p.hasBall = false;
  kickBall(ball, angle, power, 2 + Math.random() * 3, (Math.random() - 0.5) * 0.4);
  ball.lastTouch = p.team;
  if (p.team === 'away') match.stats.shotsAway += 1;
  else match.stats.shotsHome += 1;
  p.kickCooldown = 50;
  playKick(audio, 0.7);
}

function aiTackle(p) {
  if (!ball.owner || ball.owner.team === p.team) return;
  if (p.kickCooldown > 0) return;
  p.kickCooldown = 45;
  const owner = ball.owner;
  const d = Math.hypot(p.x - owner.x, p.y - owner.y);
  if (d > 30) return;
  // A tackle either wins the ball clean or knocks it loose.
  if (Math.random() < 0.55) {
    owner.hasBall = false;
    ball.owner = p;
    p.hasBall = true;
    ball.lastTouch = p.team;
    if (p.team === 'away') match.stats.tacklesAway += 1;
    else match.stats.tacklesHome += 1;
    spawnGrass(particles, ball.x, ball.y, 5);
  } else {
    owner.hasBall = false;
    kickBall(ball, Math.atan2(ball.y - p.y, ball.x - p.x) + (Math.random() - 0.5), 4.5, 1.5, 0);
    ball.lastTouch = owner.team;
    spawnGrass(particles, ball.x, ball.y, 8);
  }
}

// Who traps a loose ball? Anyone close when it is slow enough — or a keeper
// smothering a shot on his line.
function tryReceive() {
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 5 && ball.z < 12) {
    // A fast ball can still be caught by a goalkeeper standing in its path.
    for (const gk of [teams.home[0], teams.away[0]]) {
      if (gk.dive > 0) continue;
      const d = Math.hypot(gk.x - ball.x, gk.y - ball.y);
      const closing = (gk.team === 'home' && ball.vx < -1) || (gk.team === 'away' && ball.vx > 1);
      if (d < 26 && closing && ball.z < 18) {
        ball.owner = gk;
        gk.hasBall = true;
        ball.lastTouch = gk.team;
        gkHoldTimer = 0.9;
        match.stats.saves += 1;
        playKick(audio, 0.3);
        spawnBurst(particles, ball.x, ball.y, '#7ec8ff', 6);
        return;
      }
    }
    return;
  }
  if (speed > 5) return;
  for (const p of [...teams.home, ...teams.away]) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < 24) {
      ball.owner = p;
      p.hasBall = true;
      ball.lastTouch = p.team;
      // A pass counts when a team-mate of the passer traps it: the ball
      // found a shirt of the right colour, even if it was not the exact
      // team-mate the passer had in mind.
      if (pendingPass && p.team === pendingPass.team) {
        if (p.team === 'home') match.stats.passesHome += 1;
        else match.stats.passesAway += 1;
        pendingPass = null;
      }
      return;
    }
  }
}

function releaseGoalkeeperBall(dt) {
  if (!ball.owner || ball.owner.index !== 0) return;
  gkHoldTimer -= dt;
  if (gkHoldTimer > 0) return;
  const gk = ball.owner;
  const dir = gk.team === 'home' ? 1 : -1;
  const mates = (gk.team === 'home' ? teams.home : teams.away).filter((p) => p.index !== 0);
  const target = mates[Math.floor(Math.random() * mates.length)];
  const angle = Math.atan2(target.y - gk.y, target.x - gk.x);
  gk.hasBall = false;
  kickBall(ball, angle, 8, 3, 0);
  ball.lastTouch = gk.team;
  playKick(audio, 0.5);
}

// --- Goals --------------------------------------------------------------------

function checkGoal() {
  const goal = updateBall(ball, 1 / 60);
  if (match.phase !== 'play' || goal === 0) return;
  const scoringTeam = goal === 1 ? 'home' : 'away'; // home attacks right
  onGoal(match, teams, ball, scoringTeam);
  cheer = 1;
  const gx = goal === 1 ? PITCH.x + PITCH.w : PITCH.x;
  spawnConfetti(particles, gx, PITCH.y + PITCH.h / 2, 110);
  spawnRing(particles, gx, PITCH.y + PITCH.h / 2, '#ffd94d');
  playHorn(audio);
  playCheer(audio, 3);
  showBanner(ui, match.message);
  if (match.mode === 'practice') {
    // Practice never ends: celebrate, then kick off again.
    setTimeout(() => { if (match.phase === 'goal') afterGoal(match, teams, ball); }, 2200);
  }
}

// --- Screenshot scenes ---------------------------------------------------------

function applyShotScene() {
  const params = new URLSearchParams(location.search);
  shotMode = params.get('shot');
  if (!shotMode) return;
  hideMenu(ui);
  if (shotMode === 'menu') {
    showMenu(ui);
    setupDemo();
    return;
  }
  startMatch(match, teams, ball, 'quick', 'pro');
  controlled = pickControlled(teams, ball, null);
  if (controlled) controlled.controlled = true;
  if (shotMode === 'play') {
    match.scoreHome = 1;
    match.scoreAway = 0;
    match.clock = 63;
    // Set a live attack: our striker carries the ball into the box.
    const st = teams.home[4];
    st.x = PITCH.x + PITCH.w - 210;
    st.y = PITCH.y + PITCH.h / 2 - 40;
    st.hasBall = true;
    ball.owner = st;
    ball.x = st.x + 16;
    ball.y = st.y;
    teams.away[1].x = st.x + 40; teams.away[1].y = st.y - 30;
    teams.away[2].x = st.x + 60; teams.away[2].y = st.y + 46;
    teams.away[0].x = PITCH.x + PITCH.w - 18; teams.away[0].y = PITCH.y + PITCH.h / 2 + 10;
    match.phase = 'play';
    match.phaseTime = 0;
  } else if (shotMode === 'goal') {
    match.scoreHome = 2;
    match.scoreAway = 1;
    match.clock = 41;
    // The ball belongs in the net for this scene, not at the centre spot.
    ball.owner = null;
    teams.home.forEach((p) => { p.hasBall = false; });
    ball.x = PITCH.x + PITCH.w + 8;
    ball.y = PITCH.y + PITCH.h / 2 - 10;
    ball.vx = 0; ball.vy = 0;
    onGoal(match, teams, ball, 'home');
    cheer = 1;
    spawnConfetti(particles, PITCH.x + PITCH.w, PITCH.y + PITCH.h / 2, 110);
    showBanner(ui, match.message);
    playCheer(audio, 3);
  } else if (shotMode === 'fulltime') {
    match.scoreHome = 3;
    match.scoreAway = 2;
    match.clock = 0;
    match.stats.shotsHome = 9; match.stats.shotsAway = 6;
    match.stats.passesHome = 24; match.stats.passesAway = 19;
    match.stats.tacklesHome = 7; match.stats.tacklesAway = 5;
    match.stats.possessionHome = 96; match.stats.possessionAway = 74;
    match.stats.saves = 3;
    endMatch(match);
    showEndcard(ui, match);
    endcardShown = true;
  }
  updateScoreboard(ui, match);
}

// --- The loop ------------------------------------------------------------------

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  cheer = Math.max(0, cheer - dt * 0.22);
  update(dt);
  draw();
  endFrame(input);
  requestAnimationFrame(frame);
}

function update(dt) {
  tickBanner(ui, dt);
  updateParticles(particles, dt);

  if (wasPressed(input, 'mute')) toggleMute(audio);
  if (match.phase === 'menu') {
    updateDemo(dt);
    return;
  }
  // Pause works in every live phase (play, goal celebration, kickoff and
  // penalties) and resumes exactly where it left off.
  if (wasPressed(input, 'pause') && ['play', 'goal', 'kickoff', 'penalties', 'paused'].includes(match.phase)) {
    if (match.phase === 'paused') match.phase = match.pausedFrom || 'play';
    else { match.pausedFrom = match.phase; match.phase = 'paused'; }
  }
  if (match.phase === 'paused') return;
  if (match.phase === 'fulltime') return;

  const diff = DIFFICULTY[match.difficulty];

  if (match.phase === 'kickoff') {
    match.phaseTime += dt;
    if (match.phaseTime > 1.1) { match.phase = 'play'; hideBanner(ui); playWhistle(audio, false); }
    return;
  }
  if (match.phase === 'goal') {
    // In a screenshot scene the celebration freezes so the shot stays framed.
    if (!shotMode) {
      match.phaseTime += dt;
      if (match.phaseTime > 2.4) afterGoal(match, teams, ball);
    }
    updatePlayers(teams, ball, null, diff, dt, hooks());
    return;
  }
  if (match.phase === 'penalties') {
    updatePenalties(dt, diff);
    return;
  }

  // Play.
  tickClock(match, dt, ball);
  if (match.phase !== 'play') {
    // The clock just hit zero: full time.
    if (match.phase === 'fulltime' && !endcardShown) {
      endcardShown = true;
      playWhistle(audio, true);
      playCheer(audio, 2);
      showEndcard(ui, match);
    }
    return;
  }

  // Switch control to whoever should have the ball.
  const next = pickControlled(teams, ball, controlled);
  if (next !== controlled) {
    if (controlled) controlled.controlled = false;
    controlled = next;
    if (controlled) controlled.controlled = true;
  }

  // Human input: move, sprint, pass, charge + release a shot.
  if (controlled) {
    const mv = moveVector(input);
    const sprinting = isDown(input, 'sprint');
    updateControlled(controlled, mv, sprinting, dt, { spawnGrass: (x, y, n) => spawnGrass(particles, x, y, n) });
    if (controlled.hasBall) {
      if (wasPressed(input, 'pass') || input.mouse.rightClicked) doPass(controlled);
      const wantCharge = isDown(input, 'shoot') || input.mouse.down;
      if (wantCharge && !charging) {
        charging = true;
        charge = 0;
        chargeTickLevel = 0;
        // Remember how the shot started: a mouse charge aims at the cursor,
        // a keyboard charge aims at the goal mouth.
        chargeSource = input.mouse.down ? 'mouse' : 'key';
      }
      if (charging) {
        charge = Math.min(1, charge + dt / 0.9);
        const level = Math.floor(charge * 4);
        if (level > chargeTickLevel) { chargeTickLevel = level; playChargeTick(audio, charge); }
        if (!wantCharge) {
          if (chargeSource === 'mouse') doShoot(controlled, input.mouse.x, input.mouse.y, charge);
          else doShoot(controlled, null, null, charge);
          charging = false;
          charge = 0;
          chargeSource = null;
        }
      }
    } else {
      charging = false;
      charge = 0;
      // Pressing without the ball: sprint into the carrier to win it back.
      if (ball.owner && ball.owner.team === 'away') {
        const d = Math.hypot(controlled.x - ball.owner.x, controlled.y - ball.owner.y);
        if (d < 26 && wasPressed(input, 'pass')) aiTackle(controlled);
      }
    }
  }

  updatePlayers(teams, ball, controlled, diff, dt, hooks());
  checkGoal();
  tryReceive();
  releaseGoalkeeperBall(dt);
  updateScoreboard(ui, match);
}

function hooks() {
  return {
    tryShoot: (p, diff) => aiShoot(p, diff),
    tryTackle: (p) => aiTackle(p),
    onGoalkeeperDive: (p) => { spawnSweat(particles, p.x, p.y); },
    pendingPass,
  };
}

function updateDemo(dt) {
  const diff = DIFFICULTY.pro;
  updatePlayers(teams, ball, null, diff, dt, {
    tryShoot: (p, d) => aiShoot(p, d),
    tryTackle: (p) => aiTackle(p),
    onGoalkeeperDive: () => {},
    demo: true,
  });
  const goal = updateBall(ball, dt);
  if (goal !== 0) {
    // A demo goal just resets the kickoff; the phase stays 'menu' so the
    // title screen never drops out from under the player.
    const taker = resetPositions(teams, goal === 1 ? 'away' : 'home');
    resetBall(ball);
    ball.owner = taker;
    taker.hasBall = true;
  }
  tryReceive();
  releaseGoalkeeperBall(dt);
}

function updatePenalties(dt, diff) {
  const pen = match.pen;
  if (!pen) return;
  if (pen.stage === 'aim') {
    // The away team's kicks are taken by the AI after a beat.
    if (pen.turn === 'away') {
      pen.aimTimer = (pen.aimTimer || 0) + dt;
      if (pen.aimTimer > 1.1) {
        pen.aimTimer = 0;
        const aimY = (Math.random() - 0.5) * 84;
        takePenalty(match, ball, 0, aimY);
        playKick(audio, 0.8);
      }
    } else if (input.mouse.clicked) {
      const goalX = PITCH.x;
      const cy = PITCH.y + PITCH.h / 2;
      const aimY = Math.max(-46, Math.min(46, input.mouse.y - cy));
      takePenalty(match, ball, 0, aimY);
      playKick(audio, 0.8);
    }
    return;
  }
  // Flight: wait for the ball to settle, then resolve the kick.
  updateBall(ball, dt);
  updateParticles(particles, dt);
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 0.6 || ball.x < PITCH.x - 20 || ball.x > PITCH.x + PITCH.w + 20) {
    const finished = resolvePenalty(match);
    updateScoreboard(ui, match);
    if (finished) {
      endcardShown = true;
      playWhistle(audio, true);
      showEndcard(ui, match);
      return;
    }
    const scored = pen.result === 'goal';
    showBanner(ui, scored ? 'GOAL!' : pen.result === 'saved' ? 'SAVED!' : 'MISS!', true);
    if (scored) { cheer = 1; playCheer(audio, 2); spawnConfetti(particles, PITCH.x + PITCH.w / 2, PITCH.y + 60, 60); }
    setupPenalty(match, teams, ball, pen.turn === 'home' ? 'away' : 'home');
  }
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  // Stands first, then the pitch, then the goals.
  ctx.fillStyle = '#0a2e16';
  ctx.fillRect(0, 0, W, H);
  drawCrowd(ctx, crowd, time, cheer);
  drawPitch(ctx);
  drawGoals(ctx);
  // Pass lane, then players, then the ball, then particles.
  if (match.phase === 'play' && controlled && controlled.hasBall && (isDown(input, 'pass'))) {
    drawPassTarget(ctx, controlled, bestPassTarget(controlled));
  }
  drawPlayers(ctx, teams, time);
  drawBall(ctx, ball);
  drawParticles(ctx, particles);
  if (controlled && charging) drawChargeBar(ctx, controlled, charge);
  if (match.phase === 'play' || match.phase === 'kickoff' || match.phase === 'goal') drawMatchTag(ctx, match);
  if (match.phase === 'penalties') drawPenaltyAim(ctx, match, input.mouse);
  if (match.phase === 'paused') drawPaused(ctx, W, H);
}

// --- Boot ----------------------------------------------------------------------

function boot() {
  match.phase = 'menu';
  setupDemo();
  showMenu(ui);
  updateScoreboard(ui, match);
  applyShotScene();
  // Test hooks: the VM's play-tests drive the game through these.
  window.__game = { match, teams, ball, state, input, ui, crowd, particles };
  window.__ready = true;
  requestAnimationFrame(frame);
}

boot();
