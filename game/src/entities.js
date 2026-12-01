// The things in the sky: the player's salvage tug, its bolts, the rogue
// drones, the cores they drop, power-ups, sparks and floating score popups.
// This file owns shape, movement and drawing only — the rules (collisions,
// score, lives) live in world.js, and the spawn schedule in waves.js. Pools
// are allocated once at boot; nothing here allocates while playing.
import { BULLET, CORE, ENEMY, ENEMY_BULLET, FIELD, PLAYER, POOLS, POWERUP } from './config.js';

export const KIND_DART = 'dart';
export const KIND_WEAVER = 'weaver';
export const KIND_BRUTE = 'brute';
export const KIND_MOTHER = 'mother';

function makePool(size, factory) {
  const pool = [];
  for (let i = 0; i < size; i += 1) pool.push(factory());
  return pool;
}

export function createEntities(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height - 90, vx: 0, vy: 0,
    fireTimer: 0, spreadTimer: 0, shield: false, invulnerable: 0, thrust: 0,
  };
  const bullets = makePool(POOLS.bullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0 }));
  const enemyBullets = makePool(POOLS.enemyBullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0 }));
  const enemies = makePool(POOLS.enemies, () => ({
    active: false, kind: KIND_DART, x: 0, y: 0, vx: 0, vy: 0, hp: 1, t: 0, phase: 0, fireTimer: 0,
  }));
  const cores = makePool(POOLS.cores, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, t: 0 }));
  const powerups = makePool(POOLS.powerups, () => ({ active: false, kind: 'spread', x: 0, y: 0, t: 0 }));
  const particles = makePool(POOLS.particles, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#fff', size: 2,
  }));
  const floaters = makePool(POOLS.floaters, () => ({ active: false, x: 0, y: 0, text: '', color: '#fff', life: 0 }));

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height - 90;
    player.vx = 0;
    player.vy = 0;
    player.fireTimer = 0;
    player.spreadTimer = 0;
    player.shield = false;
    player.invulnerable = 0;
    for (const pool of [bullets, enemyBullets, enemies, cores, powerups, particles, floaters]) {
      for (const item of pool) item.active = false;
    }
  }

  function spawnEnemy(kind, x, y) {
    const enemy = free(enemies);
    if (enemy === null) return null;
    const spec = ENEMY[kind];
    enemy.active = true;
    enemy.kind = kind;
    enemy.x = x;
    enemy.y = y;
    enemy.hp = spec.hp;
    enemy.t = 0;
    enemy.phase = random() * Math.PI * 2;
    enemy.fireTimer = 1.2 + random() * 1.4;
    enemy.vx = 0;
    enemy.vy = spec.speed;
    return enemy;
  }

  function spawnBullet(x, y, vx, vy) {
    const bullet = free(bullets);
    if (bullet === null) return;
    bullet.active = true;
    bullet.x = x;
    bullet.y = y;
    bullet.vx = vx;
    bullet.vy = vy;
  }

  /** The tug's guns: one bolt, or a three-way spread while the power-up lasts. */
  function firePlayerGuns() {
    spawnBullet(player.x, player.y - 20, 0, -BULLET.speed);
    if (player.spreadTimer > 0) {
      spawnBullet(player.x - 10, player.y - 12, -140, -BULLET.speed * 0.94);
      spawnBullet(player.x + 10, player.y - 12, 140, -BULLET.speed * 0.94);
    }
  }

  function spawnEnemyBullet(x, y, vx, vy) {
    const bullet = free(enemyBullets);
    if (bullet === null) return;
    bullet.active = true;
    bullet.x = x;
    bullet.y = y;
    bullet.vx = vx;
    bullet.vy = vy;
  }

  function spawnCore(x, y) {
    const core = free(cores);
    if (core === null) return;
    core.active = true;
    core.x = x;
    core.y = y;
    core.vx = (random() - 0.5) * 60;
    core.vy = CORE.drift;
    core.t = 0;
  }

  function spawnPowerup(kind, x, y) {
    const item = free(powerups);
    if (item === null) return;
    item.active = true;
    item.kind = kind;
    item.x = x;
    item.y = y;
    item.t = 0;
  }

  function spawnParticles(x, y, color, count, speed) {
    let made = 0;
    for (let i = 0; i < particles.length && made < count; i += 1) {
      const p = particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = 0.35 + random() * 0.45;
      p.life = p.maxLife;
      p.color = color;
      p.size = 2 + random() * 3;
      made += 1;
    }
  }

  function spawnFloater(x, y, text, color) {
    const floater = free(floaters);
    if (floater === null) return;
    floater.active = true;
    floater.x = x;
    floater.y = y;
    floater.text = text;
    floater.color = color;
    floater.life = 1.1;
  }

  /** Move everything one fixed step. `aim` is the tug's position, for aimed shots. */
  function update(dt, aim) {
    player.fireTimer -= dt;
    if (player.spreadTimer > 0) player.spreadTimer -= dt;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.y < -20 || bullet.x < -20 || bullet.x > FIELD.width + 20) bullet.active = false;
    }
    for (const bullet of enemyBullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.y > FIELD.height + 20 || bullet.y < -20 || bullet.x < -20 || bullet.x > FIELD.width + 20) bullet.active = false;
    }
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      enemy.t += dt;
      const spec = ENEMY[enemy.kind];
      if (enemy.kind === KIND_DART) {
        enemy.vx = Math.sin(enemy.t * 2.4 + enemy.phase) * 70;
        enemy.x += enemy.vx * dt;
        enemy.y += spec.speed * dt;
      } else if (enemy.kind === KIND_WEAVER) {
        enemy.x += Math.sin(enemy.t * 3.1 + enemy.phase) * 190 * dt;
        enemy.y += spec.speed * dt;
      } else if (enemy.kind === KIND_BRUTE) {
        if (enemy.y < 130 + Math.sin(enemy.phase) * 40) {
          enemy.y += spec.speed * dt;
        } else {
          enemy.x += Math.sin(enemy.t * 1.2 + enemy.phase) * 90 * dt;
          enemy.fireTimer -= dt;
          if (enemy.fireTimer <= 0) {
            enemy.fireTimer = 2.1 + random() * 0.7;
            const dx = aim.x - enemy.x;
            const dy = aim.y - enemy.y;
            const len = Math.hypot(dx, dy) || 1;
            spawnEnemyBullet(enemy.x, enemy.y + 20, (dx / len) * ENEMY_BULLET.speed, (dy / len) * ENEMY_BULLET.speed);
          }
        }
      } else if (enemy.kind === KIND_MOTHER) {
        if (enemy.y < 110) {
          enemy.y += spec.speed * dt;
        } else {
          enemy.x += Math.sin(enemy.t * 0.7 + enemy.phase) * 60 * dt;
          enemy.fireTimer -= dt;
          if (enemy.fireTimer <= 0) {
            enemy.fireTimer = 2.6;
            for (let i = 0; i < 8; i += 1) {
              const angle = (i / 8) * Math.PI * 2 + enemy.t;
              spawnEnemyBullet(enemy.x, enemy.y, Math.cos(angle) * ENEMY_BULLET.speed * 0.8, Math.sin(angle) * ENEMY_BULLET.speed * 0.8);
            }
          }
        }
      }
      if (enemy.y > FIELD.height + 60) enemy.active = false;
    }
    for (const core of cores) {
      if (!core.active) continue;
      core.t += dt;
      core.x += core.vx * dt + Math.sin(core.t * 3) * 12 * dt;
      core.y += core.vy * dt;
      if (core.y > FIELD.height + 20) core.active = false;
    }
    for (const item of powerups) {
      if (!item.active) continue;
      item.t += dt;
      item.y += POWERUP.drift * dt;
      if (item.y > FIELD.height + 20) item.active = false;
    }
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
    for (const floater of floaters) {
      if (!floater.active) continue;
      floater.life -= dt;
      floater.y -= 34 * dt;
      if (floater.life <= 0) floater.active = false;
    }
  }

  return {
    player, bullets, enemyBullets, enemies, cores, powerups, particles, floaters,
    reset, spawnEnemy, firePlayerGuns, spawnEnemyBullet, spawnCore, spawnPowerup,
    spawnParticles, spawnFloater, update,
  };
}
