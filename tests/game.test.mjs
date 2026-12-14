// Run: node tests/game.test.mjs
// Checks that every obstacle pattern can be beaten at every speed, that long random
// tracks can be beaten from start to finish, and the basic physics and scoring rules.
import assert from 'node:assert/strict';
import { PATTERNS, speedAt, gapAfter, START_SPEED, MAX_SPEED, makeRng, extendTrack, START_GAP } from '../public/js/track.js';
import { createGame, step, stepPlayer, newPlayer, scoreOf, distanceOf, COIN_POINTS } from '../public/js/game.js';

/** Searches for a sequence of button states (held / not held per step) that reaches goalX alive. */
function solvable(objs, start, goalX) {
  const key = (p) => `${Math.round(p.x * 1e4)}|${Math.round(p.y * 1e3)}|${Math.round(p.vy * 1e2)}|${p.grounded}|${p.lastOrb}`;
  const seen = new Set();
  const stack = [start];
  while (stack.length) {
    const p = stack.pop();
    if (p.x >= goalX) return true;
    // Push "held" first so "not held" is tried first (fewer jumps).
    for (const held of [true, false]) {
      const next = stepPlayer(objs, { ...p }, held);
      if (next.dead) continue;
      const k = key(next);
      if (seen.has(k)) continue;
      seen.add(k);
      stack.push(next);
    }
  }
  return false;
}

// 1. Every pattern is beatable at every speed, including landing safely after it.
for (const pat of PATTERNS) {
  for (let speed = START_SPEED; speed <= MAX_SPEED; speed += 0.5) {
    const x0 = (speed - START_SPEED) * 220 + 12;       // place where the track runs at this speed
    const objs = pat.objs.map((o, id) => ({ ...o, x: o.x + x0, id })).sort((a, b) => a.x - b.x);
    const start = { ...newPlayer(), x: x0 - 10 };
    const goal = x0 + pat.len + gapAfter(speedAt(x0 + pat.len)) + (pat.after || 0);
    assert.ok(solvable(objs, start, goal), `pattern "${pat.name}" cannot be beaten at speed ${speed}`);
  }
}
console.log(`OK: ${PATTERNS.length} patterns beatable at speeds ${START_SPEED}-${MAX_SPEED}`);

// 2. Whole random tracks are beatable from start to past max speed.
const LENGTH = 2200;
for (let seed = 1; seed <= 40; seed++) {
  let id = 0;
  const objs = [];
  extendTrack(objs, START_GAP, LENGTH + 40, makeRng(seed), () => id++);
  for (let i = 1; i < objs.length; i++) {
    assert.ok(objs[i].x >= objs[i - 1].x - 0, `track ${seed} is not sorted at ${i}`);
  }
  assert.ok(solvable(objs, newPlayer(), LENGTH), `track with seed ${seed} cannot be beaten`);
}
console.log(`OK: 40 random tracks of ${LENGTH} tiles beatable`);

// 3. Physics basics.
{
  // Running into the side of a block kills; jumping onto it is safe.
  const wall = [{ t: 'block', x: 5, y: 0, id: 0 }, { t: 'block', x: 5, y: 1, id: 1 }];
  const p = newPlayer();
  while (!p.dead && p.x < 10) stepPlayer(wall, p, false);
  assert.ok(p.dead, 'running into a wall must kill');

  const spike = [{ t: 'spike', x: 5, y: 0, id: 0 }];
  const q = newPlayer();
  while (!q.dead && q.x < 10) stepPlayer(spike, q, false);
  assert.ok(q.dead, 'running into a spike must kill');

  const block = [{ t: 'block', x: 6, y: 0, id: 0 }];
  const r = newPlayer();
  let landed = false;
  while (!r.dead && r.x < 9) {
    stepPlayer(block, r, r.x > 1.5 && r.x < 1.7);
    if (r.grounded && r.y === 1) landed = true;
  }
  assert.ok(!r.dead && landed, 'jumping onto a block must land on it');

  // A coin counts once.
  const coins = [{ t: 'coin', x: 3, y: 0, id: 0 }];
  const c = newPlayer();
  while (c.x < 6) stepPlayer(coins, c, false);
  assert.equal(c.coins, 1);
}
console.log('OK: physics basics');

// 4. Full game loop and score.
for (let seed = 1; seed <= 200; seed++) {
  const game = createGame(seed);
  const rng = makeRng(seed * 7);
  let held = false;
  for (let i = 0; i < 120 * 60 && !game.player.dead; i++) {
    if (rng() < 0.03) held = !held;
    step(game, held);
  }
  const p = game.player;
  const score = scoreOf(p);
  assert.ok(Number.isInteger(score) && score >= 0 && score <= 100000, `bad score ${score}`);
  assert.equal(score, distanceOf(p) + p.coins * COIN_POINTS);
  assert.ok(p.coins <= distanceOf(p), 'rules require coins <= distance');
  assert.ok(game.world.objs.length < 2000, 'old objects must be dropped');
}
console.log('OK: 200 random games, scores valid');
