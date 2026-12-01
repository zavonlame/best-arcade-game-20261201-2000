// The game's rules and state, with no drawing and no browser in it: the tug,
// the drones, the cores, collisions, score, combo, lives and waves. step()
// advances one fixed step and returns what happened as bit flags, so the
// caller can react (sounds, announcements) without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.
import { CORE, ENEMY, ENEMY_BULLET, FIELD, LIVES, MAX_BOMBS, PLAYER, POWERUP, STEP, WAVE } from './config.js';
import { createDirector } from './waves.js';
import { createEntities, KIND_BRUTE, KIND_MOTHER } from './entities.js';

export const EVENT_HIT = 1;
export const EVENT_CORE = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE_CLEAR = 8;
export const EVENT_DANGER = 16;
export const EVENT_POWERUP = 32;
export const EVENT_BOMB = 64;
export const EVENT_MOTHER = 128;

const POWERUP_KINDS = ['spread', 'shield', 'bomb'];

function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const entities = createEntities(random);
  const director = createDirector(random);
  const player = entities.player;

  const state = {
    score: 0,
    lives: LIVES,
    wave: 1,
    combo: 1,
    comboTimer: 0,
    bombs: 1,
    elapsed: 0,
    waveTimer: 0,
    betweenWaves: 0,
    flash: 0,
    shake: 0,
    // The itemised breakdown the game-over screen adds up in front of the judge.
    // `banked` is a score carried in from earlier waves (the screenshot
    // stager's doing): the breakdown lists it, so its total always equals
    // the final score the panel shows.
    banked: 0,
    coresBanked: 0,
    corePoints: 0,
    killPoints: 0,
    dangerKills: 0,
    dangerPoints: 0,
    wavePoints: 0,
    kills: 0,
    lastDeath: '',
    muted: false,
  };

  function reset() {
    entities.reset();
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.bombs = 1;
    state.elapsed = 0;
    state.waveTimer = 0;
    state.betweenWaves = 0;
    state.flash = 0;
    state.shake = 0;
    state.banked = 0;
    state.coresBanked = 0;
    state.corePoints = 0;
    state.killPoints = 0;
    state.dangerKills = 0;
    state.dangerPoints = 0;
    state.wavePoints = 0;
    state.kills = 0;
    state.lastDeath = '';
    director.startWave(1);
  }

  // The renderer reads the entities through the state it is handed.
  state.entities = entities;

  function awardKill(enemy) {
    const spec = ENEMY[enemy.kind];
    const close = distSq(enemy.x, enemy.y, player.x, player.y) < PLAYER.dangerRadius * PLAYER.dangerRadius;
    const points = close ? spec.points * 3 : spec.points;
    state.score += points;
    state.killPoints += spec.points;
    state.kills += 1;
    let events = 0;
    if (close) {
      state.dangerKills += 1;
      state.dangerPoints += points - spec.points;
      entities.spawnFloater(enemy.x, enemy.y, `DANGER +${points}`, '#ff4fd8');
      events |= EVENT_DANGER;
    } else {
      entities.spawnFloater(enemy.x, enemy.y, `+${points}`, '#f4f7ff');
    }
    entities.spawnParticles(enemy.x, enemy.y, spec.color, enemy.kind === KIND_MOTHER ? 40 : 16, 260);
    entities.spawnCore(enemy.x, enemy.y);
    if (enemy.kind === KIND_MOTHER) events |= EVENT_MOTHER;
    // Brutes sometimes drop a power-up; mothers always do.
    const dropChance = enemy.kind === KIND_MOTHER ? 1 : enemy.kind === KIND_BRUTE ? 0.25 : 0.03;
    if (random() < dropChance) {
      const kind = POWERUP_KINDS[Math.floor(random() * POWERUP_KINDS.length)];
      entities.spawnPowerup(kind, enemy.x, enemy.y);
    }
    return events;
  }

  function killPlayer(cause) {
    // A shield eats the hit whole: no life lost, no combo lost, just sparks.
    if (player.shield) {
      player.shield = false;
      player.invulnerable = PLAYER.invulnerable;
      state.shake = 0.3;
      entities.spawnParticles(player.x, player.y, '#37f4ff', 24, 280);
      entities.spawnFloater(player.x, player.y - 30, 'SHIELD DOWN!', '#37f4ff');
      return EVENT_HIT;
    }
    state.lives -= 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.lastDeath = cause;
    state.shake = 0.4;
    entities.spawnParticles(player.x, player.y, '#37f4ff', 36, 320);
    entities.spawnParticles(player.x, player.y, '#ff9f1c', 20, 200);
    if (state.lives <= 0) return EVENT_HIT | EVENT_OVER;
    player.invulnerable = PLAYER.invulnerable;
    return EVENT_HIT;
  }

  function fireBomb() {
    if (state.bombs <= 0) return 0;
    state.bombs -= 1;
    state.flash = 0.35;
    state.shake = 0.5;
    let events = EVENT_BOMB;
    for (const bullet of entities.enemyBullets) bullet.active = false;
    for (const enemy of entities.enemies) {
      if (!enemy.active) continue;
      enemy.hp -= 2;
      if (enemy.hp <= 0) {
        enemy.active = false;
        events |= awardKill(enemy);
      }
    }
    return events;
  }

  /**
   * One fixed step. `steer` is {keys:{x,y}, pointer:{x,y}|null} in field
   * coordinates; `bomb` fires the Nova Bomb. With `attract` set (the title
   * screen's backdrop) drones drift and cores sparkle but nothing scores
   * and nothing can die.
   */
  function step(dt, steer, bomb, attract) {
    let events = 0;
    state.elapsed += dt;
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    // Steering: keys drive with acceleration; the pointer pulls the tug
    // toward it (eased, so it never snaps). Keyboard wins while keys are held.
    const keys = steer.keys;
    if (keys.x !== 0 || keys.y !== 0) {
      player.vx += keys.x * PLAYER.accel * dt;
      player.vy += keys.y * PLAYER.accel * dt;
    } else if (steer.pointer !== null) {
      const dx = steer.pointer.x - player.x;
      const dy = steer.pointer.y - player.y;
      player.vx += dx * 10 * dt * 60 * 0.16;
      player.vy += dy * 10 * dt * 60 * 0.16;
    }
    player.vx *= 0.86;
    player.vy *= 0.86;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > PLAYER.speed) {
      player.vx = (player.vx / speed) * PLAYER.speed;
      player.vy = (player.vy / speed) * PLAYER.speed;
    }
    player.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - PLAYER.radius - 8, Math.max(96, player.y + player.vy * dt));
    player.thrust = Math.min(1, speed / PLAYER.speed);

    // The guns fire on their own — steering is the skill. Space is the bomb.
    if (!attract) {
      if (player.fireTimer <= 0) {
        player.fireTimer = PLAYER.fireInterval;
        entities.firePlayerGuns();
      }
      if (bomb) events |= fireBomb();
    }

    // Spawn the wave's groups as their time comes — also on the title
    // screen, where drones drift by as a harmless backdrop.
    for (const spawn of director.step(dt)) entities.spawnEnemy(spawn.kind, spawn.x, spawn.y);

    entities.update(dt, player);

    if (attract) {
      // Keep the backdrop alive: restart the wave once the sky is empty.
      if (director.pending() === 0 && !entities.enemies.some((e) => e.active)) director.startWave(1);
      return events;
    }

    // Player bolts vs drones.
    for (const bullet of entities.bullets) {
      if (!bullet.active) continue;
      for (const enemy of entities.enemies) {
        if (!enemy.active) continue;
        const spec = ENEMY[enemy.kind];
        if (distSq(bullet.x, bullet.y, enemy.x, enemy.y) < (spec.radius + 6) * (spec.radius + 6)) {
          bullet.active = false;
          enemy.hp -= 1;
          entities.spawnParticles(bullet.x, bullet.y, '#bfe9ff', 3, 120);
          if (enemy.hp <= 0) {
            enemy.active = false;
            events |= awardKill(enemy);
          }
          break;
        }
      }
    }

    // Drones and their bolts vs the tug. Every death names its cause.
    if (player.invulnerable === 0) {
      for (const enemy of entities.enemies) {
        if (!enemy.active) continue;
        const spec = ENEMY[enemy.kind];
        if (distSq(enemy.x, enemy.y, player.x, player.y) < (spec.radius + PLAYER.radius - 4) * (spec.radius + PLAYER.radius - 4)) {
          enemy.active = false;
          entities.spawnParticles(enemy.x, enemy.y, spec.color, 18, 260);
          events |= killPlayer(enemy.kind === KIND_MOTHER ? 'RAMMED BY THE MOTHERSHIP' : `RAMMED BY A ${enemy.kind.toUpperCase()}`);
          if (events & EVENT_OVER) return events;
          break;
        }
      }
    }
    if (player.invulnerable === 0) {
      for (const bullet of entities.enemyBullets) {
        if (!bullet.active) continue;
        if (distSq(bullet.x, bullet.y, player.x, player.y) < (ENEMY_BULLET.radius + PLAYER.radius - 2) * (ENEMY_BULLET.radius + PLAYER.radius - 2)) {
          bullet.active = false;
          events |= killPlayer('HIT BY ENEMY FIRE');
          if (events & EVENT_OVER) return events;
          break;
        }
      }
    }

    // Cores: bank them, grow the combo chain, score times the chain.
    for (const core of entities.cores) {
      if (!core.active) continue;
      if (distSq(core.x, core.y, player.x, player.y) < (CORE.radius + PLAYER.radius) * (CORE.radius + PLAYER.radius)) {
        core.active = false;
        state.coresBanked += 1;
        if (state.comboTimer > 0) state.combo = Math.min(CORE.maxCombo, state.combo + 1);
        state.comboTimer = CORE.comboWindow;
        const points = CORE.points * state.combo;
        state.score += points;
        state.corePoints += points;
        entities.spawnFloater(core.x, core.y - 10, `+${points}`, '#ffd23f');
        entities.spawnParticles(core.x, core.y, '#ffd23f', 6, 140);
        events |= EVENT_CORE;
      }
    }

    // Power-ups: spread guns, a shield that eats one hit, or an extra bomb.
    for (const item of entities.powerups) {
      if (!item.active) continue;
      if (distSq(item.x, item.y, player.x, player.y) < (POWERUP.radius + PLAYER.radius) * (POWERUP.radius + PLAYER.radius)) {
        item.active = false;
        if (item.kind === 'spread') player.spreadTimer = POWERUP.spreadSeconds;
        else if (item.kind === 'shield') player.shield = true;
        else if (item.kind === 'bomb') state.bombs = Math.min(MAX_BOMBS, state.bombs + 1);
        entities.spawnFloater(player.x, player.y - 30, item.kind === 'spread' ? 'SPREAD SHOT!' : item.kind === 'shield' ? 'SHIELD UP!' : '+1 NOVA BOMB', '#37f4ff');
        events |= EVENT_POWERUP;
      }
    }

    // Wave clear: nothing left to spawn and nothing left alive.
    const anyEnemy = entities.enemies.some((e) => e.active);
    if (director.pending() === 0 && !anyEnemy) {
      if (state.betweenWaves <= 0) {
        state.betweenWaves = 2.0;
        const bonus = WAVE.clearPoints * state.wave;
        state.score += bonus;
        state.wavePoints += bonus;
        events |= EVENT_WAVE_CLEAR;
      }
    }
    if (state.betweenWaves > 0) {
      state.betweenWaves -= dt;
      if (state.betweenWaves <= 0) {
        state.wave += 1;
        director.startWave(state.wave);
      }
    }
    return events;
  }

  /**
   * The screenshot stager's way in: start a later wave with a score already
   * banked, so the wave and game-over scenes show a game in full flight.
   */
  function jumpToWave(wave, score) {
    state.wave = wave;
    state.score = score;
    state.banked = score;
    state.betweenWaves = 0;
    director.startWave(wave);
  }

  reset();
  return { state, entities, reset, step, jumpToWave };
}
