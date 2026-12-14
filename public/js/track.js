// Obstacle patterns and the endless track generator. Pure logic: no DOM.
// Coordinates are in tiles: x grows to the right, y grows up, the ground is y = 0.
// Every object is one tile: { t: 'block' | 'spike' | 'orb' | 'coin', x, y }.

/** Seeded random numbers (mulberry32), so a track can be rebuilt in tests. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const START_SPEED = 9.5; // tiles per second
export const MAX_SPEED = 17.5;
const SPEED_RAMP = 220;         // +1 tile/s every 220 tiles
export const START_GAP = 20;    // empty tiles before the first obstacle
const LEVEL_EVERY = 200;        // a new difficulty level every 200 tiles
export const MAX_LEVEL = 5;

/** Running speed at distance x. The game speeds up as you go. */
export function speedAt(x) {
  return Math.min(MAX_SPEED, START_SPEED + Math.max(0, x) / SPEED_RAMP);
}

/** Difficulty level 1–5: harder patterns unlock with distance. */
export function levelAt(x) {
  return Math.min(MAX_LEVEL, 1 + Math.floor(Math.max(0, x) / LEVEL_EVERY));
}

const S = (x, y = 0) => ({ t: 'spike', x, y });
const B = (x, y = 0) => ({ t: 'block', x, y });
const O = (x, y) => ({ t: 'orb', x, y });
const P = (x, y = 0) => ({ t: 'pad', x, y });
const C = (x, y) => ({ t: 'coin', x, y });
const blocks = (from, to, y = 0) => Array.from({ length: to - from + 1 }, (_, i) => B(from + i, y));
const spikes = (from, to, y = 0) => Array.from({ length: to - from + 1 }, (_, i) => S(from + i, y));
const column = (x, height) => Array.from({ length: height }, (_, y) => B(x, y));

// Each pattern: a name, the level it unlocks at, its length in tiles and its objects.
// `after` adds empty tiles after patterns that end high in the air (orbs, pads).
// Every pattern is checked by the solver in tests/game.test.mjs at every speed.
export const PATTERNS = [
  // Level 1 – warm-up
  { name: 'spike', level: 1, len: 1, objs: [S(0), C(0, 2.6)] },
  { name: 'double-spike', level: 1, len: 2, objs: [...spikes(0, 1)] },
  { name: 'block', level: 1, len: 1, objs: [B(0)] },
  { name: 'block-run', level: 1, len: 5, objs: [...blocks(0, 4), C(2, 1.2), C(3, 1.2), C(4, 1.2)] },
  { name: 'triple-spike', level: 1, len: 3, objs: [...spikes(0, 2), C(1, 2.6)] },
  // Level 2 – blocks and pads
  { name: 'block-then-spikes', level: 2, len: 3, objs: [B(0), ...spikes(1, 2)] },
  { name: 'spike-on-run', level: 2, len: 6, objs: [...blocks(0, 5), S(3, 1)] },
  { name: 'stairs', after: 2, level: 2, len: 6, objs: [...blocks(0, 5), ...blocks(3, 5, 1), C(4, 2.2)] },
  { name: 'pad-hop', after: 4, level: 2, len: 7, objs: [P(0), ...spikes(2, 6), C(3, 3.5), C(4, 3.8), C(5, 3.5)] },
  // Level 3 – orbs and towers
  { name: 'orb-bridge', after: 4, level: 3, len: 6, objs: [...spikes(0, 5), O(2, 2), C(4, 3.2)] },
  { name: 'spikes-between-blocks', level: 3, len: 5, objs: [B(0), ...spikes(1, 3), B(4)] },
  { name: 'high-step', after: 2, level: 3, len: 7, objs: [...blocks(0, 6), ...blocks(4, 6, 1), S(2, 1)] },
  { name: 'pad-tower', after: 4, level: 3, len: 8, objs: [P(0), ...column(5, 3), ...column(6, 3), ...column(7, 3), C(6, 3.3)] },
  // Level 4 – longer chains
  { name: 'double-orb', after: 4, level: 4, len: 10, objs: [...spikes(0, 9), O(2, 2), O(6, 2.5), C(8, 3.5)] },
  { name: 'spike-runs', level: 4, len: 9, objs: [...blocks(0, 8), S(2, 1), S(6, 1)] },
  { name: 'tower-steps', after: 4, level: 4, len: 8, objs: [...blocks(0, 7), ...blocks(3, 7, 1), ...blocks(6, 7, 2), S(1, 1), C(7, 3.3)] },
  { name: 'pad-over-pit', after: 4, level: 4, len: 11, objs: [P(0), ...spikes(1, 6), ...blocks(7, 10), C(4, 4)] },
  // Level 5 – expert
  { name: 'orb-ladder', after: 4, level: 5, len: 14, objs: [...spikes(0, 13), O(2, 2), O(6, 2.5), O(10, 2.5), C(12, 3.5)] },
  { name: 'spike-maze', level: 5, len: 11, objs: [...blocks(0, 10), S(2, 1), S(7, 1), S(8, 1)] },
  { name: 'pad-to-orb', after: 4, level: 5, len: 12, objs: [P(0), ...spikes(1, 11), O(5, 2.5), O(9, 2.5), C(7, 4)] },
];

/** Empty tiles needed after a pattern before the next one, at this speed. */
export function gapAfter(speed) {
  return Math.ceil(speed * 0.4) + 1;
}

/**
 * Appends patterns to `objs` until the track reaches `toX`.
 * Returns the x where the next pattern would start.
 */
export function extendTrack(objs, fromX, toX, rng, nextId) {
  let x = fromX;
  while (x < toX) {
    const level = levelAt(x);
    const pool = PATTERNS.filter((p) => p.level <= level);
    // Newly unlocked patterns show up a bit more often.
    const weights = pool.map((p) => (p.level === level ? 2 : 1));
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    let pick = pool[0];
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) { pick = pool[i]; break; }
    }
    // Sorted by x, so the physics can stop scanning at the first object ahead of the player.
    const placed = pick.objs.map((o) => ({ ...o, x: o.x + x })).sort((a, b) => a.x - b.x);
    for (const o of placed) objs.push({ ...o, id: nextId() });
    x += pick.len + gapAfter(speedAt(x + pick.len)) + (pick.after || 0) + Math.floor(rng() * 2);
  }
  return x;
}
