// Pure game logic for "War" with a 3-card hand. No DOM, no Firebase:
// runs both in the browser and in Node (see tests/game.test.mjs).

export const HAND_SIZE = 3;
export const WAR_FACE_DOWN = 3;

export const POINTS = {
  perCard: 10,     // every card the player wins
  warWin: 25,      // winning a war (a round that started with a tie)
  streakBonus: 5,  // each win from the 3rd consecutive win on
  streakFrom: 3,
  gameWin: 50,     // finishing with more cards than the computer
};

const SUITS = ['♠', '♥', '♦', '♣'];
const RANK_LABELS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

export function rankLabel(rank) {
  return RANK_LABELS[rank] ?? String(rank);
}

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) deck.push({ rank, suit });
  }
  return deck;
}

export function shuffle(cards, rng = Math.random) {
  const a = cards.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newSide(cards) {
  const side = { deck: cards, hand: [], won: 0 };
  refill(side);
  return side;
}

function refill(side) {
  while (side.hand.length < HAND_SIZE && side.deck.length > 0) {
    side.hand.push(side.deck.shift());
  }
}

export function cardsLeft(side) {
  return side.deck.length + side.hand.length;
}

// Takes the next card for a war: from the deck first, then from the hand.
function takeForWar(side) {
  if (side.deck.length > 0) return side.deck.shift();
  if (side.hand.length > 0) return side.hand.shift();
  return null;
}

export function newGame(rng = Math.random) {
  const deck = shuffle(createDeck(), rng);
  return {
    player: newSide(deck.slice(0, 26)),
    cpu: newSide(deck.slice(26)),
    round: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    warsWon: 0,
    over: false,
    result: null, // 'win' | 'lose' | 'draw' when over
  };
}

/**
 * Plays one round: the player plays hand[index], the computer plays a random
 * card from its hand. Mutates `state` and returns a description of the round
 * for the UI.
 */
export function playCard(state, index, rng = Math.random) {
  if (state.over) throw new Error('Game is over');
  const { player, cpu } = state;
  if (!Number.isInteger(index) || index < 0 || index >= player.hand.length) {
    throw new Error('Invalid card index');
  }

  const playerCard = player.hand.splice(index, 1)[0];
  const cpuCard = cpu.hand.splice(Math.floor(rng() * cpu.hand.length), 1)[0];
  const pot = [playerCard, cpuCard];
  const wars = [];

  let pUp = playerCard;
  let cUp = cpuCard;
  let winner = null;

  while (pUp.rank === cUp.rank) {
    // War: up to 3 face-down cards and one face-up card per side.
    const war = { playerCards: [], cpuCards: [] };
    for (let i = 0; i < WAR_FACE_DOWN + 1; i++) {
      const p = takeForWar(player);
      const c = takeForWar(cpu);
      if (p) war.playerCards.push(p);
      if (c) war.cpuCards.push(c);
    }
    wars.push(war);
    pot.push(...war.playerCards, ...war.cpuCards);

    const pLast = war.playerCards.at(-1);
    const cLast = war.cpuCards.at(-1);
    if (!pLast && !cLast) { winner = 'split'; break; }
    if (!pLast) { winner = 'cpu'; break; }
    if (!cLast) { winner = 'player'; break; }
    pUp = pLast;
    cUp = cLast;
  }
  if (!winner) winner = pUp.rank > cUp.rank ? 'player' : 'cpu';

  // Hand out the pot.
  let playerGain = 0;
  if (winner === 'player') playerGain = pot.length;
  else if (winner === 'split') playerGain = Math.floor(pot.length / 2);
  player.won += playerGain;
  cpu.won += pot.length - playerGain;

  // Score.
  const points = { cards: playerGain * POINTS.perCard, war: 0, streak: 0, game: 0 };
  if (winner === 'player') {
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    if (wars.length > 0) { points.war = POINTS.warWin; state.warsWon += 1; }
    if (state.streak >= POINTS.streakFrom) points.streak = POINTS.streakBonus;
  } else {
    state.streak = 0;
  }

  state.round += 1;
  refill(player);
  refill(cpu);

  if (cardsLeft(player) === 0 || cardsLeft(cpu) === 0) {
    state.over = true;
    if (player.won > cpu.won) {
      state.result = 'win';
      points.game = POINTS.gameWin;
    } else {
      state.result = player.won < cpu.won ? 'lose' : 'draw';
    }
  }

  points.total = points.cards + points.war + points.streak + points.game;
  state.score += points.total;

  return { playerCard, cpuCard, wars, winner, potSize: pot.length, points };
}
