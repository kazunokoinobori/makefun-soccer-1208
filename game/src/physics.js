// Ball and player physics: acceleration, friction, wall bounces, goal-post
// bounces, tackles and the goal-line test. Pure functions over the world state.
import { BALL_RADIUS, GOAL_DEPTH, GOAL_MOUTH, PITCH, PLAYER_RADIUS, TUNING } from './config.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Move one player toward `move` (unit vector) at the given speed. */
export function stepPlayer(p, move, speed, dt) {
  p.vx += move.x * TUNING.accel * dt;
  p.vy += move.y * TUNING.accel * dt;
  const damp = Math.exp(-TUNING.friction * dt);
  p.vx *= damp;
  p.vy *= damp;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > speed) {
    p.vx = (p.vx / sp) * speed;
    p.vy = (p.vy / sp) * speed;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
  p.y = clamp(p.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
  if (Math.hypot(p.vx, p.vy) > 20) p.facing = Math.atan2(p.vy, p.vx);
}

/** Keep players from overlapping: push both apart along the line between them. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

const POSTS = [
  { x: PITCH.x, y: PITCH.y + PITCH.height / 2 - GOAL_MOUTH / 2 },
  { x: PITCH.x, y: PITCH.y + PITCH.height / 2 + GOAL_MOUTH / 2 },
  { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 - GOAL_MOUTH / 2 },
  { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 + GOAL_MOUTH / 2 },
];

/**
 * Advance the ball one step. Returns 'home' | 'away' when it fully crosses a
 * goal line inside the mouth, else null. The touchlines bounce (arena rules);
 * the goal lines let the ball through only inside the mouth.
 */
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-TUNING.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < TUNING.ballStop) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Vertical velocity is the shot's rise: gravity pulls it back to the ground.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 520 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const cy = PITCH.y + PITCH.height / 2;
  const inMouth = Math.abs(ball.y - cy) < GOAL_MOUTH / 2 - BALL_RADIUS;
  const top = PITCH.y + BALL_RADIUS;
  const bottom = PITCH.y + PITCH.height - BALL_RADIUS;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.72;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }
  // Goal posts: small circles the ball bounces off.
  for (const post of POSTS) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.hypot(dx, dy);
    const min = BALL_RADIUS + 4;
    if (d > 0.01 && d < min) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.8;
        ball.vy *= 0.8;
      }
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
    }
  }
  const left = PITCH.x - GOAL_DEPTH;
  const right = PITCH.x + PITCH.width + GOAL_DEPTH;
  if (!inMouth) {
    if (ball.x < PITCH.x + BALL_RADIUS) {
      ball.x = PITCH.x + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.72;
    } else if (ball.x > PITCH.x + PITCH.width - BALL_RADIUS) {
      ball.x = PITCH.x + PITCH.width - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.72;
    }
  } else {
    if (ball.x < left) return 'away'; // ball entered the left goal: away scores
    if (ball.x > right) return 'home'; // ball entered the right goal: home scores
  }
  return null;
}

/** The ball sticks to its owner's boot, a step ahead in the facing direction. */
export function dribbleBall(ball, owner) {
  const ox = Math.cos(owner.facing);
  const oy = Math.sin(owner.facing);
  ball.x = owner.x + ox * (PLAYER_RADIUS + BALL_RADIUS - 2);
  ball.y = owner.y + oy * (PLAYER_RADIUS + BALL_RADIUS - 2);
  ball.vx = owner.vx * 0.9;
  ball.vy = owner.vy * 0.9;
  ball.z = 0;
  ball.vz = 0;
}
