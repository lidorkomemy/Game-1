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

export const START_SPEED = 8;   // tiles per second
export const MAX_SPEED = 16;
const SPEED_RAMP = 300;         // +1 tile/s every 300 tiles
export const START_GAP = 22;    // empty tiles before the first obstacle

/** Running speed at distance x. The game speeds up as you go. */
export function speedAt(x) {
  return Math.min(MAX_SPEED, START_SPEED + Math.max(0, x) / SPEED_RAMP);
}

/** Difficulty level 1–4: harder patterns unlock with distance. */
export function levelAt(x) {
  return Math.min(4, 1 + Math.floor(Math.max(0, x) / 350));
}

const S = (x, y = 0) => ({ t: 'spike', x, y });
const B = (x, y = 0) => ({ t: 'block', x, y });
const O = (x, y) => ({ t: 'orb', x, y });
const C = (x, y) => ({ t: 'coin', x, y });
const blocks = (from, to, y = 0) => Array.from({ length: to - from + 1 }, (_, i) => B(from + i, y));

// Each pattern: a name, the level it unlocks at, its length in tiles and its objects.
export const PATTERNS = [
  { name: 'spike', level: 1, len: 1, objs: [S(0), C(0, 2.6)] },
  { name: 'double-spike', level: 1, len: 2, objs: [S(0), S(1)] },
  { name: 'block', level: 1, len: 1, objs: [B(0)] },
  { name: 'block-run', level: 1, len: 5, objs: [...blocks(0, 4), C(2, 1.2), C(3, 1.2), C(4, 1.2)] },
  { name: 'coin-arc', level: 1, len: 3, objs: [C(0, 1.5), C(1, 2.4), C(2, 1.5)] },
  { name: 'triple-spike', level: 2, len: 3, objs: [S(0), S(1), S(2), C(1, 2.6)] },
  { name: 'block-then-spikes', level: 2, len: 3, objs: [B(0), S(1), S(2)] },
  { name: 'spike-on-run', level: 2, len: 6, objs: [...blocks(0, 5), S(3, 1)] },
  { name: 'stairs', level: 2, len: 6, objs: [...blocks(0, 5), ...blocks(3, 5, 1), C(4, 2.2)] },
  { name: 'orb-bridge', level: 3, len: 6, objs: [S(0), S(1), S(2), S(3), S(4), S(5), O(2, 2), C(4, 3.2)] },
  { name: 'spikes-between-blocks', level: 3, len: 5, objs: [B(0), S(1), S(2), S(3), B(4)] },
  { name: 'high-step', level: 3, len: 7, objs: [...blocks(0, 6), ...blocks(4, 6, 1), S(2, 1)] },
  { name: 'double-orb', level: 4, len: 10, objs: [...Array.from({ length: 10 }, (_, i) => S(i)), O(2, 2), O(6, 2.5), C(8, 3.5)] },
  { name: 'spike-runs', level: 4, len: 9, objs: [...blocks(0, 8), S(2, 1), S(6, 1)] },
];

/** Empty tiles needed after a pattern before the next one, at this speed. */
export function gapAfter(speed) {
  return Math.ceil(speed * 0.55) + 2;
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
    x += pick.len + gapAfter(speedAt(x + pick.len)) + Math.floor(rng() * 3);
  }
  return x;
}
