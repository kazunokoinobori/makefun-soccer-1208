// Keyboard + mouse input, read once a frame. The game is played with WASD or
// the arrow keys to move, Shift to sprint, Space (hold to charge) to shoot,
// X or a mouse click to pass, P or Esc to pause, M to mute.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;
export const ACTION_RESTART = 16;
export const ACTION_MUTE = 32;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let shootHeld = false;
  let shootHeldTime = 0;
  let mouse = { x: 0, y: 0, clicked: false, down: false };

  function keyOf(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    const k = keyOf(e);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ' || k === 'enter') actions |= ACTION_CONFIRM;
    if (k === 'p' || k === 'escape') actions |= ACTION_PAUSE;
    if (k === 'x') actions |= ACTION_PASS;
    if (k === 'r') actions |= ACTION_RESTART;
    if (k === 'm') actions |= ACTION_MUTE;
    if (k === ' ') shootHeld = true;
  });
  window.addEventListener('keyup', (e) => {
    const k = keyOf(e);
    keys.delete(k);
    if (k === ' ') {
      shootHeld = false;
      actions |= ACTION_SHOOT;
    }
  });
  window.addEventListener('blur', () => {
    keys.clear();
    shootHeld = false;
  });

  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }
  canvas.addEventListener('mousemove', (e) => {
    mouse = { ...canvasPoint(e), clicked: mouse.clicked, down: mouse.down };
  });
  canvas.addEventListener('mousedown', (e) => {
    mouse = { ...canvasPoint(e), clicked: false, down: true };
  });
  canvas.addEventListener('mouseup', (e) => {
    const p = canvasPoint(e);
    mouse = { ...p, clicked: true, down: false };
  });

  return {
    /** Movement vector, normalised, from WASD / arrows. */
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprinting() {
      return keys.has('shift');
    },
    /** Seconds Space has been held, for the shot-power meter. */
    shootCharge(dt) {
      if (shootHeld) shootHeldTime += dt;
      else shootHeldTime = 0;
      return shootHeldTime;
    },
    shootHeldNow() {
      return shootHeld;
    },
    mousePoint() {
      return { x: mouse.x, y: mouse.y };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      if (mouse.clicked) {
        mouse.clicked = false;
        return taken | ACTION_PASS;
      }
      return taken;
    },
  };
}
