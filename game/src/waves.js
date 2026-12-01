// The wave director: each wave is a queue of spawn groups in named
// formations — a line of darts, a V of weavers, a brute escort, and every
// fifth wave a mothership. Waves escalate in a readable way: more drones,
// tighter groups, faster spawns, and a new formation joins the mix.
import { FIELD, WAVE } from './config.js';
import { KIND_BRUTE, KIND_DART, KIND_MOTHER, KIND_WEAVER } from './entities.js';

const FORMATIONS = ['line', 'vee', 'column', 'scatter', 'escort'];

/**
 * Build the spawn queue for `wave`: a list of {at, kind, x, y} in time order.
 * `random` is the world's seeded generator, so the same seed replays the
 * same wave — the screenshot scenes depend on it.
 */
export function buildWave(wave, random) {
  const queue = [];
  let at = 0.5;
  const interval = Math.max(WAVE.groupIntervalMin, WAVE.groupInterval - wave * 0.12);
  const groups = 3 + Math.ceil(wave / 2);
  const drones = 6 + WAVE.extraPerWave * wave;

  for (let group = 0; group < groups; group += 1) {
    const formation = FORMATIONS[Math.min(group, FORMATIONS.length - 1)];
    const remaining = drones - queue.length;
    const count = Math.min(remaining, 3 + Math.floor(random() * 3));
    if (count <= 0) break;
    if (formation === 'line') {
      const y = -40;
      const gap = 90;
      const startX = 120 + random() * (FIELD.width - 240 - count * gap);
      for (let i = 0; i < count; i += 1) queue.push({ at, kind: KIND_DART, x: startX + i * gap, y });
    } else if (formation === 'vee') {
      const cx = FIELD.width / 2 + (random() - 0.5) * 400;
      for (let i = 0; i < count; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const step = Math.ceil(i / 2);
        queue.push({ at, kind: KIND_WEAVER, x: cx + side * step * 80, y: -40 - step * 46 });
      }
    } else if (formation === 'column') {
      const x = 100 + random() * (FIELD.width - 200);
      for (let i = 0; i < count; i += 1) queue.push({ at, kind: KIND_DART, x, y: -40 - i * 52 });
    } else if (formation === 'scatter') {
      for (let i = 0; i < count; i += 1) {
        queue.push({ at, kind: random() < 0.6 ? KIND_DART : KIND_WEAVER, x: 60 + random() * (FIELD.width - 120), y: -40 - random() * 60 });
      }
    } else {
      // escort: one brute flanked by darts.
      const cx = FIELD.width / 2 + (random() - 0.5) * 360;
      queue.push({ at, kind: KIND_BRUTE, x: cx, y: -50 });
      for (let i = 0; i < count; i += 1) {
        queue.push({ at, kind: KIND_DART, x: cx + (i - count / 2) * 70, y: -40 - 60 });
      }
    }
    at += interval;
  }

  // Every fifth wave a mothership anchors the formation — off-centre, so a
  // tug parked underneath cannot hose it down for free.
  if (wave % WAVE.motherEvery === 0) {
    queue.push({ at: 0.8, kind: KIND_MOTHER, x: FIELD.width / 2 + (random() - 0.5) * 520, y: -70 });
  }
  queue.sort((a, b) => a.at - b.at);
  return queue;
}

export function createDirector(random) {
  let queue = [];
  let elapsed = 0;

  function startWave(wave) {
    queue = buildWave(wave, random);
    elapsed = 0;
  }

  /** Spawn groups whose time has come; returns them for the world to place. */
  function step(dt) {
    elapsed += dt;
    const due = [];
    while (queue.length > 0 && queue[0].at <= elapsed) due.push(queue.shift());
    return due;
  }

  function pending() {
    return queue.length;
  }

  return { startWave, step, pending };
}
