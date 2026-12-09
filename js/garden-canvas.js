/* =====================================================================
   garden-canvas.js · El jardín de tulipanes del nuevo año (Acto 6).
   Una pradera en acuarela donde ya se mecen tres tulipanes. Cada toque
   hace brotar en tiempo real un tulipán único (tallo curvo, hojas que se
   despliegan, capullo que se abre) acompañado de una nota armónica.
   Exporta el pintor del tulipán para que la postal dibuje los mismos.
   ===================================================================== */

import {
  TAU, clamp, lerp, easeOutCubic, easeOutBack, easeInOutSine, ticker, fitCanvas, getDpr, motion,
  mulberry32, makeCanvas, makeNoise1D, viewport,
} from './utils.js';
import { wash, paintHill, paintCloud, grainOver } from './watercolor.js';

export const TULIP_COLORS = {
  rosa: { name: 'rosa', base: '#F2A7B5', deep: '#DB8499', light: '#FBD6DE', edge: '#BF6A82' },
  mantequilla: { name: 'mantequilla', base: '#F7E09B', deep: '#EBC56C', light: '#FCF1C8', edge: '#C99E43' },
  coral: { name: 'coral suave', base: '#F6AF98', deep: '#E78C74', light: '#FCD6C9', edge: '#C9725E' },
  crema: { name: 'crema', base: '#FBF0DF', deep: '#EED7BA', light: '#FFFDF7', edge: '#C9AE8C' },
  durazno: { name: 'durazno', base: '#F9CBB8', deep: '#EEA88F', light: '#FDE6DC', edge: '#CF8C72' },
};
const COLOR_KEYS = Object.keys(TULIP_COLORS);

export const GROUND_TOP = 0.56;   // dónde empieza la pradera (fracción del alto)
const GROUND_BOTTOM = 0.965;
const GROW_SECONDS = 2.6;
const MAX_TULIPS = 42;

export function tulipScale(y) {
  return lerp(0.55, 1.12, clamp((y - GROUND_TOP) / (GROUND_BOTTOM - GROUND_TOP)));
}

export function makeTulip({ x, y, color, seed, born = 0, grown = false }) {
  const rng = mulberry32(seed);
  return {
    x, y, color, seed, born,
    grown,
    height: lerp(0.5, 0.74, rng()),
    bend: lerp(-0.28, 0.28, rng()),
    head: lerp(0.88, 1.12, rng()),
    open: lerp(0.45, 1, rng()),
    leafSide: rng() < 0.5 ? -1 : 1,
    leaves: rng() < 0.7 ? 2 : 1,
    leafLen: lerp(0.48, 0.62, rng()),
    phase: rng() * TAU,
    freq: lerp(0.55, 0.85, rng()),
  };
}

/* ── El tulipán pintado ──────────────────────────────────────────── */
function petal(ctx, cx, by, w, h, top, bottom, edge, alpha, R) {
  const g = ctx.createLinearGradient(0, by - h, 0, by);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx, by);
  ctx.bezierCurveTo(cx - w * 0.64, by - h * 0.06, cx - w * 0.62, by - h * 0.8, cx - w * 0.12, by - h * 0.98);
  ctx.quadraticCurveTo(cx, by - h * 1.05, cx + w * 0.12, by - h * 0.98);
  ctx.bezierCurveTo(cx + w * 0.62, by - h * 0.8, cx + w * 0.64, by - h * 0.06, cx, by);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.5;
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(0.6, R * 0.045);
  ctx.stroke();
  ctx.globalAlpha = alpha * 0.4;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(0.6, R * 0.05);
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.2, by - h * 0.18);
  ctx.quadraticCurveTo(cx - w * 0.32, by - h * 0.55, cx - w * 0.12, by - h * 0.82);
  ctx.stroke();
}

function drawHeadShape(ctx, R, open, c) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  petal(ctx, 0, R * 0.08, R * 0.95, R * 1.28, c.base, c.deep, c.edge, 0.96, R);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.1 + 0.34 * open));
    ctx.translate(side * R * 0.16, 0);
    petal(ctx, 0, R * 0.12, R * 0.8, R * 1.2, c.light, c.base, c.edge, 0.96, R);
    ctx.restore();
  }
  petal(ctx, 0, R * 0.2, R * 0.64, R * (1.02 - open * 0.08), c.light, c.base, c.edge, 0.92, R);
  ctx.globalAlpha = 1;
}

function headSprite(t, R, open, colors) {
  const dpr = getDpr();
  const key = `${R.toFixed(1)}:${open.toFixed(2)}:${dpr}`;
  if (t._sprite && t._spriteKey === key) return t._sprite;
  const w = R * 2.7;
  const h = R * 1.9;
  const c = makeCanvas(w * dpr, h * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.translate(w / 2, R * 1.55);
  drawHeadShape(g, R, open, colors);
  t._sprite = c;
  t._spriteKey = key;
  t._sw = w;
  t._sh = h;
  t._ax = w / 2;
  t._ay = R * 1.55;
  return c;
}

function drawLeaf(ctx, side, len, sway) {
  const tipX = side * len * 0.42 + sway * len * 0.12;
  const tipY = -len * 0.92;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(side * len * 0.48, -len * 0.3, tipX, tipY);
  ctx.quadraticCurveTo(side * len * 0.02, -len * 0.5, 0, 0);
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = '#9BB89E';
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#7C9C80';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#B9D1B5';
  ctx.beginPath();
  ctx.moveTo(side * len * 0.04, -len * 0.06);
  ctx.quadraticCurveTo(side * len * 0.34, -len * 0.32, tipX * 0.86, tipY * 0.86);
  ctx.quadraticCurveTo(side * len * 0.12, -len * 0.42, side * len * 0.04, -len * 0.06);
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#7C9C80';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(side * len * 0.24, -len * 0.42, tipX * 0.95, tipY * 0.95);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/**
 * Dibuja un tulipán con su base en (baseX, baseY).
 * unit: píxeles de referencia (≈ 44% del alto de la escena).
 * growth: 0 → semilla, 1 → flor abierta. sway: balanceo (-1..1).
 */
export function drawTulip(ctx, t, { baseX, baseY, unit, growth = 1, sway = 0, useCache = true }) {
  const s = tulipScale(t.y);
  const colors = TULIP_COLORS[t.color] || TULIP_COLORS.rosa;
  const stemG = easeOutCubic(clamp(growth / 0.55));
  const leafG = clamp((growth - 0.14) / 0.5);
  const budG = clamp((growth - 0.38) / 0.36);
  const openG = easeInOutSine(clamp((growth - 0.66) / 0.34)) * t.open;
  const L = t.height * unit * s * stemG;
  if (L < 0.5) return;

  const tipX = L * t.bend * 0.3 + sway * L * 0.17;
  const tipY = -L;
  const c2x = tipX * 0.5 + t.bend * L * 0.12;
  const c2y = -L * 0.72;

  ctx.save();
  ctx.translate(baseX, baseY);

  if (leafG > 0) {
    const len = t.leafLen * t.height * unit * s * easeOutBack(leafG, 1.2);
    drawLeaf(ctx, t.leafSide, len, sway * 0.5);
    if (t.leaves > 1) drawLeaf(ctx, -t.leafSide, len * 0.78, sway * 0.4);
  }

  ctx.lineCap = 'round';
  const sw = Math.max(1.3, unit * 0.017 * s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(0, -L * 0.36, c2x, c2y, tipX, tipY);
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = '#6F8F73';
  ctx.lineWidth = sw + 1.2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#8FAF91';
  ctx.lineWidth = sw;
  ctx.stroke();

  if (budG > 0) {
    const ang = Math.atan2(tipX - c2x, -(tipY - c2y));
    const R = unit * 0.165 * s * t.head * easeOutBack(budG, 1.5);
    if (R > 0.4) {
      if (useCache && growth >= 1) {
        const sprite = headSprite(t, R, openG, colors);
        ctx.save();
        ctx.translate(tipX, tipY);
        ctx.rotate(ang);
        ctx.drawImage(sprite, -t._ax, -t._ay, t._sw, t._sh);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(tipX, tipY);
        ctx.rotate(ang);
        drawHeadShape(ctx, R, openG, colors);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

/* ── La pradera (fondo pintado una vez por tamaño) ───────────────── */
export function paintMeadow(w, h, { dpr = 1, seed = 21, sky = true } = {}) {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const rng = mulberry32(seed);
  if (sky) {
    const g = ctx.createLinearGradient(0, 0, 0, h * GROUND_TOP);
    g.addColorStop(0, '#FFFDF9');
    g.addColorStop(0.45, '#EEF5F8');
    g.addColorStop(0.85, '#FCEDE2');
    g.addColorStop(1, '#FBE6D6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    wash(ctx, { x: w * 0.82, y: h * 0.17, r: Math.min(w, h) * 0.075, color: '#F7E09B', alpha: 0.85, layers: 7, seed: 4, irregularity: 0.06, edge: 0.4, edgeColor: '#F2C07E' });
    wash(ctx, { x: w * 0.82, y: h * 0.17, r: Math.min(w, h) * 0.2, color: '#FBE3C4', alpha: 0.35, layers: 6, seed: 6, irregularity: 0.1, edge: 0.05 });
    for (let i = 0; i < 4; i++) {
      wash(ctx, { x: rng() * w, y: h * (0.08 + rng() * 0.3), r: w * (0.1 + rng() * 0.12), color: i % 2 ? '#BDDDF2' : '#F9CBB8', alpha: 0.14, layers: 5, seed: seed + i, squash: 0.5, edge: 0.2 });
    }
  }
  const far = paintHill(w, h * 0.3, { seed: seed + 1, color: '#D3DFD2', deep: '#BDCDBE', top: 0.32, amp: 0.22, freq: 1.4, dpr: 1 });
  ctx.drawImage(far.canvas, 0, h * (GROUND_TOP - 0.17), w, h * 0.3);
  const mid = paintHill(w, h * 0.3, { seed: seed + 2, color: '#C2D6BE', deep: '#A7C1A4', top: 0.3, amp: 0.16, freq: 1.9, dpr: 1, flowers: 14 });
  ctx.drawImage(mid.canvas, 0, h * (GROUND_TOP - 0.1), w, h * 0.3);
  // pradera
  const mg = ctx.createLinearGradient(0, h * GROUND_TOP, 0, h);
  mg.addColorStop(0, '#C6DBBF');
  mg.addColorStop(0.5, '#B2CCAB');
  mg.addColorStop(1, '#A1BF9C');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * GROUND_TOP + Math.sin((x / w) * TAU * 0.8 + 1) * h * 0.012);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 9; i++) {
    wash(ctx, { x: rng() * w, y: h * (GROUND_TOP + 0.06 + rng() * 0.38), r: w * (0.08 + rng() * 0.14), color: rng() < 0.5 ? '#D3E4CC' : '#93B48F', alpha: 0.24, layers: 5, seed: seed * 3 + i, squash: 0.45, edge: 0.25, granulation: 0.3 });
  }
  // briznas de hierba
  ctx.lineCap = 'round';
  const blades = Math.round(w * 0.7);
  for (let i = 0; i < blades; i++) {
    const x = rng() * w;
    const y = h * (GROUND_TOP + 0.02 + rng() * (1 - GROUND_TOP));
    const depth = (y / h - GROUND_TOP) / (1 - GROUND_TOP);
    const len = lerp(2, 9, depth) * (0.6 + rng() * 0.8);
    ctx.strokeStyle = rng() < 0.6 ? 'rgba(111, 143, 115, .45)' : 'rgba(155, 184, 158, .6)';
    ctx.lineWidth = lerp(0.5, 1.1, depth);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rng() - 0.5) * 3, y - len * 0.6, x + (rng() - 0.5) * 5, y - len);
    ctx.stroke();
  }
  // florecitas
  for (let i = 0; i < Math.round(w * 0.12); i++) {
    const x = rng() * w;
    const y = h * (GROUND_TOP + 0.03 + rng() * (1 - GROUND_TOP - 0.05));
    const r = lerp(0.8, 2.2, (y / h - GROUND_TOP) / (1 - GROUND_TOP));
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = ['#FFFDF9', '#FFFDF9', '#F7E09B', '#F2A7B5', '#DCD3EC'][Math.floor(rng() * 5)];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  grainOver(ctx, 0, 0, w, h, { alpha: 0.7 });
  return c;
}

/* ── El jardín interactivo ───────────────────────────────────────── */
export function initGarden({ canvas, countEl, audio, fx, announce }) {
  if (!canvas || !canvas.getContext) return null;
  const gust = makeNoise1D(77);
  let ctx;
  let dpr = getDpr();
  let W = 0;
  let H = 0;
  let unit = 1;
  let meadow = null;
  let clouds = [];
  let visible = false;
  let paused = false;
  let firstView = true;
  let time = 0;
  let planted = 0;
  const pending = new Set();
  const rng = mulberry32(2026);

  const tulips = [
    makeTulip({ x: 0.3, y: 0.68, color: 'rosa', seed: 101, grown: true }),
    makeTulip({ x: 0.52, y: 0.8, color: 'mantequilla', seed: 202, grown: true }),
    makeTulip({ x: 0.71, y: 0.7, color: 'coral', seed: 303, grown: true }),
  ];

  const butterfly = { phase: 0 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    dpr = getDpr();
    ({ ctx } = fitCanvas(canvas, W, H, dpr));
    unit = H * 0.44;
    meadow = paintMeadow(W, H, { dpr: Math.min(dpr, 1.5), seed: 21 });
    clouds = [0, 1].map((i) => {
      const cw = W * (0.2 + i * 0.06);
      return { w: cw, h: cw * 0.42, x: W * (0.12 + i * 0.4), y: H * (0.1 + i * 0.12), speed: 5 + i * 3, sprite: paintCloud(cw, cw * 0.42, { seed: 50 + i, dpr: Math.min(dpr, 1.5) }) };
    });
    tulips.forEach((t) => { t._sprite = null; });
    if (motion.reduced || !visible) draw(time, 0);
  }

  function growthOf(t) {
    if (t.grown) return 1;
    const g = (time - t.born) / GROW_SECONDS;
    if (g >= 1) {
      t.grown = true;
      return 1;
    }
    return clamp(g);
  }

  function draw(t, dt) {
    if (!ctx || !meadow) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(meadow, 0, 0, W, H);

    for (const c of clouds) {
      if (dt) c.x += c.speed * dt;
      if (c.x > W + 10) c.x = -c.w;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(c.sprite, c.x, c.y, c.w, c.h);
    }
    ctx.globalAlpha = 1;

    drawButterfly(t);

    const breeze = motion.reduced ? 0 : 0.5 + 0.5 * gust(t * 0.12);
    for (const tl of tulips) {
      const sway = motion.reduced
        ? 0
        : Math.sin(t * tl.freq * 1.6 + tl.phase + tl.x * 2.2) * (0.22 + breeze * 0.3) + gust(t * 0.35 + tl.x * 3) * 0.18;
      drawTulip(ctx, tl, { baseX: tl.x * W, baseY: tl.y * H, unit, growth: growthOf(tl), sway });
    }
  }

  function drawButterfly(t) {
    if (motion.reduced) return;
    const bx = W * (0.5 + 0.34 * Math.sin(t * 0.21)) ;
    const by = H * (0.36 + 0.1 * Math.sin(t * 0.37 + 1));
    const flap = Math.abs(Math.sin(t * 9));
    const s = Math.max(5, W * 0.014);
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.sin(t * 0.6) * 0.3);
    ctx.globalAlpha = 0.9;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * (0.25 + flap * 0.75), 1);
      ctx.fillStyle = '#BDDDF2';
      ctx.beginPath();
      ctx.ellipse(s * 0.75, -s * 0.35, s * 0.8, s * 0.6, -0.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#F9CBB8';
      ctx.beginPath();
      ctx.ellipse(s * 0.55, s * 0.4, s * 0.5, s * 0.38, 0.5, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = '#736055';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.6);
    ctx.lineTo(0, s * 0.6);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function frame(dt) {
    time += dt;
    if (!visible || paused) return;
    draw(time, dt);
  }

  function updateCount() {
    if (!countEl) return;
    const n = tulips.length;
    countEl.textContent = n >= MAX_TULIPS
      ? 'Tu jardín ya está lleno de flores 🌷'
      : `${n} tulipanes en tu jardín`;
  }

  function plant(nx, ny, clientX, clientY) {
    if (tulips.length >= MAX_TULIPS) {
      updateCount();
      if (fx && clientX != null) fx.burst('plant', clientX, clientY);
      return;
    }
    const x = clamp(nx, 0.05, 0.95);
    const y = clamp(Math.max(ny, GROUND_TOP + 0.05), GROUND_TOP + 0.05, GROUND_BOTTOM);
    const last = tulips[tulips.length - 1];
    let color = COLOR_KEYS[Math.floor(rng() * COLOR_KEYS.length)];
    if (last && color === last.color) color = COLOR_KEYS[(COLOR_KEYS.indexOf(color) + 1) % COLOR_KEYS.length];
    const t = makeTulip({ x, y, color, seed: (Date.now() ^ (planted * 7919)) >>> 0, born: time, grown: motion.reduced });
    tulips.push(t);
    tulips.sort((a, b) => a.y - b.y);
    planted++;
    const pan = x * 2 - 1;
    if (audio) {
      audio.cue('plant', { pan });
      const id = setTimeout(() => { pending.delete(id); audio.cue('bloom', { pan }); }, GROW_SECONDS * 720);
      pending.add(id);
    }
    if (fx && clientX != null) fx.burst('plant', clientX, clientY);
    updateCount();
    if (announce) announce(`Brotó un tulipán ${TULIP_COLORS[color].name}. Ya hay ${tulips.length} en tu jardín.`);
    if (motion.reduced) draw(time, 0);
  }

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    plant((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height, e.clientX, e.clientY);
  });

  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const nx = 0.1 + rng() * 0.8;
    const ny = GROUND_TOP + 0.08 + rng() * 0.32;
    plant(nx, ny, rect.left + nx * rect.width, rect.top + ny * rect.height);
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        visible = entry.isIntersecting;
        if (visible && firstView) {
          firstView = false;
          if (!motion.reduced) {
            // los tres primeros brotan con calma al llegar
            tulips.forEach((t, i) => { t.grown = false; t.born = time + 0.15 + i * 0.45; });
          }
        }
        if (visible && motion.reduced) draw(time, 0);
      });
    }, { rootMargin: '80px 0px' }).observe(canvas);
  } else {
    visible = true;
  }

  resize();
  updateCount();
  viewport.onResize(resize);
  if ('ResizeObserver' in window) {
    let last = 0;
    new ResizeObserver(() => {
      const w = canvas.getBoundingClientRect().width;
      if (Math.abs(w - last) > 1) { last = w; resize(); }
    }).observe(canvas);
  }
  if (!motion.reduced) ticker.add(frame);

  return {
    getTulips: () => tulips.map((t) => ({ ...t, _sprite: null })),
    plantRandom() {
      const rect = canvas.getBoundingClientRect();
      const nx = 0.1 + rng() * 0.8;
      const ny = GROUND_TOP + 0.08 + rng() * 0.32;
      plant(nx, ny, rect.left + nx * rect.width, rect.top + ny * rect.height);
    },
    pause(v) { paused = Boolean(v); },
    get count() { return tulips.length; },
  };
}
