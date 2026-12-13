// Simulates many random games and checks the game invariants.
// Run: node tests/game.test.mjs
import assert from 'node:assert/strict';
import { newGame, playCard, cardsLeft, createDeck, shuffle } from '../public/js/game.js';

const GAMES = 5000;
const MAX_SCORE = 1500; // must match firestore.rules

function totalCards(s) {
  return cardsLeft(s.player) + cardsLeft(s.cpu) + s.player.won + s.cpu.won;
}

// Deck sanity.
const deck = createDeck();
assert.equal(deck.length, 52);
assert.equal(new Set(deck.map(c => c.rank + c.suit)).size, 52);
assert.equal(shuffle(deck).length, 52);

let maxSeen = 0, wars = 0, results = { win: 0, lose: 0, draw: 0 };
const strategies = [
  () => 0,                                              // always first card
  (h) => h.reduce((b, c, i) => (c.rank > h[b].rank ? i : b), 0), // highest
  (h) => Math.floor(Math.random() * h.length),          // random
];

for (let g = 0; g < GAMES; g++) {
  const s = newGame();
  const pick = strategies[g % strategies.length];
  assert.equal(s.player.hand.length, 3);
  assert.equal(totalCards(s), 52);

  while (!s.over) {
    const before = s.score;
    const r = playCard(s, pick(s.player.hand));
    assert.equal(totalCards(s), 52, 'cards must be conserved');
    assert.ok(r.points.total >= 0);
    assert.equal(s.score, before + r.points.total);
    assert.ok(s.round <= 26, 'game must end within 26 rounds');
    wars += r.wars.length;
  }

  assert.ok(Number.isInteger(s.score) && s.score >= 0 && s.score <= MAX_SCORE, `score ${s.score}`);
  assert.ok(s.player.won + s.cpu.won === 52);
  assert.ok(s.player.won <= 52);
  results[s.result]++;
  maxSeen = Math.max(maxSeen, s.score);
  assert.throws(() => playCard(s, 0), /over/);
}

// Invalid input.
assert.throws(() => playCard(newGame(), 5), /Invalid/);

console.log(`OK: ${GAMES} games, results ${JSON.stringify(results)}, wars ${wars}, max score ${maxSeen}`);
