// Canvas drawing for Neon Run. Reads the game state, never changes it.
//
// Performance: glow (shadowBlur) is very slow on phones, so every glowing shape is drawn
// ONCE into a small offscreen "sprite" canvas when the screen size changes, and each frame
// only copies those sprites with drawImage. No shadowBlur is used inside the frame loop.
import { distanceOf } from './game.js';

const ROWS = 9;          // visible world height in tiles
const MIN_COLS = 15;     // at least this many tiles across in landscape
const MIN_COLS_PORTRAIT = 12;
const PLAYER_COL = 3;    // the cube stays this many tiles from the left edge
const PAD = 0.5;         // sprite margin around a tile (room for the glow), in tiles

const isTouch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const view = { w: 0, h: 0, tile: 0, groundY: 0, dpr: 1 };
  const trail = [];
  let particles = [];
  let shake = 0;
  let sprites = null;
  let bgCache = { hue: -1, grad: null };
  let lowQuality = false;          // set when the device can't keep up
  const frameTimes = [];

  function resize() {
    // Fewer pixels = faster. Phones get at most 1.5× (or 1× if they are struggling).
    const maxDpr = lowQuality ? 1 : isTouch ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view.w = w; view.h = h; view.dpr = dpr;
    view.tile = Math.min(h / ROWS, w / (w < h ? MIN_COLS_PORTRAIT : MIN_COLS));
    // Ground two tiles from the bottom of a 9-row band; on tall phones push it lower.
    view.groundY = Math.max(h / 2 + 2.5 * view.tile, Math.min(h * 0.68, h - 2 * view.tile));
    sprites = buildSprites(view.tile, dpr);
    bgCache.hue = -1;
  }

  function reset() { trail.length = 0; particles = []; shake = 0; }

  function explode(game) {
    const p = game.player;
    shake = 0.35;
    particles = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2 + Math.random() * 0.3;
      const v = 3 + Math.random() * 7;
      return { x: p.x + 0.5, y: p.y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 };
    });
  }

  /** Watches real frame times; if the phone is too slow, drop to 1× resolution once. */
  function watchSpeed(dt) {
    if (lowQuality || dt <= 0) return;
    frameTimes.push(dt);
    if (frameTimes.length < 90) return;
    const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
    frameTimes.length = 0;
    if (avg > 1 / 45 && view.dpr > 1) { lowQuality = true; resize(); }
  }

  function draw(game, dt) {
    watchSpeed(dt);
    const { w, h, tile, groundY } = view;
    const p = game.player;
    const camX = p.x - PLAYER_COL;
    const sx = (x) => (x - camX) * tile;
    const sy = (y) => groundY - y * tile;
    const dist = distanceOf(p);
    const hue = Math.round((190 + dist * 0.12) % 360);
    const t = game.time;

    ctx.save();
    if (shake > 0) {
      const a = tile * 0.25 * (shake / 0.35);
      ctx.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
      shake = Math.max(0, shake - dt);
    }

    // Background gradient, rebuilt only when the hue changes by a whole degree.
    if (bgCache.hue !== hue) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `hsl(${hue}, 65%, 7%)`);
      g.addColorStop(1, `hsl(${(hue + 50) % 360}, 70%, 16%)`);
      bgCache = { hue, grad: g };
    }
    ctx.fillStyle = bgCache.grad;
    ctx.fillRect(-tile, -tile, w + 2 * tile, h + 2 * tile);

    // Parallax grid (moves slower than the track).
    ctx.strokeStyle = `hsla(${hue}, 100%, 70%, 0.08)`;
    ctx.lineWidth = 1;
    const gs = tile * 2;
    const off = -((camX * tile * 0.35) % gs);
    ctx.beginPath();
    for (let x = off; x < w; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, groundY); }
    for (let y = groundY - gs; y > 0; y -= gs) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();

    // Ground with a cheap glow: a wide faint line under a thin bright one.
    ctx.fillStyle = `hsl(${hue}, 60%, 5%)`;
    ctx.fillRect(-tile, groundY, w + 2 * tile, h - groundY + tile);
    ctx.strokeStyle = `hsla(${hue}, 100%, 65%, 0.25)`;
    ctx.beginPath();
    const goff = -((camX * tile) % tile);
    for (let x = goff; x < w + tile; x += tile) { ctx.moveTo(x, groundY); ctx.lineTo(x - tile * 0.6, h); }
    ctx.stroke();
    ctx.strokeStyle = `hsla(${hue}, 100%, 62%, 0.25)`;
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, groundY); ctx.lineTo(w, groundY); ctx.stroke();
    ctx.strokeStyle = `hsl(${hue}, 100%, 62%)`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, groundY); ctx.lineTo(w, groundY); ctx.stroke();

    // Objects.
    const objs = game.world.objs;
    const blockFill = `hsla(${hue}, 80%, 20%, 0.9)`;
    const blockLine = `hsl(${hue}, 100%, 65%)`;
    const blockInner = `hsla(${hue}, 100%, 75%, 0.35)`;
    for (const o of objs) {
      const x = sx(o.x);
      if (x > w + tile) break;
      if (x < -tile * 2) continue;
      const y = sy(o.y + 1);
      if (o.t === 'block') drawBlock(x, y, tile, blockFill, blockLine, blockInner);
      else if (o.t === 'spike') blit(sprites.spike, x, y);
      else if (o.t === 'pad') drawPad(x, sy(o.y), tile, t);
      else if (o.t === 'orb') drawOrb(x + tile / 2, y + tile / 2, tile, t, o.id <= p.lastOrb);
      else if (o.t === 'coin' && !o.taken) drawCoin(x + tile / 2, y + tile / 2, tile, t);
    }

    // Trail and player.
    if (!p.dead) {
      trail.push({ x: p.x, y: p.y });
      if (trail.length > 12) trail.shift();
      ctx.fillStyle = 'rgb(77, 255, 145)';
      for (let i = 0; i < trail.length; i++) {
        const q = trail[i];
        ctx.globalAlpha = (i / trail.length) * 0.35;
        const s = tile * (0.3 + 0.4 * i / trail.length);
        ctx.fillRect(sx(q.x) + tile / 2 - s / 2, sy(q.y) - tile / 2 - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      const cx = sx(p.x) + tile / 2, cy = sy(p.y) - tile / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p.rot);
      blit(sprites.cube, -tile / 2, -tile / 2);
      ctx.restore();
    }

    // Explosion particles.
    if (particles.length) {
      for (const q of particles) {
        q.x += q.vx * dt; q.y += q.vy * dt; q.vy -= 20 * dt; q.life -= dt * 1.2;
      }
      particles = particles.filter((q) => q.life > 0);
      ctx.fillStyle = 'rgb(77, 255, 145)';
      const s = tile * 0.22;
      for (const q of particles) {
        ctx.globalAlpha = q.life;
        ctx.fillRect(sx(q.x) - s / 2, sy(q.y) - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /** Draws a sprite whose tile-sized content starts at (x, y). */
  function blit(sprite, x, y, scaleX = 1, scaleY = 1) {
    const m = PAD * view.tile;
    const size = view.tile + 2 * m;
    if (scaleX === 1 && scaleY === 1) {
      ctx.drawImage(sprite, x - m, y - m, size, size);
    } else {
      const cx = x + view.tile / 2, cy = y + view.tile / 2;
      ctx.drawImage(sprite, cx - (size / 2) * scaleX, cy - (size / 2) * scaleY, size * scaleX, size * scaleY);
    }
  }

  function drawBlock(x, y, s, fill, line, inner) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
    ctx.strokeStyle = inner;
    ctx.strokeRect(x + s * 0.25, y + s * 0.25, s * 0.5, s * 0.5);
  }

  function drawPad(x, baseY, s, t) {
    blit(sprites.pad, x, baseY - s);
    // Arrows rising above the pad (plain strokes, no glow).
    ctx.strokeStyle = 'rgba(255, 77, 210, 0.85)';
    ctx.lineWidth = 3;
    const k = (t * 2) % 1;
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const y = baseY - s * (0.3 + ((k + i * 0.5) % 1) * 0.6);
      ctx.moveTo(x + s * 0.3, y + s * 0.12); ctx.lineTo(x + s / 2, y); ctx.lineTo(x + s * 0.7, y + s * 0.12);
    }
    ctx.stroke();
  }

  function drawOrb(cx, cy, s, t, used) {
    const scale = 1 + 0.14 * Math.sin(t * 8);
    if (used) ctx.globalAlpha = 0.25;
    blit(sprites.orb, cx - s / 2, cy - s / 2, scale, scale);
    ctx.globalAlpha = 1;
  }

  function drawCoin(cx, cy, s, t) {
    const spin = Math.abs(Math.cos(t * 4 + cx * 0.01)) * 0.8 + 0.2;
    blit(sprites.coin, cx - s / 2, cy - s / 2, spin, 1);
  }

  resize();
  return { resize, reset, explode, draw, view };
}

// ----- Sprites: drawn once per screen size, with the glow baked in -----

function makeSprite(tile, dpr, paint) {
  const c = document.createElement('canvas');
  const px = Math.ceil((tile * (1 + 2 * PAD)) * dpr);
  c.width = c.height = px;
  const g = c.getContext('2d');
  g.scale(px / (1 + 2 * PAD), px / (1 + 2 * PAD));  // 1 unit = 1 tile
  g.translate(PAD, PAD);                            // (0,0)-(1,1) is the tile itself
  paint(g);
  return c;
}

function buildSprites(tile, dpr) {
  const lw = (px) => px / tile;  // line width in tile units for a given screen-pixel width
  return {
    spike: makeSprite(tile, dpr, (g) => {
      g.fillStyle = '#3a0a22';
      g.strokeStyle = '#ff3d8b';
      g.lineWidth = lw(2);
      g.shadowColor = '#ff3d8b';
      g.shadowBlur = 10 * dpr;
      g.beginPath();
      g.moveTo(0.08, 1); g.lineTo(0.5, 0.1); g.lineTo(0.92, 1); g.closePath();
      g.fill(); g.stroke();
    }),
    pad: makeSprite(tile, dpr, (g) => {
      g.fillStyle = '#ff4dd2';
      g.shadowColor = '#ff4dd2';
      g.shadowBlur = 14 * dpr;
      g.beginPath();
      g.ellipse(0.5, 1, 0.45, 0.22, 0, Math.PI, 0);
      g.fill();
    }),
    orb: makeSprite(tile, dpr, (g) => {
      g.strokeStyle = '#ffe14d';
      g.lineWidth = lw(3);
      g.shadowColor = '#ffe14d';
      g.shadowBlur = 16 * dpr;
      g.beginPath(); g.arc(0.5, 0.5, 0.36, 0, Math.PI * 2); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255, 225, 77, 0.35)';
      g.beginPath(); g.arc(0.5, 0.5, 0.2, 0, Math.PI * 2); g.fill();
    }),
    coin: makeSprite(tile, dpr, (g) => {
      g.fillStyle = '#ffc93c';
      g.shadowColor = '#ffc93c';
      g.shadowBlur = 10 * dpr;
      g.beginPath(); g.arc(0.5, 0.5, 0.28, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = '#b8860b';
      g.beginPath(); g.arc(0.5, 0.5, 0.14, 0, Math.PI * 2); g.fill();
    }),
    cube: makeSprite(tile, dpr, (g) => {
      g.shadowColor = '#4dff91';
      g.shadowBlur = 18 * dpr;
      g.fillStyle = '#0f3d24';
      g.fillRect(0, 0, 1, 1);
      g.strokeStyle = '#4dff91';
      g.lineWidth = lw(3);
      g.strokeRect(lw(1.5), lw(1.5), 1 - lw(3), 1 - lw(3));
      g.shadowBlur = 0;
      g.fillStyle = '#4dff91';
      g.fillRect(0.32, 0.32, 0.36, 0.36);
    }),
  };
}
