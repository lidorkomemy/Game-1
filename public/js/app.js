// Wires the screens, the game logic and Firebase together.
import { newGame, playCard } from './game.js';
import * as ui from './ui.js';
import * as fb from './firebase.js';

const NICK_KEY = 'war-nickname';
let state = null;
let nickname = '';
let busy = false;

function cleanNickname(raw) {
  return raw.replace(/\s+/g, ' ').trim();
}

function validateNickname(nick) {
  if (nick.length < 2) return 'הכינוי צריך להכיל לפחות 2 תווים';
  if (nick.length > 16) return 'הכינוי יכול להכיל עד 16 תווים';
  if (/[<>]/.test(nick)) return 'אין להשתמש בתווים < או >';
  if (/@|\d{7,}/.test(nick)) return 'רק כינוי, בלי מייל או מספר טלפון 🙂';
  return '';
}

function startGame() {
  state = newGame();
  busy = false;
  ui.clearBattle();
  ui.renderGame(state, nickname, onPick);
  ui.showScreen('game');
}

async function onPick(index) {
  if (busy || !state || state.over) return;
  busy = true;
  ui.lockHand();
  const result = playCard(state, index);
  ui.renderGame(state, nickname, onPick, true);
  await ui.showRound(result);
  if (state.over) {
    endGame();
  } else {
    ui.renderGame(state, nickname, onPick);
    busy = false;
  }
}

async function endGame() {
  ui.renderEnd(state);
  ui.showScreen('end');
  if (!fb.isConfigured()) {
    ui.setSaveStatus('לוח המובילים עוד לא מחובר – התוצאה לא נשמרה.');
    return;
  }
  ui.setSaveStatus('שומר תוצאה…');
  try {
    await fb.saveScore({
      nickname,
      score: state.score,
      cardsWon: state.player.won,
      won: state.result === 'win',
    });
    ui.setSaveStatus('✅ התוצאה נשמרה בלוח המובילים');
  } catch (err) {
    console.error(err);
    ui.setSaveStatus('⚠️ לא הצלחנו לשמור את התוצאה (בדוק חיבור לאינטרנט)');
  }
}

async function openLeaderboard() {
  ui.showScreen('leaderboard');
  if (!fb.isConfigured()) {
    ui.renderLeaderboard(null, 'לוח המובילים עוד לא מחובר ל-Firebase.');
    return;
  }
  ui.renderLeaderboard(null);
  try {
    ui.renderLeaderboard(await fb.getTopScores(10));
  } catch (err) {
    console.error(err);
    ui.renderLeaderboard(null, '⚠️ לא הצלחנו לטעון את לוח המובילים');
  }
}

// ----- Event wiring -----
const input = document.getElementById('nickname');
input.value = localStorage.getItem(NICK_KEY) || '';

document.getElementById('start-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const nick = cleanNickname(input.value);
  const error = validateNickname(nick);
  ui.showNicknameError(error);
  if (error) { input.focus(); return; }
  nickname = nick;
  localStorage.setItem(NICK_KEY, nick);
  // Sign in in the background; the game does not wait for it.
  if (fb.isConfigured()) fb.signIn().catch((err) => console.warn('Sign-in failed', err));
  startGame();
});

document.getElementById('play-again').addEventListener('click', startGame);

document.querySelectorAll('[data-goto]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.goto === 'leaderboard') openLeaderboard();
    else ui.showScreen(btn.dataset.goto);
  });
});
