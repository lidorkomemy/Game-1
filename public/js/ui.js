// DOM screens only: switching screens, HUD text, end screen and leaderboard. No game rules here.
const $ = (id) => document.getElementById(id);

export function showScreen(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  window.scrollTo(0, 0);
}

export function currentScreen() {
  return document.querySelector('.screen.active')?.id.replace('screen-', '');
}

let lastHud = '';
export function renderHud(distance, coins, best) {
  const key = `${distance}|${coins}|${best}`;
  if (key === lastHud) return;   // avoid touching the DOM every frame
  lastHud = key;
  $('hud-distance').textContent = distance;
  $('hud-coins').textContent = coins;
  $('hud-best').textContent = best;
}

export function showHint(show) {
  $('hint').classList.toggle('hide', !show);
}

export function showPause(show) {
  $('pause-overlay').hidden = !show;
}

export function renderEnd({ score, distance, coins, best, newBest }) {
  $('end-score').textContent = score;
  $('end-distance').textContent = distance;
  $('end-coins').textContent = coins;
  $('end-best').textContent = best;
  $('end-new-best').hidden = !newBest;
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
    name.textContent = e.nickname + (e.mine ? ' (את/ה)' : '');   // textContent: no HTML injection
    const d = document.createElement('span');
    d.className = 'lb-date';
    const parts = [];
    if (Number.isInteger(e.distance)) parts.push(`${e.distance} מ׳`, `${e.coins} מטבעות`);
    if (e.date) parts.push(e.date.toLocaleDateString('he-IL'));
    d.textContent = parts.join(' · ');
    name.appendChild(d);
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
