// "Neon Run" game logic: physics, collisions and scoring. Pure: no DOM, no Firebase.
// Runs the same in the browser and in Node (tests). Units are tiles and seconds.
import { makeRng, speedAt, extendTrack, START_GAP } from './track.js';

export const DT = 1 / 120;          // fixed physics step
export const GRAVITY = 60;          // tiles/s²
export const JUMP_VELOCITY = 16.5;  // jump height ≈ 2.27 tiles
export const ORB_VELOCITY = 15.5;
export const PAD_VELOCITY = 21;    // pads launch ≈ 3.7 tiles high
const MAX_FALL = 30;
export const COIN_POINTS = 10;

const AHEAD = 60;   // generate this many tiles ahead of the player
const BEHIND = 8;   // drop objects this far behind the player

/** A fresh player at the start of the track. */
export function newPlayer() {
  return { x: 0, y: 0, vy: 0, grounded: true, rot: 0, dead: false, lastOrb: -1, coins: 0 };
}

/** Creates a whole game: a seeded endless track plus the player. */
export function createGame(seed = (Math.random() * 2 ** 32) >>> 0) {
  let id = 0;
  const world = { objs: [], genX: START_GAP, rng: makeRng(seed), nextId: () => id++ };
  const game = { seed, world, player: newPlayer(), time: 0 };
  ensureTrack(game);
  return game;
}

function ensureTrack(game) {
  const { world, player } = game;
  if (world.genX < player.x + AHEAD) {
    world.genX = extendTrack(world.objs, world.genX, player.x + AHEAD * 2, world.rng, world.nextId);
  }
  // Forget objects far behind (objs is sorted by x within each pattern; patterns are appended in order).
  let drop = 0;
  while (drop < world.objs.length && world.objs[drop].x < player.x - BEHIND) drop++;
  if (drop > 64) world.objs.splice(0, drop);
}

/** First index whose object could touch x (objects are appended in increasing pattern order). */
function firstNear(objs, x) {
  let lo = 0, hi = objs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (objs[mid].x < x - 12) lo = mid + 1; else hi = mid;
  }
  return lo;
}

const overlap = (ax0, ax1, ay0, ay1, bx0, bx1, by0, by1) => ax0 < bx1 && ax1 > bx0 && ay0 < by1 && ay1 > by0;

/**
 * Advances one fixed step. `held` = jump button is down.
 * Mutates `p` (player) and coin objects; returns p. Safe to call on a cloned player.
 */
export function stepPlayer(objs, p, held, dt = DT) {
  if (p.dead) return p;
  const speed = speedAt(p.x);
  const prevY = p.y;

  // Jump from the ground (holding the button keeps jumping on every landing).
  if (held && p.grounded) { p.vy = JUMP_VELOCITY; p.grounded = false; }

  p.vy = Math.max(-MAX_FALL, p.vy - GRAVITY * dt);
  p.y += p.vy * dt;
  p.x += speed * dt;
  p.grounded = false;

  // Ground.
  if (p.y <= 0) { p.y = 0; p.vy = 0; p.grounded = true; }

  const tolerance = Math.abs(p.vy) * dt + 0.02;
  for (let i = firstNear(objs, p.x); i < objs.length; i++) {
    const o = objs[i];
    if (o.x > p.x + 2) break;
    if (o.t === 'block') {
      // Block hitbox is the full tile; the player is a bit narrower for fairness.
      if (!overlap(p.x + 0.05, p.x + 0.95, p.y, p.y + 1, o.x, o.x + 1, o.y, o.y + 1)) continue;
      const top = o.y + 1;
      if (p.vy <= 0 && prevY >= top - tolerance) {
        p.y = top; p.vy = 0; p.grounded = true;   // landed on top
      } else {
        p.dead = true;                             // hit a side or the bottom
        return p;
      }
    } else if (o.t === 'spike') {
      // A narrow hitbox inside the drawn triangle.
      if (overlap(p.x + 0.1, p.x + 0.9, p.y + 0.1, p.y + 0.9, o.x + 0.3, o.x + 0.7, o.y, o.y + 0.6)) {
        p.dead = true;
        return p;
      }
    } else if (o.t === 'orb') {
      if (held && o.id > p.lastOrb &&
          overlap(p.x, p.x + 1, p.y, p.y + 1, o.x - 0.1, o.x + 1.1, o.y - 0.1, o.y + 1.1)) {
        p.vy = ORB_VELOCITY; p.grounded = false; p.lastOrb = o.id;
      }
    } else if (o.t === 'pad') {
      // Pads fire by themselves when the cube rolls over them.
      if (p.vy <= 0 && overlap(p.x + 0.1, p.x + 0.9, p.y, p.y + 1, o.x + 0.1, o.x + 0.9, o.y, o.y + 0.3)) {
        p.vy = PAD_VELOCITY; p.grounded = false;
      }
    } else if (o.t === 'coin') {
      if (!o.taken && overlap(p.x, p.x + 1, p.y, p.y + 1, o.x + 0.15, o.x + 0.85, o.y + 0.15, o.y + 0.85)) {
        o.taken = true;
        p.coins++;
      }
    }
  }

  // The cube spins in the air and settles flat on the ground.
  if (p.grounded) p.rot = Math.round(p.rot / (Math.PI / 2)) * (Math.PI / 2);
  else p.rot += 7 * dt;
  return p;
}

/** Advances the whole game by one fixed step. */
export function step(game, held) {
  if (game.player.dead) return game;
  stepPlayer(game.world.objs, game.player, held);
  game.time += DT;
  ensureTrack(game);
  return game;
}

/** Whole tiles travelled ("meters"). */
export function distanceOf(player) {
  return Math.max(0, Math.floor(player.x));
}

/** Score = meters + 10 per coin. */
export function scoreOf(player) {
  return distanceOf(player) + player.coins * COIN_POINTS;
}

export { speedAt };
