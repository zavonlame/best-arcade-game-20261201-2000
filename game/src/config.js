// NOVA SALVAGE — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 430,
  accel: 2600,
  fireInterval: 0.16,
  invulnerable: 2.0,
  /** Kills closer than this pay the danger bonus. */
  dangerRadius: 150,
};

export const LIVES = 3;
export const MAX_BOMBS = 3;

/** Enemy kinds, each with its own shape, speed, health and point value. */
export const ENEMY = {
  dart: { radius: 15, speed: 150, hp: 1, points: 100, color: '#ff4fd8' },
  weaver: { radius: 16, speed: 120, hp: 1, points: 150, color: '#ff9f1c' },
  brute: { radius: 26, speed: 62, hp: 3, points: 400, color: '#ff3b30' },
  mother: { radius: 54, speed: 34, hp: 14, points: 2000, color: '#b388ff' },
};

export const BULLET = { speed: 640, radius: 4 };
export const ENEMY_BULLET = { speed: 230, radius: 6 };

export const CORE = {
  radius: 10,
  points: 50,
  drift: 46,
  /** Seconds between core pickups before the combo chain breaks. */
  comboWindow: 4,
  maxCombo: 8,
};

export const POWERUP = {
  radius: 13,
  drift: 60,
  /** Seconds a spread shot lasts once picked up. */
  spreadSeconds: 15,
};

/** A wave is a list of spawn groups; the director in waves.js builds them. */
export const WAVE = {
  /** Extra drones per wave, on top of the base six. */
  extraPerWave: 3,
  /** Seconds between spawn groups; shrinks as waves climb. */
  groupInterval: 2.6,
  groupIntervalMin: 1.1,
  /** Points for clearing a wave, times the wave number. */
  clearPoints: 100,
  /** Every 5th wave a mothership anchors the formation. */
  motherEvery: 5,
};

/** How many of each pool the game allocates once, at boot; nothing allocates in play. */
export const POOLS = { enemies: 48, bullets: 96, enemyBullets: 96, cores: 64, particles: 256, floaters: 32, powerups: 12 };

export const PALETTE = {
  backdrop: '#05060f',
  deep: '#0a0e24',
  nebulaA: '#1b2a6b',
  nebulaB: '#4b1e63',
  star: '#dfe8ff',
  player: '#37f4ff',
  playerDark: '#0e7d8c',
  core: '#ffd23f',
  text: '#f4f7ff',
  muted: '#9aa7c7',
  danger: '#ff4fd8',
  panel: 'rgba(8, 12, 32, 0.88)',
  panelEdge: '#37f4ff',
  gold: '#ffd23f',
};

export const FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';
export const FONT_BODY = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'nova-salvage.best';
