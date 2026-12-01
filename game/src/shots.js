// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (chase the nearest core, keep clear of drones and
// their bolts), so the frame is what a real game looks like and the same seed
// always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 5;
const WAVE_SECONDS = 10;
const END_LIMIT_SECONDS = 90;

/** Steer toward (tx, ty) with the arrow keys: -1, 0 or 1 on each axis. */
function toward(player, tx, ty) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  return { keys: { x: dx > 14 ? 1 : dx < -14 ? -1 : 0, y: dy > 14 ? 1 : dy < -14 ? -1 : 0 }, pointer: null };
}

/**
 * The autopilot. Careful mode chases cores and dodges threats; reckless
 * mode steers straight at the nearest drone, which is how the end scene
 * earns its game over.
 */
function autopilot(state, reckless) {
  const player = state.entities.player;
  let threat = null;
  let threatDist = 150;
  for (const enemy of state.entities.enemies) {
    if (!enemy.active) continue;
    const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (d < threatDist) {
      threatDist = d;
      threat = enemy;
    }
  }
  for (const bullet of state.entities.enemyBullets) {
    if (!bullet.active) continue;
    const d = Math.hypot(bullet.x - player.x, bullet.y - player.y);
    if (d < threatDist) {
      threatDist = d;
      threat = bullet;
    }
  }
  if (reckless) {
    let nearest = null;
    let nearestDist = Infinity;
    for (const enemy of state.entities.enemies) {
      if (!enemy.active) continue;
      const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = enemy;
      }
    }
    if (nearest !== null) return { steer: toward(player, nearest.x, nearest.y), bomb: false };
    return { steer: toward(player, FIELD.width / 2, FIELD.height - 90), bomb: false };
  }
  if (threat !== null) {
    // Run from the threat, toward open sky.
    const awayX = player.x + (player.x - threat.x);
    const awayY = player.y + (player.y - threat.y) * 0.5;
    const bomb = state.bombs > 0 && threatDist < 110;
    return { steer: toward(player, awayX, Math.max(200, awayY)), bomb };
  }
  let core = null;
  let coreDist = Infinity;
  for (const item of state.entities.cores) {
    if (!item.active) continue;
    const d = Math.hypot(item.x - player.x, item.y - player.y);
    if (d < coreDist) {
      coreDist = d;
      core = item;
    }
  }
  // Chase cores, but stay in the lower two-thirds of the sky: a salvage tug
  // fights from below, and the frame reads like a real shoot-'em-up.
  if (core !== null) return { steer: toward(player, core.x, Math.max(core.y, 400)), bomb: false };
  // No core, no threat: hold the lower middle and wait for the wave.
  return { steer: toward(player, FIELD.width / 2, FIELD.height - 140), bomb: false };
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 * `seconds` overrides the staged play time (the cover and wave scenes tune
 * it so the frame catches a formation in full flight).
 */
export function stageShot(name, world, seconds) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { keys: { x: 0, y: 0 }, pointer: null }, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'wave') {
    world.jumpToWave(5, 8450);
    const limit = seconds ?? WAVE_SECONDS;
    for (let index = 0; index < limit / STEP; index += 1) {
      const { steer, bomb } = autopilot(state, false);
      if (world.step(STEP, steer, bomb, false) & EVENT_OVER) break;
    }
    return { screen: state.lives === 0 ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  if (name === 'end') {
    world.jumpToWave(6, 12450);
    state.lives = 1;
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      const { steer } = autopilot(state, true);
      if (world.step(STEP, steer, false, false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: state.score };
  }
  // The cover: a wave already in full flight, not the slow opening seconds.
  world.jumpToWave(3, 2400);
  const limit = seconds ?? PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const { steer, bomb } = autopilot(state, false);
    if (world.step(STEP, steer, bomb, false) & EVENT_OVER) break;
  }
  return { screen: state.lives === 0 ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
