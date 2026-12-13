// Rendering only: builds DOM from game state. No game rules here.
import { rankLabel, cardsLeft } from './game.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const delay = (ms) => wait(reducedMotion() ? Math.min(ms, 400) : ms);

const SUIT_NAMES = { '♠': 'עלה', '♥': 'לב', '♦': 'יהלום', '♣': 'תלתן' };

export function showScreen(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  window.scrollTo(0, 0);
}

export function cardEl(card, { button = false, back = false, small = false } = {}) {
  const el = document.createElement(button ? 'button' : 'div');
  el.className = 'card';
  if (small) el.classList.add('small');
  if (back || !card) {
    el.classList.add('back');
    el.setAttribute('aria-label', 'קלף הפוך');
    return el;
  }
  if (card.suit === '♥' || card.suit === '♦') el.classList.add('red');
  const label = rankLabel(card.rank);
  el.setAttribute('aria-label', `${label} ${SUIT_NAMES[card.suit]}`);
  el.innerHTML = `<span class="corner">${label}<br>${card.suit}</span>
                  <span aria-hidden="true">${card.suit}</span>
                  <span class="corner bottom">${label}<br>${card.suit}</span>`;
  if (button) el.type = 'button';
  return el;
}

export function renderGame(state, nickname, onPick, locked = false) {
  $('hud-score').textContent = state.score;
  $('hud-round').textContent = `${state.round}/26`;
  $('hud-streak').textContent = state.streak;
  $('player-name').textContent = nickname;
  $('player-left').textContent = cardsLeft(state.player);
  $('player-won').textContent = state.player.won;
  $('cpu-left').textContent = cardsLeft(state.cpu);
  $('cpu-won').textContent = state.cpu.won;

  const cpuHand = $('cpu-hand');
  cpuHand.replaceChildren(...state.cpu.hand.map(() => cardEl(null, { back: true })));

  const hand = $('player-hand');
  hand.replaceChildren(...state.player.hand.map((card, i) => {
    const el = cardEl(card, { button: true });
    el.disabled = locked;
    el.addEventListener('click', () => onPick(i));
    return el;
  }));
}

export function lockHand() {
  $('player-hand').querySelectorAll('button').forEach((b) => { b.disabled = true; });
}

export function clearBattle() {
  $('slot-player').replaceChildren();
  $('slot-cpu').replaceChildren();
  const msg = $('battle-msg');
  msg.textContent = 'בחר קלף';
  msg.className = 'battle-msg';
}

function pile(cards, faceUpLast) {
  const wrap = document.createElement('div');
  wrap.className = 'war-pile';
  cards.forEach((c, i) => {
    const up = faceUpLast && i === cards.length - 1;
    const el = cardEl(c, { back: !up });
    el.classList.add('played');
    wrap.appendChild(el);
  });
  return wrap;
}

/** Animates one round. Resolves when the UI is ready for the next pick. */
export async function showRound(r) {
  const slotP = $('slot-player');
  const slotC = $('slot-cpu');
  const msg = $('battle-msg');
  msg.className = 'battle-msg';
  msg.textContent = '';

  const p = cardEl(r.playerCard); p.classList.add('played');
  const c = cardEl(r.cpuCard); c.classList.add('played');
  slotP.replaceChildren(p);
  slotC.replaceChildren(c);
  await delay(500);

  for (const war of r.wars) {
    const banner = $('war-banner');
    banner.hidden = false;
    banner.style.animation = 'none'; void banner.offsetWidth; banner.style.animation = '';
    msg.textContent = 'תיקו!';
    await delay(900);
    banner.hidden = true;
    slotP.replaceChildren(pile(war.playerCards, true));
    slotC.replaceChildren(pile(war.cpuCards, true));
    await delay(800);
  }

  const texts = { player: 'ניצחת! 🎉', cpu: 'המחשב לקח', split: 'חלוקה' };
  msg.textContent = r.wars.length && r.winner === 'player' ? 'ניצחת במלחמה! 🏆' : texts[r.winner];
  msg.classList.add(r.winner === 'player' ? 'win' : 'lose');
  const winSlot = r.winner === 'player' ? slotP : r.winner === 'cpu' ? slotC : null;
  winSlot?.querySelectorAll('.card:last-child').forEach((el) => el.classList.add('winner'));

  if (r.points.total > 0) {
    const parts = [];
    const add = (n, label) => { if (n) parts.push(`<span class="num">+${n}</span>${label ? ' ' + label : ''}`); };
    add(r.points.cards, '');
    add(r.points.war, 'מלחמה');
    add(r.points.streak, 'רצף');
    add(r.points.game, 'ניצחון');
    const pop = $('points-pop');
    pop.innerHTML = parts.join(' · ');
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
  }
  await delay(1000);
}

export function renderEnd(state) {
  const titles = { win: '🏆 ניצחת!', lose: '😅 המחשב ניצח', draw: '🤝 תיקו!' };
  $('end-title').textContent = titles[state.result];
  $('end-score').textContent = state.score;
  $('end-cards').textContent = state.player.won;
  $('end-wars').textContent = state.warsWon;
  $('end-streak').textContent = state.bestStreak;
}

export function setSaveStatus(text) {
  $('save-status').textContent = text;
}

export function renderLeaderboard(entries, error) {
  const status = $('lb-status');
  const list = $('lb-list');
  list.replaceChildren();
  if (error) { status.textContent = error; return; }
  if (!entries) { status.textContent = 'טוען…'; return; }
  if (entries.length === 0) { status.textContent = 'עדיין אין תוצאות – היה הראשון!'; return; }
  status.textContent = '10 התוצאות הגבוהות ביותר';
  for (const e of entries) {
    const li = document.createElement('li');
    if (e.mine) li.classList.add('mine');
    const name = document.createElement('div');
    name.className = 'lb-name';
    name.textContent = e.nickname + (e.mine ? ' (את/ה)' : '');
    if (e.date) {
      const d = document.createElement('span');
      d.className = 'lb-date';
      d.textContent = e.date.toLocaleDateString('he-IL');
      name.appendChild(d);
    }
    const score = document.createElement('div');
    score.className = 'lb-score';
    score.textContent = e.score;
    li.append(name, score);
    list.appendChild(li);
  }
}

export function showNicknameError(text) {
  const el = $('nickname-error');
  el.textContent = text || '';
  el.hidden = !text;
}
