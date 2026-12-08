// Everything on screen: the stadium, the crowd, the pitch, the players, the
// ball, the particles, the scoreboard and every screen overlay. One draw call
// paints the whole frame from the world state.
import { GOAL_DEPTH, GOAL_MOUTH, PITCH, TEAMS, VIEW, clockText, mulberry32 } from './config.js';
import { PHASE_GOAL, PHASE_OVER, PHASE_TITLE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const ADS = ['LUMEN CUP', 'NEON COLA', 'PIXEL BOOTS', 'MAKE.FUN', 'AZURE COMETS', 'CRIMSON FOXES', 'STARDUST AIR', 'GOAL! ENERGY'];
const CROWD_COLORS = ['#ff6b81', '#ffd23f', '#7ec8ff', '#9dff8a', '#e8e8f0', '#ffb347', '#c39bff'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  // The crowd is fixed at creation: dots in a ring around the pitch, each with
  // a colour, a seat and a personal bounce phase.
  const crowd = [];
  {
    const rnd = mulberry32(20261207);
    const ring = 5;
    for (let row = 0; row < ring; row += 1) {
      const yTop = PITCH.y - 26 - row * 13;
      const yBottom = PITCH.y + PITCH.height + 26 + row * 13;
      for (let x = PITCH.x - 96; x < PITCH.x + PITCH.width + 96; x += 13) {
        crowd.push({ x: x + (rnd() - 0.5) * 6, y: yTop + (rnd() - 0.5) * 5, c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)], ph: rnd() * Math.PI * 2, big: rnd() < 0.06 });
        crowd.push({ x: x + (rnd() - 0.5) * 6, y: yBottom + (rnd() - 0.5) * 5, c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)], ph: rnd() * Math.PI * 2, big: rnd() < 0.06 });
      }
    }
    for (let row = 0; row < ring; row += 1) {
      const xLeft = PITCH.x - 96 - row * 13;
      const xRight = PITCH.x + PITCH.width + 96 + row * 13;
      for (let y = PITCH.y - 10; y < PITCH.y + PITCH.height + 10; y += 13) {
        crowd.push({ x: xLeft + (rnd() - 0.5) * 5, y: y + (rnd() - 0.5) * 6, c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)], ph: rnd() * Math.PI * 2, big: rnd() < 0.06 });
        crowd.push({ x: xRight + (rnd() - 0.5) * 5, y: y + (rnd() - 0.5) * 6, c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)], ph: rnd() * Math.PI * 2, big: rnd() < 0.06 });
      }
    }
  }

  function drawStadium(state, time) {
    // Night sky and floodlight glow.
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#0b1026');
    sky.addColorStop(0.55, '#101a3a');
    sky.addColorStop(1, '#0a0f22');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const [gx, gy] of [[90, 40], [1190, 40]]) {
      const glow = ctx.createRadialGradient(gx, gy, 4, gx, gy, 260);
      glow.addColorStop(0, 'rgba(255,244,200,0.28)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(gx - 260, gy - 260, 520, 520);
      ctx.fillStyle = '#fff6c9';
      ctx.beginPath();
      ctx.arc(gx, gy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stands: a dark bowl behind the crowd ring.
    ctx.fillStyle = '#161d38';
    roundRect(ctx, PITCH.x - 128, PITCH.y - 92, PITCH.width + 256, PITCH.height + 184, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawCrowd(state, time, particles) {
    const excitement = particles ? particles.excitement : 0;
    for (const fan of crowd) {
      const wave = Math.sin(time * 2.2 + fan.ph) * 1.2;
      const jump = excitement > 0.05 ? Math.abs(Math.sin(time * 9 + fan.ph)) * (4 + excitement * 12) : 0;
      ctx.fillStyle = fan.c;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - jump + wave * 0.4, fan.big ? 5.5 : 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawAds() {
    ctx.save();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 8; i += 1) {
      const x = PITCH.x + 20 + i * 122;
      const y = PITCH.y + PITCH.height + 42;
      ctx.fillStyle = i % 2 === 0 ? '#f4f6ff' : '#ffe9a8';
      roundRect(ctx, x, y - 13, 112, 26, 5);
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? '#16204a' : '#7a2d00';
      ctx.fillText(ADS[i], x + 56, y + 1);
    }
    ctx.restore();
  }

  function drawPitch() {
    // Grass: alternating mowing stripes.
    const stripeW = PITCH.width / 12;
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
    }
    // Subtle vignette so the centre reads brightest.
    const vig = ctx.createRadialGradient(
      PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 120,
      PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 720,
    );
    vig.addColorStop(0, 'rgba(255,255,255,0.07)');
    vig.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), PITCH.y + 88, 150, PITCH.height - 176);
      ctx.strokeRect(Math.min(gx, gx + dir * 62), PITCH.y + 168, 62, PITCH.height - 336);
      ctx.beginPath();
      ctx.arc(gx + dir * 150, PITCH.y + PITCH.height / 2, 62, side === 0 ? -Math.PI / 3.4 : Math.PI - Math.PI / 3.4, side === 0 ? Math.PI / 3.4 : Math.PI + Math.PI / 3.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx + dir * 100, PITCH.y + PITCH.height / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    const cy = PITCH.y + PITCH.height / 2;
    for (const side of [0, 1]) {
      const outer = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.width;
      const inner = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(Math.min(outer, inner), cy - GOAL_MOUTH / 2, GOAL_DEPTH, GOAL_MOUTH);
      // Net mesh.
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 6; i += 1) {
        const y = cy - GOAL_MOUTH / 2 + (i * GOAL_MOUTH) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.min(outer, inner), y);
        ctx.lineTo(Math.max(outer, inner), y);
        ctx.stroke();
      }
      for (let i = 0; i <= 3; i += 1) {
        const x = Math.min(outer, inner) + (i * GOAL_DEPTH) / 3;
        ctx.beginPath();
        ctx.moveTo(x, cy - GOAL_MOUTH / 2);
        ctx.lineTo(x, cy + GOAL_MOUTH / 2);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(inner - 3, cy - GOAL_MOUTH / 2 - 3, 6, GOAL_MOUTH + 6);
      ctx.beginPath();
      ctx.arc(inner, cy - GOAL_MOUTH / 2, 5, 0, Math.PI * 2);
      ctx.arc(inner, cy + GOAL_MOUTH / 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(p, state, time) {
    const team = p.team;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 10, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: kit colour, darker ring, trim, number.
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fill();
    // Facing tick.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.facing) * 14, p.y + Math.sin(p.facing) * 14);
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Sprint puff.
    if (p.sprinting && Math.random() < 0.3) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(p.x - Math.cos(p.facing) * 16, p.y - Math.sin(p.facing) * 16, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Controlled player: ring, arrow and stamina arc.
    if (state.controlled === p) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      const bob = Math.sin(time * 5) * 3;
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30 + bob);
      ctx.lineTo(p.x - 7, p.y - 40 + bob);
      ctx.lineTo(p.x + 7, p.y - 40 + bob);
      ctx.closePath();
      ctx.fill();
      // Stamina arc under the player.
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 23, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.strokeStyle = p.stamina > 30 ? '#2ed573' : '#ff4757';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 23, Math.PI * 0.15, Math.PI * (0.15 + 0.7 * (p.stamina / 100)));
      ctx.stroke();
    }
    // Ball carrier: tiny glow.
    if (state.owner === p) {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBall(ball, time) {
    const lift = ball.z * 0.55;
    // Shadow stays on the ground and shrinks as the ball rises.
    const shadowR = Math.max(3, 8 - ball.z * 0.03);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, shadowR + 2, shadowR * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - lift;
    // Motion streak when it flies.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 380) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
      ctx.lineTo(ball.x, by);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, by, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Pentagon patches so the ball reads at speed.
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath();
    ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      const a = (time * 6 + i * 2.1) % (Math.PI * 2);
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * 5.5, by + Math.sin(a) * 5.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScoreboard(state) {
    const cx = VIEW.width / 2;
    const y = 12;
    const w = 620;
    const h = 86;
    ctx.save();
    // Board.
    ctx.fillStyle = 'rgba(8,12,30,0.88)';
    roundRect(ctx, cx - w / 2, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    // Home chip.
    ctx.fillStyle = TEAMS.home.color;
    roundRect(ctx, cx - w / 2 + 12, y + 10, 118, 42, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AZR', cx - w / 2 + 71, y + 32);
    // Away chip.
    ctx.fillStyle = TEAMS.away.color;
    roundRect(ctx, cx + w / 2 - 130, y + 10, 118, 42, 8);
    ctx.fill();
    ctx.fillText('CRV', cx + w / 2 - 71, y + 32);
    // Score.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, cx, y + 32);
    // Second row: competition label, clock, possession.
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.textAlign = 'left';
    ctx.fillText('LUMEN CUP  •  FINAL', cx - w / 2 + 14, y + 70);
    ctx.textAlign = 'right';
    const possTotal = state.stats.possession.home + state.stats.possession.away;
    const possHome = possTotal === 0 ? 50 : Math.round((state.stats.possession.home / possTotal) * 100);
    ctx.fillText(`POSSESSION  AZR ${possHome}%  •  CRV ${100 - possHome}%`, cx + w / 2 - 14, y + 70);
    ctx.textAlign = 'center';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(clockText(state.elapsed), cx, y + 70);
    ctx.restore();
  }

  function drawHud(state, extras) {
    // Bottom bar: controls, stamina, shot power.
    const y = VIEW.height - 34;
    ctx.fillStyle = 'rgba(8,12,30,0.82)';
    roundRect(ctx, 24, y - 8, VIEW.width - 48, 34, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / Arrows — move    Shift — sprint    Space (hold) — shoot    X / Click — pass    P — pause    M — mute', 40, y + 9);
    ctx.textAlign = 'right';
    ctx.fillText(extras.muted ? 'MUTED (M)' : 'SOUND ON (M)', VIEW.width - 40, y + 9);
    ctx.textAlign = 'center';
    // Shot-power meter while charging.
    if (extras.charge > 0.05 && state.owner === state.controlled) {
      const pct = Math.min(1, extras.charge / 0.9);
      const bw = 180;
      const bx = state.controlled.x - bw / 2;
      const by = state.controlled.y - 52;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(ctx, bx - 2, by - 2, bw + 4, 12, 6);
      ctx.fill();
      const grad = ctx.createLinearGradient(bx, by, bx + bw, by);
      grad.addColorStop(0, '#2ed573');
      grad.addColorStop(0.6, '#ffd23f');
      grad.addColorStop(1, '#ff4757');
      ctx.fillStyle = grad;
      roundRect(ctx, bx, by, bw * pct, 8, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('SHOT POWER', state.controlled.x, by - 12);
    }
  }

  function drawGoalBanner(state, time) {
    const pop = Math.min(1, state.goalTimer * 4);
    const cx = VIEW.width / 2;
    const cy = 300;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
    ctx.rotate(Math.sin(time * 2) * 0.01);
    ctx.fillStyle = 'rgba(8,12,30,0.85)';
    roundRect(ctx, -330, -64, 660, 128, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, -8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`${state.goalText}   ${state.score.home} - ${state.score.away}`, 0, 38);
    ctx.restore();
  }

  function drawTitle(state, time) {
    ctx.fillStyle = 'rgba(6,9,24,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Logo.
    ctx.save();
    ctx.translate(cx, 218);
    ctx.rotate(-0.02);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText('LUMEN CUP', 0, 0);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('S O C C E R', cx, 282);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Azure Comets  vs  Crimson Foxes  •  5-a-side under the lights  •  90-minute match in 2 minutes', cx, 322);
    // Lineups.
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = TEAMS.home.color;
    roundRect(ctx, cx - 430, 352, 400, 34, 8);
    ctx.fill();
    ctx.fillStyle = TEAMS.away.color;
    roundRect(ctx, cx + 30, 352, 400, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('AZR  —  #1 GK  •  #2 #3 DF  •  #8 MF  •  #9 FW', cx - 230, 370);
    ctx.fillText('CRV  —  #1 GK  •  #2 #3 DF  •  #8 MF  •  #9 FW', cx + 230, 370);
    // Controls card.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, cx - 330, 410, 660, 118, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Move  —  WASD or Arrow Keys        Sprint  —  Shift (drains stamina)', cx, 438);
    ctx.fillText('Shoot  —  hold Space to charge, release to strike', cx, 468);
    ctx.fillText('Pass  —  X, or click where the ball should go', cx, 498);
    ctx.fillText('Pause  —  P or Esc        Mute  —  M', cx, 528);
    // Blinking start prompt.
    if (Math.sin(time * 4) > -0.2) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText('PRESS SPACE OR CLICK TO KICK OFF', cx, 590);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('First to the final whistle wins  •  A draw goes to the team with more shots on target', cx, 640);
  }

  function drawPaused(state) {
    ctx.fillStyle = 'rgba(6,9,24,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, 330);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Press P or Esc to resume  •  R to restart the match', VIEW.width / 2, 390);
  }

  function drawFullTime(state) {
    ctx.fillStyle = 'rgba(6,9,24,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    const home = state.score.home;
    const away = state.score.away;
    const result = home > away ? 'AZURE COMETS WIN!' : away > home ? 'CRIMSON FOXES WIN!' : 'IT ENDS ALL SQUARE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('FULL TIME', cx, 168);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText(result, cx, 226);
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(`${home}  -  ${away}`, cx, 300);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Azure Comets  vs  Crimson Foxes  •  Lumen Cup Final', cx, 352);
    // Stats table.
    const rows = [
      ['Shots', state.stats.shots.home, state.stats.shots.away],
      ['Passes', state.stats.passes.home, state.stats.passes.away],
      ['Possession %', Math.round((state.stats.possession.home / Math.max(1, state.stats.possession.home + state.stats.possession.away)) * 100), Math.round((state.stats.possession.away / Math.max(1, state.stats.possession.home + state.stats.possession.away)) * 100)],
    ];
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, cx - 280, 392, 560, 150, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.stroke();
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('AZR', cx - 220, 424);
    ctx.fillText('CRV', cx + 220, 424);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '15px system-ui, sans-serif';
    rows.forEach((r, i) => {
      const y = 456 + i * 30;
      ctx.fillText(r[0], cx, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(String(r[1]), cx - 220, y);
      ctx.fillText(String(r[2]), cx + 220, y);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '15px system-ui, sans-serif';
    });
    if (Math.sin(state.time * 4) > -0.2) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText('PRESS R TO PLAY AGAIN', cx, 600);
    }
  }

  return {
    draw(state, screen, extras) {
      // Ambient motion (crowd bounce, blinking prompts) runs on wall time so
      // the title screen stays alive; the match itself runs on state.time.
      const time = extras.now ?? state.time;
      drawStadium(state, time);
      drawPitch();
      drawGoals();
      drawCrowd(state, time, extras.particles);
      drawAds();
      for (const p of state.players) drawPlayer(p, state, time);
      drawBall(state.ball, time);
      if (extras.particles) extras.particles.draw(ctx);
      drawScoreboard(state);
      if (state.phase === PHASE_GOAL) drawGoalBanner(state, time);
      if (screen === SCREEN_TITLE || state.phase === PHASE_TITLE) drawTitle(state, time);
      else if (screen === SCREEN_PAUSED) drawPaused(state);
      else if (screen === SCREEN_OVER || state.phase === PHASE_OVER) drawFullTime(state);
      if (screen === SCREEN_PLAY) drawHud(state, extras);
    },
  };
}
