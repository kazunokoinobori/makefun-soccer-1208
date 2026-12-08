// Team brains. Every outfield player that is not the human's controlled one
// runs this: chase the ball, hold a shifted formation spot, dribble, pass
// under pressure and shoot in range. Goalkeepers track the ball on their line
// and rush a close ball. The same brain drives both teams, so the demo
// autopilot and the staged screenshots play a fair game.
import { FORMATION, GOAL_MOUTH, PITCH, TUNING } from './config.js';

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function toward(from, to, out) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) {
    out.x = 0;
    out.y = 0;
  } else {
    out.x = dx / d;
    out.y = dy / d;
  }
  return d;
}

/** The team's home spot for a role, mirrored for the away side. */
export function formationSpot(team, roleIndex, ball) {
  const f = FORMATION[roleIndex];
  const ownGoalX = team.attackX === 1 ? PITCH.x : PITCH.x + PITCH.width;
  const attackSign = team.attackX;
  const fx = f.x * attackSign;
  const x = ownGoalX + fx * PITCH.width;
  // The whole shape leans toward the ball: support play, not statues.
  const leanX = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.28;
  const leanY = (ball.y - (PITCH.y + PITCH.height / 2)) * 0.34;
  return {
    x: Math.max(PITCH.x + 24, Math.min(PITCH.x + PITCH.width - 24, x + leanX)),
    y: Math.max(PITCH.y + 24, Math.min(PITCH.y + PITCH.height - 24, PITCH.y + f.y * PITCH.height + leanY)),
  };
}

function goalTarget(team) {
  const gx = team.attackX === 1 ? PITCH.x + PITCH.width : PITCH.x;
  return { x: gx, y: PITCH.y + PITCH.height / 2 };
}

function nearestOpponent(player, opponents) {
  let best = null;
  let bestD = Infinity;
  for (const o of opponents) {
    const d = dist(player, o);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return { player: best, dist: bestD };
}

/**
 * Decide one AI player's move for this step. Returns {mx, my, sprint, shoot,
 * passTo} where passTo is a teammate or null.
 */
export function decideAI(player, world) {
  const team = player.team;
  const mates = world.players.filter((p) => p.team === team && p !== player);
  const foes = world.players.filter((p) => p.team !== team);
  const ball = world.ball;
  const out = { mx: 0, my: 0, sprint: false, shoot: false, passTo: null };
  const move = { x: 0, y: 0 };

  if (player.role === 'GK') {
    const ownGoalX = team.attackX === 1 ? PITCH.x + 18 : PITCH.x + PITCH.width - 18;
    const goalLineX = team.attackX === 1 ? PITCH.x : PITCH.x + PITCH.width;
    const cy = PITCH.y + PITCH.height / 2;
    const guardY = cy + (ball.y - cy) * 0.85;
    const ballClose = dist(player, ball) < 120 && Math.abs(ball.x - ownGoalX) < 190;
    if (world.owner === player) {
      // A keeper with the ball clears it upfield at once.
      out.passTo = mates.reduce((best, m) => (m.x * team.attackX > best.x * team.attackX ? m : best), mates[0]);
      return out;
    }
    // A shot flying at the goal: project the ball's line to the goal line and
    // sprint to cut it off. Standing on the ball's own height leaves the far
    // post wide open; the projection is what a keeper actually does.
    const approaching = ball.vx * -team.attackX > 150;
    if (approaching && Math.abs(ball.x - ownGoalX) < 460 && Math.abs(ball.vx) > 50) {
      const t = (goalLineX - ball.x) / ball.vx;
      if (t >= 0 && t < 2) {
        const yAtGoal = ball.y + ball.vy * t;
        const targetY = Math.max(cy - GOAL_MOUTH / 2 + 8, Math.min(cy + GOAL_MOUTH / 2 - 8, yAtGoal));
        toward(player, { x: ownGoalX, y: targetY }, move);
        out.mx = move.x;
        out.my = move.y;
        out.sprint = true;
        return out;
      }
    }
    if (ballClose) {
      toward(player, ball, move);
      out.sprint = true;
    } else {
      toward(player, { x: ownGoalX, y: guardY }, move);
      if (dist(player, { x: ownGoalX, y: guardY }) < 6) {
        move.x = 0;
        move.y = 0;
      }
    }
    out.mx = move.x;
    out.my = move.y;
    return out;
  }

  const hasBall = world.owner === player;
  if (hasBall) {
    const target = goalTarget(team);
    const dGoal = dist(player, target);
    const press = nearestOpponent(player, foes);
    const heldFor = world.time - (player.receivedAt ?? -10);
    const mouthY = PITCH.y + PITCH.height / 2 + (Math.random() < 0.5 ? -1 : 1) * (GOAL_MOUTH / 2 - 18);
    const offCentre = Math.abs(player.y - (PITCH.y + PITCH.height / 2));
    // A shot needs a settled touch and a real angle: close in, anything goes;
    // further out, only from a central position, or the keeper is beaten by
    // far-post shots from wide areas every time.
    if (heldFor > 0.5 && dGoal < TUNING.aiShootRange && (dGoal < 200 || offCentre < 200)) {
      out.shoot = true;
      out.shootTarget = { x: target.x, y: mouthY };
      return out;
    }
    // Settle first: a player who has just received the ball dribbles, so the
    // game is not a pass ping-pong.
    if (press.dist < TUNING.aiPassPressure && heldFor > TUNING.passSettle && mates.length > 0) {
      // Pass to the mate furthest upfield who is not marked.
      let bestMate = null;
      let bestScore = -Infinity;
      for (const m of mates) {
        const forward = m.x * team.attackX;
        const nearestFoe = nearestOpponent(m, foes).dist;
        const score = forward * 0.6 + nearestFoe - dist(player, m) * 0.2;
        if (score > bestScore) {
          bestScore = score;
          bestMate = m;
        }
      }
      if (bestMate) {
        out.passTo = bestMate;
        return out;
      }
    }
    // Dribble: toward goal, but steer around the nearest defender.
    toward(player, target, move);
    if (press.player && press.dist < 70) {
      const px = press.player.x - player.x;
      const py = press.player.y - player.y;
      const len = Math.hypot(px, py) || 1;
      move.x += (-py / len) * 0.8;
      move.y += (px / len) * 0.8;
      const l = Math.hypot(move.x, move.y) || 1;
      move.x /= l;
      move.y /= l;
    }
    out.mx = move.x;
    out.my = move.y;
    out.sprint = dGoal > 320 && player.stamina > 25;
    return out;
  }

  // Off the ball: the closest outfield player presses, the rest hold shape.
  const chasers = mates.filter((m) => m.role !== 'GK');
  const isChaser = chasers.every((m) => dist(m, ball) >= dist(player, ball) - 1) || world.owner?.team !== team;
  const ballLoose = world.owner === null;
  const opponentsHaveIt = world.owner !== null && world.owner.team !== team;
  if ((isChaser || dist(player, ball) < 60) && (ballLoose || opponentsHaveIt)) {
    const lead = { x: ball.x + ball.vx * 0.18, y: ball.y + ball.vy * 0.18 };
    toward(player, lead, move);
    out.sprint = dist(player, ball) > 130 && player.stamina > 20;
  } else {
    const spot = formationSpot(team, player.roleIndex, ball);
    const d = toward(player, spot, move);
    if (d < 10) {
      move.x = 0;
      move.y = 0;
    }
  }
  out.mx = move.x;
  out.my = move.y;
  return out;
}
