// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, play, paused and full time.
//
// ?seed=N fixes the crowd and the AI's dice. ?shot=title|action|goal|fulltime
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { PITCH, STEP, TUNING } from './config.js';
import { createWorld, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_PASS, EVENT_WHISTLE, PHASE_OVER, PHASE_PLAY, PHASE_TITLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createParticles } from './particles.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { mulberry32 } from './config.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const random = mulberry32(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(random);
const particles = createParticles(random);
const renderer = createRenderer(canvas);
const audio = createAudio();
world.reset();

function runShot(name) {
  const scene = stageShot(name, world, particles);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { charge: 0, muted: false, particles, now: 2.0 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let muted = false;
  let charge = 0;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    audio.click();
    world.reset();
    world.startMatch();
    screen = SCREEN_PLAY;
    announce('Kick off! Azure Comets against Crimson Foxes.');
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.goalCheer();
      particles.goalBurst(world.state.ball.x, world.state.ball.y, 170);
      announce(`${world.state.goalText} ${world.state.score.home} - ${world.state.score.away}.`);
    }
    if (events & EVENT_KICK) audio.kick(0.8);
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_WHISTLE) audio.whistle(true);
    if (events & EVENT_OVER) {
      screen = SCREEN_OVER;
      const s = world.state.score;
      announce(`Full time. Azure Comets ${s.home}, Crimson Foxes ${s.away}. Press R to play again.`);
    }
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      startMatch();
      return;
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      // Space, Enter or a click kicks off (a click arrives as ACTION_PASS).
      if (actions & (ACTION_CONFIRM | ACTION_PASS)) startMatch();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function buildControl(dt, actions) {
    const move = input.direction();
    const sprint = input.sprinting();
    charge = input.shootCharge(dt);
    const control = { move, sprint, passPoint: null, shoot: false, charge, shootTarget: null };
    const state = world.state;
    if (state.owner === state.controlled) {
      if (actions & ACTION_PASS) {
        const mp = input.mousePoint();
        control.passPoint = { x: mp.x, y: mp.y };
      }
      // Ignore the key-up that follows the kick-off press.
      if (actions & ACTION_SHOOT && state.elapsed > 0.5) {
        control.shoot = true;
        // Aim at the far post from where the shot is taken.
        const goalX = state.controlled.team.attackX === 1 ? PITCH.x + PITCH.width : PITCH.x;
        const midY = PITCH.y + PITCH.height / 2;
        control.shootTarget = { x: goalX, y: state.ball.y < midY ? midY + 60 : midY - 60 };
      }
    }
    return control;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    if (screen === SCREEN_PAUSED) return;
    const control = buildControl(STEP, actions);
    const events = world.step(STEP, control);
    handleEvents(events);
    if (world.state.phase === PHASE_OVER) screen = SCREEN_OVER;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_PLAY || screen === SCREEN_OVER) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_OVER)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    particles.update(STEP);
    const state = world.state;
    // Ball trail while it flies.
    if (Math.hypot(state.ball.vx, state.ball.vy) > 500) particles.ballTrail(state.ball.x, state.ball.y);
    renderer.draw(state, screen, { charge, muted, particles, now: now / 1000 });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lumen Cup Soccer. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
