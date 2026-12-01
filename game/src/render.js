// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Neon deep-space look: a pre-rendered
// nebula, three drifting star layers, bold vector ships, and a HUD that reads
// at a glance when shrunk — score big at the top centre, lives as ship icons
// in the top-left corner, wave at the top right.
import { BULLET, CORE, ENEMY, ENEMY_BULLET, FIELD, FONT, FONT_BODY, LIVES, MAX_BOMBS, PALETTE, PLAYER, POWERUP, WAVE } from './config.js';
import { createRandom } from './random.js';
import { KIND_BRUTE, KIND_DART, KIND_MOTHER, KIND_WEAVER } from './entities.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 720, line: 32 };
const STAR_LAYERS = 3;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const comboLabel = cachedLabel('COMBO x');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');

  // The nebula is painted once, at boot, from a fixed seed: the same sky
  // every run, and no per-frame gradient cost.
  const nebula = document.createElement('canvas');
  nebula.width = FIELD.width;
  nebula.height = FIELD.height;
  {
    const nctx = nebula.getContext('2d');
    const random = createRandom(20261202);
    nctx.fillStyle = PALETTE.deep;
    nctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const blobs = [
      { x: 300, y: 180, r: 420, color: PALETTE.nebulaA },
      { x: 1020, y: 480, r: 460, color: PALETTE.nebulaB },
      { x: 900, y: 120, r: 300, color: PALETTE.nebulaA },
      { x: 180, y: 600, r: 320, color: PALETTE.nebulaB },
    ];
    for (const blob of blobs) {
      const gradient = nctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
      gradient.addColorStop(0, blob.color);
      gradient.addColorStop(1, 'rgba(10, 14, 36, 0)');
      nctx.fillStyle = gradient;
      nctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    for (let i = 0; i < 170; i += 1) {
      nctx.fillStyle = `rgba(223, 232, 255, ${0.25 + random() * 0.6})`;
      nctx.fillRect(random() * FIELD.width, random() * FIELD.height, random() < 0.12 ? 2 : 1, random() < 0.12 ? 2 : 1);
    }
  }

  // Three star layers drift down at different speeds for depth.
  const stars = [];
  {
    const random = createRandom(777);
    for (let layer = 0; layer < STAR_LAYERS; layer += 1) {
      for (let i = 0; i < 46; i += 1) {
        stars.push({
          x: random() * FIELD.width,
          y: random() * FIELD.height,
          speed: 14 + layer * 22,
          size: layer === 2 ? 2 : 1,
          alpha: 0.35 + layer * 0.25,
        });
      }
    }
  }

  const fonts = new Map();
  function font(size, display) {
    const key = `${size}|${display ? 'd' : 'b'}`;
    if (!fonts.has(key)) fonts.set(key, `${display ? '900' : '700'} ${size}px ${display ? FONT : FONT_BODY}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, display) {
    context.font = font(size, display);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Map a pointer position in CSS pixels to playfield coordinates. */
  function screenToField(cssX, cssY) {
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width;
    const cssH = rect.height;
    const scale = Math.min(cssW / FIELD.width, cssH / FIELD.height);
    const ox = (cssW - FIELD.width * scale) / 2;
    const oy = (cssH - FIELD.height * scale) / 2;
    return { x: (cssX - ox) / scale, y: (cssY - oy) / scale };
  }

  function drawStars(dt) {
    for (const star of stars) {
      star.y += star.speed * dt;
      if (star.y > FIELD.height) {
        star.y = -2;
        star.x = (star.x + 37) % FIELD.width;
      }
      context.globalAlpha = star.alpha;
      context.fillStyle = PALETTE.star;
      context.fillRect(star.x, star.y, star.size, star.size * 2);
    }
    context.globalAlpha = 1;
  }

  function drawShipIcon(x, y, size, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, y - size);
    context.lineTo(x + size * 0.8, y + size * 0.7);
    context.lineTo(x, y + size * 0.3);
    context.lineTo(x - size * 0.8, y + size * 0.7);
    context.closePath();
    context.fill();
  }

  function drawPlayer(player, elapsed) {
    // Blink while invulnerable after a hit: hidden on every other tenth.
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    const x = player.x;
    const y = player.y;
    // Engine flame, flickering with thrust.
    const flame = (10 + player.thrust * 14) * (0.8 + 0.2 * Math.sin(elapsed * 40));
    context.fillStyle = '#ff9f1c';
    context.beginPath();
    context.moveTo(x - 5, y + 12);
    context.lineTo(x, y + 12 + flame);
    context.lineTo(x + 5, y + 12);
    context.closePath();
    context.fill();
    context.fillStyle = '#ffd23f';
    context.beginPath();
    context.moveTo(x - 3, y + 12);
    context.lineTo(x, y + 12 + flame * 0.55);
    context.lineTo(x + 3, y + 12);
    context.closePath();
    context.fill();
    // Hull: a sleek salvage tug, nose up.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(x, y - 18);
    context.lineTo(x + 14, y + 10);
    context.lineTo(x + 6, y + 6);
    context.lineTo(x, y + 12);
    context.lineTo(x - 6, y + 6);
    context.lineTo(x - 14, y + 10);
    context.closePath();
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(x, y - 6, 3.5, 0, Math.PI * 2);
    context.fill();
    if (player.shield) {
      context.strokeStyle = 'rgba(55, 244, 255, 0.8)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, 26 + Math.sin(elapsed * 5) * 2, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawEnemy(enemy, elapsed) {
    const spec = ENEMY[enemy.kind];
    const x = enemy.x;
    const y = enemy.y;
    context.fillStyle = spec.color;
    if (enemy.kind === KIND_DART) {
      context.beginPath();
      context.moveTo(x, y + 16);
      context.lineTo(x + 14, y - 12);
      context.lineTo(x, y - 4);
      context.lineTo(x - 14, y - 12);
      context.closePath();
      context.fill();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(x, y + 2, 3, 0, Math.PI * 2);
      context.fill();
    } else if (enemy.kind === KIND_WEAVER) {
      context.save();
      context.translate(x, y);
      context.rotate(Math.sin(enemy.t * 2) * 0.3);
      context.beginPath();
      context.moveTo(0, -16);
      context.lineTo(13, 0);
      context.lineTo(0, 16);
      context.lineTo(-13, 0);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(0,0,0,0.35)';
      context.beginPath();
      context.moveTo(0, -8);
      context.lineTo(7, 0);
      context.lineTo(0, 8);
      context.lineTo(-7, 0);
      context.closePath();
      context.fill();
      context.restore();
    } else if (enemy.kind === KIND_BRUTE) {
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = x + Math.cos(angle) * spec.radius;
        const py = y + Math.sin(angle) * spec.radius;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.fillStyle = '#2b0000';
      context.beginPath();
      context.arc(x, y, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffb3ab';
      context.beginPath();
      context.arc(x, y, 4, 0, Math.PI * 2);
      context.fill();
      // Health pips above the hull.
      for (let i = 0; i < spec.hp; i += 1) {
        context.fillStyle = i < enemy.hp ? '#ff8a80' : 'rgba(255,255,255,0.25)';
        context.fillRect(x - 15 + i * 11, y - spec.radius - 12, 8, 4);
      }
    } else if (enemy.kind === KIND_MOTHER) {
      context.save();
      context.translate(x, y);
      context.rotate(elapsed * 0.4);
      context.strokeStyle = spec.color;
      context.lineWidth = 3;
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2;
        const px = Math.cos(angle) * (spec.radius + 12);
        const py = Math.sin(angle) * (spec.radius + 12);
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.stroke();
      context.restore();
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = x + Math.cos(angle) * spec.radius;
        const py = y + Math.sin(angle) * spec.radius;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.fillStyle = '#1a0033';
      context.beginPath();
      context.arc(x, y, 16, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#e9d5ff';
      context.beginPath();
      context.arc(x, y, 8, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawEntities(state, elapsed) {
    const entities = state.entities;
    // Player bolts: bright cyan capsules.
    context.lineCap = 'round';
    for (const bullet of entities.bullets) {
      if (!bullet.active) continue;
      context.strokeStyle = '#9ff8ff';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(bullet.x, bullet.y + 8);
      context.lineTo(bullet.x, bullet.y - 8);
      context.stroke();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(bullet.x, bullet.y + 5);
      context.lineTo(bullet.x, bullet.y - 5);
      context.stroke();
    }
    // Enemy bolts: hot pink orbs.
    for (const bullet of entities.enemyBullets) {
      if (!bullet.active) continue;
      context.fillStyle = '#ff5c8a';
      context.beginPath();
      context.arc(bullet.x, bullet.y, ENEMY_BULLET.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffd7e4';
      context.beginPath();
      context.arc(bullet.x, bullet.y, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    for (const enemy of entities.enemies) {
      if (enemy.active) drawEnemy(enemy, elapsed);
    }
    // Cores: spinning gold diamonds with a pulsing ring.
    for (const core of entities.cores) {
      if (!core.active) continue;
      const pulse = 1 + Math.sin(core.t * 6) * 0.15;
      context.save();
      context.translate(core.x, core.y);
      context.rotate(core.t * 2);
      context.fillStyle = PALETTE.core;
      context.beginPath();
      context.moveTo(0, -CORE.radius * pulse);
      context.lineTo(CORE.radius * 0.7 * pulse, 0);
      context.lineTo(0, CORE.radius * pulse);
      context.lineTo(-CORE.radius * 0.7 * pulse, 0);
      context.closePath();
      context.fill();
      context.restore();
      context.strokeStyle = 'rgba(255, 210, 63, 0.5)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(core.x, core.y, CORE.radius + 5 + Math.sin(core.t * 6) * 2, 0, Math.PI * 2);
      context.stroke();
    }
    // Power-ups: a coloured disc with its letter.
    for (const item of entities.powerups) {
      if (!item.active) continue;
      const color = item.kind === 'spread' ? '#37f4ff' : item.kind === 'shield' ? '#7aa2ff' : '#ff9f1c';
      const letter = item.kind === 'spread' ? 'S' : item.kind === 'shield' ? 'H' : 'B';
      context.fillStyle = color;
      context.beginPath();
      context.arc(item.x, item.y, POWERUP.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#05060f';
      text(letter, item.x, item.y + 6, 15, '#05060f', 'center', true);
    }
    drawPlayer(entities.player, elapsed);
    // Sparks.
    for (const p of entities.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
    // Floating score popups.
    for (const floater of entities.floaters) {
      if (!floater.active) continue;
      context.globalAlpha = Math.min(1, floater.life);
      text(floater.text, floater.x, floater.y, 20, floater.color, 'center', true);
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    // Score, big, at the top centre.
    text(scoreLabel(state.score), FIELD.width / 2, 44, 34, PALETTE.text, 'center', true);
    if (state.combo > 1) {
      text(comboLabel(state.combo), FIELD.width / 2, 74, 20, PALETTE.gold, 'center', true);
    }
    // Lives as ship icons in the top-left corner.
    text('LIVES', 24, 30, 16, PALETTE.muted, 'left', true);
    for (let life = 0; life < LIVES; life += 1) {
      drawShipIcon(40 + life * 30, 52, 9, life < state.lives ? PALETTE.player : 'rgba(255,255,255,0.18)');
    }
    // Wave number, top right — and the bombs under it.
    text(waveLabel(state.wave), FIELD.width - 24, 44, 28, PALETTE.text, 'right', true);
    text('BOMB', FIELD.width - 24, 74, 14, PALETTE.muted, 'right', true);
    for (let bomb = 0; bomb < MAX_BOMBS; bomb += 1) {
      context.fillStyle = bomb < state.bombs ? '#ff9f1c' : 'rgba(255,255,255,0.18)';
      context.beginPath();
      context.arc(FIELD.width - 34 - bomb * 22, 82, 6, 0, Math.PI * 2);
      context.fill();
    }
    if (state.entities.player.spreadTimer > 0) {
      text(`SPREAD ${Math.ceil(state.entities.player.spreadTimer)}s`, FIELD.width - 24, 108, 15, PALETTE.player, 'right', true);
    }
    if (state.entities.player.shield) {
      text('SHIELD', FIELD.width - 24, 130, 15, '#7aa2ff', 'right', true);
    }
  }

  function drawWaveBanner(state) {
    if (state.betweenWaves > 0) {
      const bonus = WAVE.clearPoints * state.wave;
      context.globalAlpha = Math.min(1, state.betweenWaves);
      text(`WAVE ${state.wave} CLEAR  +${bonus}`, FIELD.width / 2, 220, 36, PALETTE.gold, 'center', true);
      text(`WAVE ${state.wave + 1} INCOMING`, FIELD.width / 2, 258, 20, PALETTE.text, 'center', true);
      context.globalAlpha = 1;
    }
  }

  function drawHint(state) {
    if (state.wave === 1 && state.elapsed < 7) {
      text('STEER WITH ARROWS / WASD OR MOUSE  ·  SPACE = NOVA BOMB  ·  P = PAUSE', FIELD.width / 2, FIELD.height - 18, 16, PALETTE.muted, 'center', true);
    }
  }

  function drawPanel(title, titleColor, lines, prompt) {
    const height = 150 + lines.length * PANEL.line + 66;
    const width = PANEL.width;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 74, 52, titleColor, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      text(line.text, FIELD.width / 2, y + 132 + index * PANEL.line, line.size || 19, line.color || PALETTE.muted, 'center', false);
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.core, 'center', true);
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(world, screen, best, dt) {
    const state = world.state;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = state.shake > 0 ? state.shake * 14 : 0;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + sx * view.scale, view.y + sy * view.scale);
    context.drawImage(nebula, 0, 0);
    drawStars(dt);
    drawEntities(state, state.elapsed);
    if (state.flash > 0) {
      context.globalAlpha = Math.min(0.7, state.flash * 2);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
    }
    if (screen === SCREEN_TITLE) {
      drawPanel('NOVA SALVAGE', PALETTE.player, [
        { text: 'SALVAGE THE DRIFT. DODGE THE SWARM.', size: 21, color: PALETTE.text },
        { text: 'Steer with arrows / WASD or mouse — the guns fire on their own.', size: 19 },
        { text: 'Bank glowing cores to grow your combo. Kills up close pay TRIPLE.', size: 19 },
        { text: 'SPACE drops a Nova Bomb. P pauses. M mutes.', size: 19 },
        { text: 'Every core you bank is a bounty earned — the best pilots get paid on make.fun.', size: 17, color: PALETTE.gold },
        { text: bestLabel(best), size: 19, color: PALETTE.text },
      ], 'PRESS SPACE OR CLICK TO LAUNCH');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PLAY) {
      drawWaveBanner(state);
      drawHint(state);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PALETTE.text, [
        { text: 'The swarm will wait for you.', size: 20 },
      ], 'PRESS P TO RESUME');
    } else if (screen === SCREEN_OVER) {
      const total = state.banked + state.killPoints + state.dangerPoints + state.corePoints + state.wavePoints;
      const lines = [
        { text: finalLabel(state.score), size: 40, color: PALETTE.gold },
      ];
      if (state.banked > 0) lines.push({ text: `Banked in earlier waves — ${state.banked.toLocaleString('en-US')} pts`, size: 19, color: PALETTE.text });
      lines.push(
        { text: `Drone kills: ${state.kills} — ${state.killPoints.toLocaleString('en-US')} pts`, size: 19, color: PALETTE.text },
        { text: `Danger bonus: ${state.dangerKills} close kills — +${state.dangerPoints.toLocaleString('en-US')} pts`, size: 19, color: PALETTE.text },
        { text: `Cores banked: ${state.coresBanked} — ${state.corePoints.toLocaleString('en-US')} pts`, size: 19, color: PALETTE.text },
        { text: `Wave bonuses: ${state.wavePoints.toLocaleString('en-US')} pts  ·  Total ${total.toLocaleString('en-US')} pts`, size: 19, color: PALETTE.text },
        { text: state.lastDeath ? `Last run ended: ${state.lastDeath}` : '', size: 18, color: '#ff8a80' },
        { text: bestLabel(best), size: 19, color: PALETTE.text },
      );
      drawPanel('GAME OVER', '#ff5c8a', lines, 'PRESS SPACE TO FLY AGAIN');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToField };
}
