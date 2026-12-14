// Wires the screens, the game loop, input and Firebase together.
import { createGame, step, DT, distanceOf, scoreOf } from './game.js';
import { createRenderer } from './render.js';
import * as ui from './ui.js';
import * as fb from './firebase.js';

const NICK_KEY = 'neon-nickname';
const BEST_KEY = 'neon-best';

const canvas = document.getElementById('game-canvas');
const gameScreen = document.getElementById('screen-game');
const renderer = createRenderer(canvas);

let game = null;
let nickname = '';
let held = false;        // jump button is down
let running = false;     // the cube starts moving on the first press
let paused = false;
let deadAt = 0;          // time of death (ms), 0 while alive
let endShownAt = 0;
let acc = 0;
let lastFrame = 0;
let loopOn = false;
let best = Number(localStorage.getItem(BEST_KEY)) || 0;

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

// ----- Game loop -----
function startGame() {
  game = createGame();
  renderer.reset();
  held = false; running = false; paused = false; deadAt = 0; acc = 0;
  ui.showPause(false);
  ui.showHint(true);
  ui.showScreen('game');
  renderer.resize();
  ui.renderHud(0, 0, best);
  if (!loopOn) { loopOn = true; lastFrame = performance.now(); requestAnimationFrame(frame); }
}

function frame(now) {
  if (ui.currentScreen() !== 'game') { loopOn = false; return; }
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (running && !paused && !deadAt) {
    acc += dt;
    while (acc >= DT) {
      step(game, held);
      acc -= DT;
      if (game.player.dead) { onDeath(now); break; }
    }
  }
  renderer.draw(game, paused ? 0 : dt);
  ui.renderHud(distanceOf(game.player), game.player.coins, Math.max(best, scoreOf(game.player)));
  if (deadAt && now - deadAt > 900) { loopOn = false; endGame(); return; }
  requestAnimationFrame(frame);
}

function onDeath(now) {
  deadAt = now;
  held = false;
  renderer.explode(game);
  navigator.vibrate?.(80);
}

function press() {
  if (ui.currentScreen() !== 'game' || paused || deadAt) return;
  held = true;
  if (!running) { running = true; ui.showHint(false); }
}

function release() { held = false; }

function setPaused(value) {
  if (!game || deadAt || ui.currentScreen() !== 'game') return;
  paused = value;
  held = false;
  ui.showPause(paused);
}

// ----- End of a run -----
async function endGame() {
  const p = game.player;
  const score = scoreOf(p);
  const newBest = score > best;
  if (newBest) { best = score; localStorage.setItem(BEST_KEY, String(best)); }
  ui.renderEnd({ score, distance: distanceOf(p), coins: p.coins, best, newBest });
  ui.showScreen('end');
  endShownAt = performance.now();

  if (!fb.isConfigured()) {
    ui.setSaveStatus('לוח המובילים עוד לא מחובר – התוצאה לא נשמרה.');
    return;
  }
  ui.setSaveStatus('שומר תוצאה…');
  try {
    await fb.saveScore({ nickname, score, distance: distanceOf(p), coins: p.coins });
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

// ----- Input -----
const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  const screen = ui.currentScreen();
  if (JUMP_KEYS.has(e.code)) {
    if (screen === 'game') { e.preventDefault(); if (!e.repeat) press(); }
    else if (screen === 'end' && e.code === 'Space' && !e.repeat && performance.now() - endShownAt > 400) {
      e.preventDefault(); startGame();
    }
  } else if ((e.code === 'Escape' || e.code === 'KeyP') && screen === 'game') {
    setPaused(!paused);
  }
});
addEventListener('keyup', (e) => { if (JUMP_KEYS.has(e.code)) release(); });
addEventListener('blur', release);

gameScreen.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .overlay')) return;
  e.preventDefault();
  press();
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => gameScreen.addEventListener(ev, release));
gameScreen.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('visibilitychange', () => { if (document.hidden && running) setPaused(true); });
addEventListener('resize', () => { if (ui.currentScreen() === 'game') renderer.resize(); });

document.getElementById('pause-btn').addEventListener('click', () => setPaused(true));
document.getElementById('resume-btn').addEventListener('click', () => setPaused(false));
document.getElementById('quit-btn').addEventListener('click', () => { paused = false; ui.showPause(false); ui.showScreen('start'); });

// ----- Screens -----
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
  input.blur();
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
