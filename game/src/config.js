// Lumen Cup Soccer: every tuned number lives here so the rest of the game
// reads like rules, not magic constants.
export const VIEW = { width: 1280, height: 800 };

// The pitch sits inside a ring of crowd; the scoreboard lives above it.
export const PITCH = { x: 150, y: 108, width: 980, height: 584 };
export const GOAL_MOUTH = 168; // height of the opening, centred on the pitch
export const GOAL_DEPTH = 30;

export const MATCH_SECONDS = 120; // real seconds; shown as a 90:00 match clock
export const GOAL_CELEBRATION = 2.6; // seconds the GOAL banner stays up

export const PLAYER_RADIUS = 14;
export const BALL_RADIUS = 8;
export const STEP = 1 / 60;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Azure Comets',
    short: 'AZR',
    color: '#2f7bff',
    dark: '#174a9e',
    trim: '#bfe0ff',
    attackX: 1, // attacks to the right
  },
  away: {
    key: 'away',
    name: 'Crimson Foxes',
    short: 'CRV',
    color: '#ff4757',
    dark: '#a11a2b',
    trim: '#ffd2d6',
    attackX: -1, // attacks to the left
  },
};

// Formation spots, in fractions of the pitch (x measured from the team's own
// goal, so the same table serves both sides after mirroring).
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5, num: 1 },
  { role: 'DF', x: 0.24, y: 0.22, num: 2 },
  { role: 'DF', x: 0.24, y: 0.78, num: 3 },
  { role: 'MF', x: 0.48, y: 0.5, num: 8 },
  { role: 'FW', x: 0.72, y: 0.5, num: 9 },
];

export const TUNING = {
  walkSpeed: 235,
  sprintSpeed: 330,
  sprintDrain: 34, // stamina per second while sprinting
  staminaRegen: 22, // per second while not sprinting
  accel: 2600,
  friction: 6.5,
  ballFriction: 1.15,
  ballStop: 6,
  passSpeed: 520,
  shotSpeed: 780,
  shotChargeMax: 0.9, // seconds of holding Space for a full-power shot
  tackleRange: 22,
  tackleCooldown: 1.4,
  stealChance: 0.35,
  tackleImmunity: 0.5, // seconds after receiving the ball a carrier cannot be stripped
  passSettle: 0.8, // seconds a player holds the ball before the AI looks to pass
  passLead: 0.35, // seconds ahead of the receiver a pass is aimed
  aiShootRange: 340,
  aiPassPressure: 90, // an opponent this close makes the AI look to pass
  crowdRows: 5,
};

/** Match clock: real seconds elapsed -> "MM:SS" on a 90-minute scale. */
export function clockText(elapsedSeconds) {
  const shown = Math.min(90 * 60, (elapsedSeconds / MATCH_SECONDS) * 90 * 60);
  const m = Math.floor(shown / 60);
  const s = Math.floor(shown % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Small deterministic PRNG (mulberry32) so staged shots are reproducible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
