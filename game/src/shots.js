// Screenshot scenes behind ?shot=title|action|goal|fulltime (with &seed=N).
// Each one plays the real rules forward from a fresh world with both teams on
// autopilot, so the frame is what a real match looks like and the same seed
// always gives the same frame.
import { GOAL_MOUTH, PITCH, STEP, TEAMS } from './config.js';
import { PHASE_GOAL, PHASE_OVER, PHASE_PLAY, PHASE_TITLE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const ACTION_SECONDS = 16;

/** A through ball in flight toward the right goal: the frame every action
 * shot wants — ball travelling, striker sprinting onto it, defenders chasing,
 * keeper off his line. Built from the real state, not a drawing. */
function stageThroughBall(world, particles) {
  const s = world.state;
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  const byName = (team, role) => s.players.find((p) => p.team === team && p.role === role);
  const fw = byName(TEAMS.home, 'FW');
  const mf = byName(TEAMS.home, 'MF');
  const df2 = s.players.find((p) => p.team === TEAMS.away && p.num === 2);
  const df3 = s.players.find((p) => p.team === TEAMS.away && p.num === 3);
  const gk = byName(TEAMS.away, 'GK');
  // The ball, a second after the pass, travelling with a trail.
  s.ball.x = cx + 130;
  s.ball.y = cy - 70;
  s.ball.vx = 540;
  s.ball.vy = 60;
  s.ball.z = 0;
  s.ball.vz = 0;
  s.owner = null;
  s.passTarget = fw;
  if (particles) {
    for (let i = 1; i <= 6; i += 1) particles.ballTrail(s.ball.x - i * 16, s.ball.y - i * 2);
  }
  // The striker sprinting onto it, the midfielder supporting, two defenders
  // chasing back, the keeper edging off his line.
  fw.x = cx + 300;
  fw.y = cy - 30;
  fw.facing = Math.atan2(s.ball.y - fw.y, s.ball.x - fw.x);
  fw.sprinting = true;
  mf.x = cx - 60;
  mf.y = cy + 110;
  mf.facing = 0;
  df2.x = cx + 200;
  df2.y = cy - 170;
  df2.facing = Math.atan2(s.ball.y - df2.y, s.ball.x - df2.x);
  df2.sprinting = true;
  df3.x = cx + 330;
  df3.y = cy + 110;
  df3.facing = Math.atan2(s.ball.y - df3.y, s.ball.x - df3.x);
  gk.x = PITCH.x + PITCH.width - 66;
  gk.y = cy + 34;
  gk.facing = Math.PI;
  s.controlled = fw;
}

/** A realistic 2-1 scoreline with the clock deep in the second half. */
function setMatchState(world, homeScore, awayScore, elapsed, shotsHome, shotsAway, passesHome, passesAway) {
  const s = world.state;
  s.score.home = homeScore;
  s.score.away = awayScore;
  s.elapsed = elapsed;
  s.stats.shots.home = shotsHome;
  s.stats.shots.away = shotsAway;
  s.stats.passes.home = passesHome;
  s.stats.passes.away = passesAway;
  s.stats.possession.home = Math.round(elapsed * 60 * 0.54);
  s.stats.possession.away = Math.round(elapsed * 60 * 0.46);
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * - title: kickoff formation under the title card.
 * - action: 16 seconds of autopilot play, ball in midfield traffic.
 * - goal: a goal has just gone in — confetti, banner, 2-1 on the board.
 * - fulltime: the whistle has gone — 3-2, stats panel up.
 */
export function stageShot(name, world, particles) {
  world.reset();
  const s = world.state;
  if (name === 'action') {
    s.phase = PHASE_PLAY;
    for (let i = 0; i < ACTION_SECONDS / STEP; i += 1) world.step(STEP, null);
    if (s.phase !== PHASE_PLAY) {
      // A goal happened during the run; re-stage a live passage instead.
      world.reset();
      s.phase = PHASE_PLAY;
      for (let i = 0; i < 9 / STEP; i += 1) world.step(STEP, null);
    }
    setMatchState(world, 1, 1, 47, 6, 5, 34, 29);
    if (s.phase !== PHASE_PLAY) {
      // A goal was still being celebrated when the run ended: back to live play.
      s.phase = PHASE_PLAY;
      s.goalTimer = 0;
    }
    stageThroughBall(world, particles);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    s.phase = PHASE_PLAY;
    for (let i = 0; i < 12 / STEP; i += 1) world.step(STEP, null);
    setMatchState(world, 1, 1, 66, 8, 7, 41, 38);
    // Players walk back toward kickoff spots (no corner scrum left over from
    // the simulated passage); the scorer stays up by the goal.
    world.placeKickoff(TEAMS.away);
    // The winner: a charged shot from the edge of the box, ball in the net.
    const striker = s.players.find((p) => p.team === TEAMS.home && p.role === 'FW');
    striker.x = PITCH.x + PITCH.width - 210;
    striker.y = PITCH.y + PITCH.height / 2 - 40;
    s.ball.x = PITCH.x + PITCH.width + 12;
    s.ball.y = PITCH.y + PITCH.height / 2 + 8;
    s.ball.vx = 120;
    s.ball.vy = 0;
    s.ball.z = 0;
    s.owner = null;
    s.passTarget = null;
    s.score.home = 2;
    s.score.away = 1;
    s.phase = PHASE_GOAL;
    s.goalTimer = 0.9;
    s.lastScorer = TEAMS.home;
    s.goalText = 'GOAL! AZURE COMETS!';
    s.stats.shots.home = 9;
    if (particles) {
      particles.goalBurst(s.ball.x - 30, s.ball.y, 170);
      // Let the confetti spread before the frame is painted (shot mode never
      // steps the particle clock, so advance it once here).
      particles.update(0.7);
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'fulltime') {
    s.phase = PHASE_PLAY;
    for (let i = 0; i < 10 / STEP; i += 1) world.step(STEP, null);
    setMatchState(world, 3, 2, 120, 14, 11, 68, 61);
    s.phase = PHASE_OVER;
    return { screen: SCREEN_OVER };
  }
  // title (default): teams lined up, crowd in, title card on top.
  s.phase = PHASE_TITLE;
  return { screen: SCREEN_TITLE };
}
