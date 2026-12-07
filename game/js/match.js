// match.js — the match itself: clock, score, modes, kickoffs, penalties, stats.
// One clear job: own the rules and the scoreboard; rendering lives in ui.js.

import { PITCH } from './pitch.js';
import { resetPositions } from './players.js';
import { resetBall, kickBall } from './ball.js';

export const MODES = {
  quick: { label: 'Quick Match', length: 90 },
  cup: { label: 'Cup Run', length: 90, rounds: 3 },
  penalties: { label: 'Penalty Shootout', length: 0 },
  practice: { label: 'Practice', length: 0 },
};

export function makeMatch() {
  return {
    mode: 'quick',
    difficulty: 'pro',
    phase: 'menu', // menu | kickoff | play | goal | fulltime | penalties | paused
    phaseTime: 0,
    clock: 90, // seconds left in the match
    scoreHome: 0,
    scoreAway: 0,
    round: 1,
    cupWins: 0,
    kickoffTeam: 'home',
    stats: {
      shotsHome: 0, shotsAway: 0,
      passesHome: 0, passesAway: 0,
      tacklesHome: 0, tacklesAway: 0,
      possessionHome: 0, possessionAway: 0,
      saves: 0,
    },
    pen: null, // penalty shootout state
    pausedFrom: null,
    winner: null,
    message: '',
  };
}

export function startMatch(match, teams, ball, mode, difficulty) {
  match.mode = mode;
  match.difficulty = difficulty;
  match.scoreHome = 0;
  match.scoreAway = 0;
  match.round = 1;
  match.cupWins = 0;
  match.kickoffTeam = 'home';
  match.winner = null;
  match.stats = {
    shotsHome: 0, shotsAway: 0,
    passesHome: 0, passesAway: 0,
    tacklesHome: 0, tacklesAway: 0,
    possessionHome: 0, possessionAway: 0,
    saves: 0,
  };
  match.clock = MODES[mode].length;
  if (mode === 'penalties') {
    startPenalties(match, teams, ball);
    return;
  }
  match.phase = 'kickoff';
  match.phaseTime = 0;
  setupKickoff(match, teams, ball, 'home');
}

export function setupKickoff(match, teams, ball, team) {
  match.kickoffTeam = team;
  const taker = resetPositions(teams, team);
  resetBall(ball, PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
  ball.owner = taker;
  ball.lastTouch = team;
  taker.hasBall = true;
  match.phase = 'kickoff';
  match.phaseTime = 0;
}

// A goal was scored: credit it, celebrate, then kick off again (or end).
export function onGoal(match, teams, ball, scoringTeam) {
  if (scoringTeam === 'home') match.scoreHome += 1;
  else match.scoreAway += 1;
  match.phase = 'goal';
  match.phaseTime = 0;
  match.message = scoringTeam === 'home' ? 'GOAL! AZURE FC SCORES!' : 'GOAL! CRIMSON ROVERS SCORES!';
  // The team that conceded kicks off.
  match.nextKickoff = scoringTeam === 'home' ? 'away' : 'home';
}

export function afterGoal(match, teams, ball) {
  if (match.clock <= 0) { endMatch(match); return; }
  setupKickoff(match, teams, ball, match.nextKickoff || 'home');
}

export function endMatch(match) {
  match.phase = 'fulltime';
  match.phaseTime = 0;
  if (match.scoreHome > match.scoreAway) match.winner = 'home';
  else if (match.scoreAway > match.scoreHome) match.winner = 'away';
  else match.winner = 'draw';
  if (match.mode === 'cup') {
    if (match.winner === 'home') {
      match.cupWins += 1;
      if (match.round < MODES.cup.rounds) {
        match.round += 1;
        match.cupContinues = true;
      } else {
        match.cupWon = true;
      }
    } else {
      match.cupContinues = false;
    }
  }
}

export function nextCupRound(match, teams, ball) {
  match.scoreHome = 0;
  match.scoreAway = 0;
  match.clock = MODES.cup.length;
  match.winner = null;
  match.cupContinues = false;
  setupKickoff(match, teams, ball, 'home');
}

// --- Penalties ---------------------------------------------------------------

export function startPenalties(match, teams, ball) {
  match.phase = 'penalties';
  match.phaseTime = 0;
  match.pen = {
    kicksHome: 0, kicksAway: 0,
    goalsHome: 0, goalsAway: 0,
    turn: 'home', // who is shooting now
    stage: 'aim', // aim | flight | done
    aimX: 0, aimY: 0,
    shooter: null,
    keeper: null,
    result: '',
  };
  setupPenalty(match, teams, ball, 'home');
}

export function setupPenalty(match, teams, ball, turn) {
  const pen = match.pen;
  pen.turn = turn;
  pen.stage = 'aim';
  pen.result = '';
  // Only the shooter and the keeper are on the pitch for a penalty.
  const shootingTeam = turn === 'home' ? teams.home : teams.away;
  const defendingTeam = turn === 'home' ? teams.away : teams.home;
  const shooter = shootingTeam[4];
  const keeper = defendingTeam[0];
  const goalX = turn === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  shooter.x = goalX + (turn === 'home' ? -130 : 130);
  shooter.y = cy;
  shooter.vx = 0; shooter.vy = 0;
  shooter.facing = turn === 'home' ? 0 : Math.PI;
  keeper.x = goalX + (turn === 'home' ? -16 : 16);
  keeper.y = cy;
  keeper.vx = 0; keeper.vy = 0;
  keeper.dive = 0;
  // Park everyone else along the edge of the box, watching.
  for (const team of [teams.home, teams.away]) {
    for (const p of team) {
      if (p === shooter || p === keeper) continue;
      p.x = PITCH.x + PITCH.w / 2 + (p.index - 2) * 46;
      p.y = PITCH.y + PITCH.h - 24;
      p.vx = 0; p.vy = 0;
    }
  }
  resetBall(ball, goalX + (turn === 'home' ? -104 : 104), cy);
  ball.owner = shooter;
  ball.lastTouch = turn;
  shooter.hasBall = true;
  pen.shooter = shooter;
  pen.keeper = keeper;
  pen.aimX = 0;
  pen.aimY = 0;
}

// The shooter picks a corner; the keeper guesses one. Returns the outcome.
export function takePenalty(match, ball, aimX, aimY) {
  const pen = match.pen;
  if (pen.stage !== 'aim') return null;
  pen.stage = 'flight';
  pen.aimX = aimX;
  pen.aimY = aimY;
  const goalX = pen.turn === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  // The keeper dives toward a guessed corner; a perfect corner beats any guess.
  const guess = (Math.random() - 0.5) * 2;
  const cornerQuality = Math.abs(aimY) / 48; // 0 centre, 1 top/bottom corner
  const keeperBeats = Math.abs(guess - aimY / 48) < 0.45 && cornerQuality < 0.82;
  const dir = pen.turn === 'home' ? 1 : -1;
  if (keeperBeats) {
    // Saved: the keeper dives and the ball is pushed away.
    pen.keeper.dive = 24;
    pen.keeper.diveDir = Math.atan2(aimY * 0.9, dir * 30);
    kickBall(ball, Math.atan2(aimY, dir * 100), 7, 2.5, 0);
    pen.result = 'saved';
  } else {
    kickBall(ball, Math.atan2(aimY, dir * 100), 12.5, 3.2, (Math.random() - 0.5) * 0.4);
    pen.result = 'goal';
  }
  pen.shooter.hasBall = false;
  return pen.result;
}

export function resolvePenalty(match) {
  const pen = match.pen;
  if (pen.result === 'goal') {
    if (pen.turn === 'home') { pen.goalsHome += 1; match.scoreHome += 1; }
    else { pen.goalsAway += 1; match.scoreAway += 1; }
  }
  if (pen.turn === 'home') pen.kicksHome += 1;
  else pen.kicksAway += 1;
  // Five kicks each, then sudden death if level.
  const done = pen.kicksHome >= 5 && pen.kicksAway >= 5
    && pen.kicksHome === pen.kicksAway;
  const earlyWin = pen.kicksHome >= 3 && pen.kicksAway >= 3
    && Math.abs(pen.goalsHome - pen.goalsAway) > (5 - Math.min(pen.kicksHome, pen.kicksAway));
  if (done || earlyWin) {
    match.phase = 'fulltime';
    match.phaseTime = 0;
    match.winner = pen.goalsHome > pen.goalsAway ? 'home'
      : pen.goalsAway > pen.goalsHome ? 'away' : 'draw';
    match.message = match.winner === 'home' ? 'AZURE FC WIN THE SHOOTOUT!'
      : match.winner === 'away' ? 'CRIMSON ROVERS WIN THE SHOOTOUT!' : 'DEAD LEVEL AFTER 5 KICKS EACH!';
    return true;
  }
  return false;
}

// --- Clock -------------------------------------------------------------------

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function tickClock(match, dt, ball) {
  if (match.mode === 'practice' || match.mode === 'penalties') return;
  match.clock -= dt;
  if (ball.owner) {
    if (ball.owner.team === 'home') match.stats.possessionHome += dt;
    else match.stats.possessionAway += dt;
  }
  if (match.clock <= 0) {
    match.clock = 0;
    endMatch(match);
  }
}

export function matchTitle(match) {
  if (match.mode === 'cup') return `Cup Run — Round ${match.round} of 3`;
  return MODES[match.mode].label;
}
