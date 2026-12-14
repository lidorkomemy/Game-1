// Canvas drawing for Neon Run. Reads the game state, never changes it.
import { distanceOf } from './game.js';

const ROWS = 9;          // visible world height in tiles
const MIN_COLS = 15;     // at least this many tiles across in landscape
const MIN_COLS_PORTRAIT = 12;
const PLAYER_COL = 3;    // the cube stays this many tiles from the left edge

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { w: 0, h: 0, tile: 0, groundY: 0, dpr: 1 };
  const trail = [];
  let particles = [];
  let shake = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view.w = w; view.h = h; view.dpr = dpr;
    view.tile = Math.min(h / ROWS, w / (w < h ? MIN_COLS_PORTRAIT : MIN_COLS));
    // Ground two tiles from the bottom of a 9-row band; on tall phones push it lower.
    view.groundY = Math.max(h / 2 + 2.5 * view.tile, Math.min(h * 0.68, h - 2 * view.tile));
  }

  function reset() { trail.length = 0; particles = []; shake = 0; }

  function explode(game) {
    const p = game.player;
    shake = 0.35;
    particles = Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * Math.PI * 2 + Math.random() * 0.3;
      const v = 3 + Math.random() * 7;
      return { x: p.x + 0.5, y: p.y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 };
    });
  }

  function draw(game, dt) {
    const { w, h, tile, groundY } = view;
    const p = game.player;
    const camX = p.x - PLAYER_COL;
    const sx = (x) => (x - camX) * tile;
    const sy = (y) => groundY - y * tile;
    const dist = distanceOf(p);
    const hue = (190 + dist * 0.12) % 360;
    const t = game.time;

    // Screen shake after a crash.
    ctx.save();
    if (shake > 0) {
      const a = tile * 0.25 * (shake / 0.35);
      ctx.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
      shake = Math.max(0, shake - dt);
    }

    // Background: dark gradient whose colour drifts with distance.
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, `hsl(${hue}, 65%, 7%)`);
    bg.addColorStop(1, `hsl(${(hue + 50) % 360}, 70%, 16%)`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Parallax grid (moves slower than the track).
    ctx.strokeStyle = `hsla(${hue}, 100%, 70%, 0.08)`;
    ctx.lineWidth = 1;
    const gs = tile * 2;
    const off = -((camX * tile * 0.35) % gs);
    ctx.beginPath();
    for (let x = off; x < w; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, groundY); }
    for (let y = groundY - gs; y > 0; y -= gs) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();

    // Ground.
    ctx.fillStyle = `hsl(${hue}, 60%, 5%)`;
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.strokeStyle = `hsla(${hue}, 100%, 65%, 0.25)`;
    ctx.beginPath();
    const goff = -((camX * tile) % tile);
    for (let x = goff; x < w; x += tile) { ctx.moveTo(x, groundY); ctx.lineTo(x - tile * 0.6, h); }
    ctx.stroke();
    glowLine(0, groundY, w, groundY, `hsl(${hue}, 100%, 62%)`, 3);

    // Objects.
    const objs = game.world.objs;
    for (const o of objs) {
      const x = sx(o.x);
      if (x > w + tile) break;
      if (x < -tile * 2) continue;
      const y = sy(o.y + 1);
      if (o.t === 'block') drawBlock(x, y, tile, hue);
      else if (o.t === 'spike') drawSpike(x, sy(o.y), tile);
      else if (o.t === 'pad') drawPad(x, sy(o.y), tile, t);
      else if (o.t === 'orb') drawOrb(x + tile / 2, y + tile / 2, tile, t, o.id <= p.lastOrb);
      else if (o.t === 'coin' && !o.taken) drawCoin(x + tile / 2, y + tile / 2, tile, t);
    }

    // Trail and player.
    if (!p.dead) {
      trail.push({ x: p.x, y: p.y });
      if (trail.length > 14) trail.shift();
      trail.forEach((q, i) => {
        const a = (i / trail.length) * 0.35;
        ctx.fillStyle = `rgba(77, 255, 145, ${a})`;
        const s = tile * (0.3 + 0.4 * i / trail.length);
        ctx.fillRect(sx(q.x) + tile / 2 - s / 2, sy(q.y) - tile / 2 - s / 2, s, s);
      });
      drawCube(sx(p.x) + tile / 2, sy(p.y) - tile / 2, tile, p.rot);
    }

    // Explosion particles.
    if (particles.length) {
      for (const q of particles) {
        q.x += q.vx * dt; q.y += q.vy * dt; q.vy -= 20 * dt; q.life -= dt * 1.2;
      }
      particles = particles.filter((q) => q.life > 0);
      for (const q of particles) {
        ctx.fillStyle = `rgba(77, 255, 145, ${q.life})`;
        const s = tile * 0.22;
        ctx.fillRect(sx(q.x) - s / 2, sy(q.y) - s / 2, s, s);
      }
    }
    ctx.restore();
  }

  function glowLine(x1, y1, x2, y2, color, width) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }

  function drawBlock(x, y, s, hue) {
    ctx.fillStyle = `hsla(${hue}, 80%, 20%, 0.9)`;
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = `hsl(${hue}, 100%, 65%)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
    ctx.strokeStyle = `hsla(${hue}, 100%, 75%, 0.35)`;
    ctx.strokeRect(x + s * 0.25, y + s * 0.25, s * 0.5, s * 0.5);
  }

  function drawSpike(x, baseY, s) {
    ctx.save();
    ctx.fillStyle = '#3a0a22';
    ctx.strokeStyle = '#ff3d8b';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ff3d8b';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.08, baseY);
    ctx.lineTo(x + s / 2, baseY - s * 0.9);
    ctx.lineTo(x + s * 0.92, baseY);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawPad(x, baseY, s, t) {
    ctx.save();
    ctx.fillStyle = '#ff4dd2';
    ctx.shadowColor = '#ff4dd2';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.ellipse(x + s / 2, baseY, s * 0.45, s * 0.22, 0, Math.PI, 0);
    ctx.fill();
    // Arrows rising above the pad.
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 77, 210, 0.85)';
    ctx.lineWidth = 3;
    const k = (t * 2) % 1;
    for (let i = 0; i < 2; i++) {
      const y = baseY - s * (0.3 + ((k + i * 0.5) % 1) * 0.6);
      ctx.beginPath();
      ctx.moveTo(x + s * 0.3, y + s * 0.12); ctx.lineTo(x + s / 2, y); ctx.lineTo(x + s * 0.7, y + s * 0.12);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawOrb(cx, cy, s, t, used) {
    const r = s * (0.36 + 0.05 * Math.sin(t * 8));
    ctx.save();
    ctx.globalAlpha = used ? 0.25 : 1;
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#ffe14d';
    ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 225, 77, 0.35)';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawCoin(cx, cy, s, t) {
    const r = s * 0.28;
    const sxScale = Math.abs(Math.cos(t * 4 + cx * 0.01)) * 0.8 + 0.2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sxScale, 1);
    ctx.fillStyle = '#ffc93c';
    ctx.shadowColor = '#ffc93c';
    ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b8860b';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawCube(cx, cy, s, rot) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.shadowColor = '#4dff91';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#0f3d24';
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = '#4dff91';
    ctx.lineWidth = 3;
    ctx.strokeRect(-s / 2 + 1.5, -s / 2 + 1.5, s - 3, s - 3);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#4dff91';
    ctx.fillRect(-s * 0.18, -s * 0.18, s * 0.36, s * 0.36);
    ctx.restore();
  }

  resize();
  return { resize, reset, explode, draw, view };
}
