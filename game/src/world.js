// The match itself: players, ball, possession, goals, the clock and the
// stats. One fixed step advances everything; the renderer only paints state.
import {
  BALL_RADIUS, FORMATION, GOAL_MOUTH, MATCH_SECONDS, PITCH,
  PLAYER_RADIUS, TEAMS, TUNING,
} from './config.js';
import { decideAI, formationSpot } from './ai.js';
import { dribbleBall, separatePlayers, stepBall, stepPlayer } from './physics.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_WHISTLE = 16;

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

function makePlayer(team, roleIndex) {
  const f = FORMATION[roleIndex];
  return {
    team,
    role: f.role,
    roleIndex,
    num: f.num,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: team.attackX === 1 ? 0 : Math.PI,
    stamina: 100,
    sprinting: false,
    tackleAt: -10,
    kickAt: -10,
    receivedAt: -10, // when this player last gained the ball (pass settle + tackle immunity)
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0 },
    owner: null,
    passTarget: null,
    score: { home: 0, away: 0 },
    elapsed: 0,
    phase: PHASE_TITLE,
    goalTimer: 0,
    lastScorer: null,
    goalText: '',
    controlled: null,
    controlTimer: 0,
    stats: {
      shots: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      possession: { home: 0, away: 0 },
    },
    time: 0,
  };
  for (const team of [TEAMS.home, TEAMS.away]) {
    for (let i = 0; i < FORMATION.length; i += 1) state.players.push(makePlayer(team, i));
  }

  function placeKickoff(kickoffTeam) {
    for (const p of state.players) {
      const spot = formationSpot(p.team, p.roleIndex, { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 });
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.facing = p.team.attackX === 1 ? 0 : Math.PI;
      p.stamina = Math.max(p.stamina, 70);
    }
    // The kickoff forward stands over the ball; the other forward takes the spot.
    const kicker = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    kicker.x = PITCH.x + PITCH.width / 2 - kickoffTeam.attackX * (PLAYER_RADIUS + BALL_RADIUS + 4);
    kicker.y = PITCH.y + PITCH.height / 2;
    kicker.facing = kickoffTeam.attackX === 1 ? 0 : Math.PI;
    state.ball.x = PITCH.x + PITCH.width / 2;
    state.ball.y = PITCH.y + PITCH.height / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    // Opponents stay outside the centre circle, as in a real kickoff: the
    // midfielders' formation spots sit almost on top of the ball otherwise,
    // and the kickoff team loses it before it has moved.
    for (const p of state.players) {
      if (p === kicker) continue;
      const dx = p.x - state.ball.x;
      const dy = p.y - state.ball.y;
      const d = Math.hypot(dx, dy);
      if (d < 110 && d > 0.01) {
        p.x = state.ball.x + (dx / d) * 110;
        p.y = state.ball.y + (dy / d) * 110;
      }
    }
    state.owner = kicker;
    kicker.receivedAt = state.time;
    state.passTarget = null;
    pickControlled();
  }

  function pickControlled() {
    // The human plays as the home outfield player nearest the ball.
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== TEAMS.home || p.role === 'GK') continue;
      const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    state.controlled = best;
  }

  function gainPossession(player) {
    state.owner = player;
    state.passTarget = null;
    player.receivedAt = state.time;
    dribbleBall(state.ball, player);
  }

  function kickBall(from, tx, ty, speed, rise = 0) {
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.vz = rise;
    state.owner = null;
    state.passTarget = null;
    from.kickAt = state.time;
    // The kicker cannot collect their own kick for a moment, or a pass is
    // re-caught at the passer's feet and ping-pongs.
    from.noCollectUntil = state.time + 0.4;
  }

  function doPass(from, targetPoint) {
    // Pass to the teammate best placed toward the target point.
    const mates = state.players.filter((p) => p.team === from.team && p !== from && p.role !== 'GK');
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const toPoint = Math.hypot(m.x - targetPoint.x, m.y - targetPoint.y);
      const forward = m.x * from.team.attackX;
      const score = -toPoint + forward * 0.7;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    const target = best ?? mates[0];
    if (!target) return false;
    const leadX = target.x + target.vx * TUNING.passLead;
    const leadY = target.y + target.vy * TUNING.passLead;
    kickBall(from, leadX, leadY, TUNING.passSpeed);
    state.passTarget = target;
    state.stats.passes[from.team.key] += 1;
    return true;
  }

  function doShoot(from, charge, aimPoint) {
    const goalX = from.team.attackX === 1 ? PITCH.x + PITCH.width : PITCH.x;
    const cy = PITCH.y + PITCH.height / 2;
    const power = 0.55 + 0.45 * Math.min(1, charge / TUNING.shotChargeMax);
    const target = aimPoint ?? {
      x: goalX,
      y: cy + (random() < 0.5 ? -1 : 1) * (GOAL_MOUTH / 2 - 14) * (0.4 + random() * 0.6),
    };
    kickBall(from, target.x, target.y, TUNING.shotSpeed * power, 160 * power);
    state.stats.shots[from.team.key] += 1;
  }

  function tryTackle(defender) {
    if (!state.owner || state.owner.team === defender.team) return;
    if (state.time - state.owner.receivedAt < TUNING.tackleImmunity) return;
    if (state.time - defender.tackleAt < TUNING.tackleCooldown) return;
    const d = Math.hypot(defender.x - state.owner.x, defender.y - state.owner.y);
    if (d > TUNING.tackleRange + PLAYER_RADIUS) return;
    defender.tackleAt = state.time;
    if (random() < TUNING.stealChance) {
      gainPossession(defender);
    } else {
      // A failed tackle pokes the ball loose.
      const angle = Math.atan2(state.ball.y - defender.y, state.ball.x - defender.x) + (random() - 0.5);
      state.ball.vx = Math.cos(angle) * 240;
      state.ball.vy = Math.sin(angle) * 240;
      state.owner = null;
    }
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam.key] += 1;
    state.phase = PHASE_GOAL;
    state.goalTimer = 0;
    state.lastScorer = scoringTeam;
    state.goalText = scoringTeam === TEAMS.home ? 'GOAL! AZURE COMETS!' : 'GOAL! CRIMSON FOXES!';
    state.ball.vx *= 0.25;
    state.ball.vy *= 0.25;
    return EVENT_GOAL;
  }

  return {
    state,
    reset() {
      state.score = { home: 0, away: 0 };
      state.elapsed = 0;
      state.phase = PHASE_TITLE;
      state.goalTimer = 0;
      state.lastScorer = null;
      state.stats = {
        shots: { home: 0, away: 0 },
        passes: { home: 0, away: 0 },
        possession: { home: 0, away: 0 },
      };
      state.time = 0;
      placeKickoff(TEAMS.home);
    },
    startMatch() {
      state.phase = PHASE_PLAY;
      return EVENT_WHISTLE;
    },
    /**
     * One fixed step. `control` is the human's command for the controlled
     * player ({move, sprint, passPoint, shoot, charge}) or null for a demo
     * game where both teams are AI. Returns an event bitmask.
     */
    step(dt, control) {
      state.time += dt;
      let events = 0;
      if (state.phase === PHASE_GOAL) {
        state.goalTimer += dt;
        // The ball settles in the net while the crowd goes wild.
        stepBall(state.ball, dt);
        if (state.goalTimer >= 2.6) {
          placeKickoff(state.lastScorer === TEAMS.home ? TEAMS.away : TEAMS.home);
          state.phase = PHASE_PLAY;
        }
        return events;
      }
      if (state.phase !== PHASE_PLAY) return events;

      state.elapsed += dt;
      if (state.owner) state.stats.possession[state.owner.team.key] += 1;

      // --- decide every player's intent ---
      const intents = new Map();
      for (const p of state.players) {
        if (control && p === state.controlled) continue; // the human drives this one
        intents.set(p, decideAI(p, state));
      }

      // --- the human's controlled player ---
      if (control && state.controlled) {
        const p = state.controlled;
        const speed = control.sprint && p.stamina > 0 ? TUNING.sprintSpeed : TUNING.walkSpeed;
        p.sprinting = control.sprint && p.stamina > 0 && (control.move.x !== 0 || control.move.y !== 0);
        stepPlayer(p, control.move, speed, dt);
        if (p.sprinting) p.stamina = Math.max(0, p.stamina - TUNING.sprintDrain * dt);
        else p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
        if (state.owner === p) {
          if (control.passPoint) {
            if (doPass(p, control.passPoint)) events |= EVENT_PASS;
          } else if (control.shoot) {
            doShoot(p, control.charge, control.shootTarget ?? null);
            events |= EVENT_KICK;
          }
        }
      }

      // --- AI players ---
      for (const p of state.players) {
        if (control && p === state.controlled) continue;
        const it = intents.get(p);
        if (!it) continue;
        const speed = it.sprint && p.stamina > 0 ? TUNING.sprintSpeed : TUNING.walkSpeed;
        p.sprinting = it.sprint && p.stamina > 0 && (it.mx !== 0 || it.my !== 0);
        stepPlayer(p, { x: it.mx, y: it.my }, speed, dt);
        if (p.sprinting) p.stamina = Math.max(0, p.stamina - TUNING.sprintDrain * dt);
        else p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
        if (state.owner === p) {
          if (it.passTo) {
            if (doPass(p, { x: it.passTo.x, y: it.passTo.y })) events |= EVENT_PASS;
          } else if (it.shoot) {
            doShoot(p, 0.7, it.shootTarget ?? null);
            events |= EVENT_KICK;
          }
        }
      }

      separatePlayers(state.players);

      // --- tackles: only the nearest defender engages the carrier, so a
      // tackle is a duel and not an array-order lottery ---
      if (state.owner) {
        let nearest = null;
        let nearestD = Infinity;
        for (const p of state.players) {
          if (p.team === state.owner.team) continue;
          const d = Math.hypot(p.x - state.owner.x, p.y - state.owner.y);
          if (d < nearestD) {
            nearestD = d;
            nearest = p;
          }
        }
        if (nearest) tryTackle(nearest);
      }

      // --- the ball ---
      if (state.owner) {
        dribbleBall(state.ball, state.owner);
      } else {
        const goal = stepBall(state.ball, dt);
        if (goal) {
          events |= onGoal(goal === 'home' ? TEAMS.home : TEAMS.away);
          return events;
        }
        // A loose ball is collected by the nearest player close enough —
        // first in the list would hand one team every 50/50 ball.
        let collector = null;
        let collectorD = Infinity;
        for (const p of state.players) {
          if (state.time < (p.noCollectUntil ?? -10)) continue;
          const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
          if (d < PLAYER_RADIUS + BALL_RADIUS + 2 && d < collectorD && Math.hypot(state.ball.vx, state.ball.vy) < 620) {
            collectorD = d;
            collector = p;
          }
        }
        if (collector) gainPossession(collector);
      }

      // Re-pick the human's player when possession changes or on a timer.
      state.controlTimer += dt;
      if (state.controlTimer > 0.5) {
        state.controlTimer = 0;
        const prev = state.controlled;
        pickControlled();
        if (state.controlled !== prev) state.controlled.stamina = Math.max(state.controlled.stamina, 40);
      }

      // --- full time ---
      if (state.elapsed >= MATCH_SECONDS) {
        state.phase = PHASE_OVER;
        state.elapsed = MATCH_SECONDS;
        events |= EVENT_OVER | EVENT_WHISTLE;
      }
      return events;
    },
    // Exposed for the screenshot stager and the renderer.
    placeKickoff,
    pickControlled,
    doShoot,
    doPass,
    kickBall,
  };
}
