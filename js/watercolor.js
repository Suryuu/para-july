/* =====================================================================
   watercolor.js · Pinceles de acuarela sobre papel de algodón.
   Lavados con borde de pigmento, nubes, colinas, granulado y sprites.
   Compartido por el amanecer, el jardín, los destellos y la postal.
   ===================================================================== */

import { TAU, clamp, lerp, mulberry32, makeNoise2D, makeCanvas, rgba, mixHex } from './utils.js';

/* ── Papel: grano + fibras con luz rasante (mosaico sin costuras) ─── */
const tileCache = new Map();

export function paperTile(size = 256, seed = 7) {
  const key = `${size}:${seed}`;
  if (tileCache.has(key)) return tileCache.get(key);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const n1 = makeNoise2D(seed, 8);
  const n2 = makeNoise2D(seed + 1, 32);
  const n3 = makeNoise2D(seed + 2, 64);
  const rng = mulberry32(seed + 9);
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      H[y * size + x] = n1(u * 8, v * 8) * 0.45 + n2(u * 32, v * 32) * 0.35 + n3(u * 64, v * 64) * 0.2;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const hx = H[y * size + ((x + 1) % size)] - H[y * size + ((x - 1 + size) % size)];
      const hy = H[((y + 1) % size) * size + x] - H[((y - 1 + size) % size) * size + x];
      const shade = (hx + hy) * 5.5; // luz desde arriba a la izquierda
      const grain = rng() - 0.5;
      const a = clamp(0.025 + shade * 0.045 + grain * 0.05 + (H[i] - 0.5) * 0.03, 0, 0.11);
      d[i * 4] = 98;
      d[i * 4 + 1] = 77;
      d[i * 4 + 2] = 60;
      d[i * 4 + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  // fibras de algodón
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 6 + rng() * 18;
    const ang = rng() * TAU;
    ctx.strokeStyle = rng() < 0.5 ? 'rgba(120, 96, 74, .07)' : 'rgba(255, 255, 255, .22)';
    ctx.lineWidth = 0.5 + rng() * 0.5;
    for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.quadraticCurveTo(
        x + ox + Math.cos(ang + 0.6) * len * 0.5, y + oy + Math.sin(ang + 0.6) * len * 0.5,
        x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len,
      );
      ctx.stroke();
    }
  }
  tileCache.set(key, c);
  return c;
}

/** Cubre un rectángulo con la textura del papel. */
export function grainOver(ctx, x, y, w, h, { alpha = 1, seed = 7, size = 256 } = {}) {
  const pattern = ctx.createPattern(paperTile(size, seed), 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/* ── Contornos orgánicos ─────────────────────────────────────────── */
function blobPoints({ x, y, r, rng, irregularity = 0.2, squash = 1, points = 44, wobble }) {
  const waves = wobble || Array.from({ length: 5 }, () => ({ f: 1 + Math.floor(rng() * 5), p: rng() * TAU, a: 0.4 + rng() * 0.6 }));
  const pts = [];
  for (let i = 0; i < points; i++) {
    const ang = (i / points) * TAU;
    let s = 0;
    for (const w of waves) s += Math.sin(ang * w.f + w.p) * w.a;
    const rr = r * (1 + (irregularity * s) / 2.6) * (0.97 + rng() * 0.06);
    pts.push([x + Math.cos(ang) * rr, y + Math.sin(ang) * rr * squash]);
  }
  return { pts, waves };
}

/** Traza una curva cerrada y suave que pasa entre los puntos (curvas cuadráticas por puntos medios). */
export function smoothClosedPath(ctx, pts) {
  const n = pts.length;
  ctx.beginPath();
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[n - 1], pts[0]);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.closePath();
}

/**
 * Lavado de acuarela: capas translúcidas irregulares + borde de pigmento más oscuro
 * + granulado. Es el gesto base de toda la ilustración.
 */
export function wash(ctx, {
  x, y, r, color, alpha = 0.5, layers = 9, seed = 1, irregularity = 0.22, squash = 1,
  edge = 0.38, granulation = 0.25, edgeColor,
}) {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.fillStyle = color;
  let outer = null;
  for (let l = 0; l < layers; l++) {
    const k = l / Math.max(1, layers - 1);
    const shrink = lerp(1, 0.68, k * (0.7 + rng() * 0.3));
    const { pts } = blobPoints({ x: x + (rng() - 0.5) * r * 0.08, y: y + (rng() - 0.5) * r * 0.08, r: r * shrink, rng, irregularity, squash });
    if (!outer) outer = pts;
    ctx.globalAlpha = (alpha / layers) * 1.7;
    smoothClosedPath(ctx, pts);
    ctx.fill();
  }
  if (edge > 0 && outer) {
    ctx.globalAlpha = alpha * edge;
    ctx.strokeStyle = edgeColor || color;
    ctx.lineWidth = Math.max(0.8, r * 0.018);
    ctx.lineJoin = 'round';
    smoothClosedPath(ctx, outer);
    ctx.stroke();
    ctx.globalAlpha = alpha * edge * 0.45;
    ctx.lineWidth = Math.max(1.4, r * 0.05);
    ctx.stroke();
  }
  if (granulation > 0) {
    const count = Math.round(r * r * 0.004 * granulation) + 6;
    ctx.fillStyle = edgeColor || color;
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU;
      const d = Math.sqrt(rng()) * r * 0.9;
      ctx.globalAlpha = alpha * (0.15 + rng() * 0.3);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * squash, 0.4 + rng() * 1.1, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ── Nube de acuarela (sprite) ───────────────────────────────────── */
export function paintCloud(w, h, { seed = 1, body = '#FFFDF9', shade = '#D9D0EA', light = '#FFFFFF', dpr = 1, alpha = 0.95 } = {}) {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const rng = mulberry32(seed);
  const puffs = [];
  const base = h * 0.7;
  const count = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const r = h * lerp(0.2, 0.36, Math.sin(t * Math.PI)) * (0.85 + rng() * 0.3);
    puffs.push({ x: lerp(w * 0.16, w * 0.84, t) + (rng() - 0.5) * w * 0.05, y: base - r * (0.55 + rng() * 0.35), r });
  }
  // cuerpo: lavados superpuestos
  for (const p of puffs) wash(ctx, { x: p.x, y: p.y, r: p.r, color: body, alpha, layers: 6, seed: seed + p.x | 0, irregularity: 0.12, edge: 0.12, granulation: 0.05, edgeColor: shade });
  ctx.save();
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(w / 2, base - h * 0.06, w * 0.38, h * 0.14, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  // sombra inferior lavanda
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(0, h * 0.2, 0, base + h * 0.1);
  g.addColorStop(0, rgba(light, 0));
  g.addColorStop(0.55, rgba(shade, 0.05));
  g.addColorStop(1, rgba(shade, 0.55));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // luz superior
  const g2 = ctx.createRadialGradient(w * 0.42, h * 0.25, 0, w * 0.42, h * 0.25, w * 0.4);
  g2.addColorStop(0, rgba(light, 0.55));
  g2.addColorStop(1, rgba(light, 0));
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  return c;
}

/* ── Colina de acuarela (sprite ancho) ───────────────────────────── */
export function paintHill(w, h, { seed = 1, color = '#9BB89E', deep, top = 0.3, amp = 0.16, freq = 1.6, dpr = 1, flowers = 0, alpha = 1 } = {}) {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const rng = mulberry32(seed);
  const p1 = rng() * TAU;
  const p2 = rng() * TAU;
  const ridge = (x) => {
    const u = x / w;
    return h * (top + amp * (0.55 * Math.sin(u * TAU * freq * 0.5 + p1) + 0.3 * Math.sin(u * TAU * freq * 1.3 + p2) + 0.15 * Math.sin(u * TAU * freq * 3.1 + p1 * 2)));
  };
  const darker = deep || mixHex(color, '#4f6b55', 0.25);
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(0, h * top - h * amp, 0, h);
  g.addColorStop(0, mixHex(color, '#ffffff', 0.12));
  g.addColorStop(0.45, color);
  g.addColorStop(1, darker);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 6) ctx.lineTo(x, ridge(x));
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  // lavados internos para textura
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 7; i++) {
    const x = rng() * w;
    wash(ctx, { x, y: ridge(x) + h * (0.18 + rng() * 0.4), r: h * (0.14 + rng() * 0.22), color: rng() < 0.5 ? mixHex(color, '#ffffff', 0.25) : darker, alpha: 0.22, layers: 5, seed: seed * 13 + i, edge: 0.25, granulation: 0.3, squash: 0.55 });
  }
  // florecitas lejanas
  for (let i = 0; i < flowers; i++) {
    const x = rng() * w;
    const y = ridge(x) + h * (0.08 + rng() * 0.6);
    ctx.globalAlpha = 0.55 + rng() * 0.4;
    ctx.fillStyle = pickColor(rng);
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + rng() * 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // borde de pigmento en la cresta
  ctx.globalAlpha = alpha * 0.45;
  ctx.strokeStyle = darker;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 6) (x ? ctx.lineTo(x, ridge(x) + 0.6) : ctx.moveTo(x, ridge(x) + 0.6));
  ctx.stroke();
  ctx.globalAlpha = alpha * 0.18;
  ctx.lineWidth = 4;
  ctx.stroke();
  return { canvas: c, ridge };
}

function pickColor(rng) {
  const list = ['#FFFDF9', '#F2A7B5', '#F7E09B', '#F9CBB8', '#FFFDF9'];
  return list[Math.floor(rng() * list.length)];
}

/* ── Sprites de partículas (pétalos, destellos, margaritas, corazones, nubecitas) ── */
const spriteCache = new Map();

function cached(key, make) {
  if (!spriteCache.has(key)) spriteCache.set(key, make());
  return spriteCache.get(key);
}

export function petalSprite(color, size = 24, dpr = 1) {
  return cached(`petal:${color}:${size}:${dpr}`, () => {
    const s = size * dpr;
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    g.translate(s / 2, s / 2);
    g.scale(dpr, dpr);
    const w = size * 0.3;
    const h = size * 0.46;
    const grad = g.createLinearGradient(0, -h, 0, h);
    grad.addColorStop(0, mixHex(color, '#ffffff', 0.45));
    grad.addColorStop(1, color);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, h);
    g.bezierCurveTo(w * 1.15, h * 0.35, w * 1.05, -h * 0.7, w * 0.12, -h);
    g.quadraticCurveTo(0, -h * 0.88, -w * 0.12, -h);
    g.bezierCurveTo(-w * 1.05, -h * 0.7, -w * 1.15, h * 0.35, 0, h);
    g.fill();
    g.strokeStyle = rgba(mixHex(color, '#9E5468', 0.45), 0.35);
    g.lineWidth = 0.7;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.5)';
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(0, h * 0.7);
    g.quadraticCurveTo(w * 0.15, 0, 0, -h * 0.6);
    g.stroke();
    return c;
  });
}

export function sparkleSprite(color, size = 24, dpr = 1) {
  return cached(`sparkle:${color}:${size}:${dpr}`, () => {
    const s = size * dpr;
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    g.translate(s / 2, s / 2);
    g.scale(dpr, dpr);
    const r = size / 2;
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, r);
    glow.addColorStop(0, rgba(color, 0.5));
    glow.addColorStop(1, rgba(color, 0));
    g.fillStyle = glow;
    g.fillRect(-r, -r, size, size);
    g.fillStyle = color;
    g.beginPath();
    const k = r * 0.78;
    const q = r * 0.14;
    g.moveTo(0, -k);
    g.quadraticCurveTo(q, -q, k, 0);
    g.quadraticCurveTo(q, q, 0, k);
    g.quadraticCurveTo(-q, q, -k, 0);
    g.quadraticCurveTo(-q, -q, 0, -k);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath();
    g.arc(0, 0, r * 0.12, 0, TAU);
    g.fill();
    return c;
  });
}

export function glowSprite(color, size = 32, dpr = 1) {
  return cached(`glow:${color}:${size}:${dpr}`, () => {
    const s = size * dpr;
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, rgba(color, 0.95));
    grad.addColorStop(0.25, rgba(color, 0.55));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    return c;
  });
}

export function daisySprite(size = 24, dpr = 1) {
  return cached(`daisy:${size}:${dpr}`, () => {
    const s = size * dpr;
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    g.translate(s / 2, s / 2);
    g.scale(dpr, dpr);
    const r = size * 0.42;
    g.fillStyle = '#FFFDF9';
    g.strokeStyle = 'rgba(160, 136, 112, .6)';
    g.lineWidth = 0.6;
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i / 8) * TAU);
      g.beginPath();
      g.ellipse(0, -r * 0.55, r * 0.2, r * 0.42, 0, 0, TAU);
      g.fill();
      g.stroke();
      g.restore();
    }
    g.fillStyle = '#F7E09B';
    g.strokeStyle = '#E2BE5E';
    g.beginPath();
    g.arc(0, 0, r * 0.26, 0, TAU);
    g.fill();
    g.stroke();
    return c;
  });
}

export function heartSprite(color, size = 24, dpr = 1) {
  return cached(`heart:${color}:${size}:${dpr}`, () => {
    const s = size * dpr;
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    g.translate(s / 2, s / 2);
    g.scale(dpr, dpr);
    const k = size * 0.034;
    g.beginPath();
    g.moveTo(0, 8 * k);
    g.bezierCurveTo(-10 * k, 2 * k, -10 * k, -7 * k, -4.6 * k, -7.4 * k);
    g.bezierCurveTo(-1.8 * k, -7.6 * k, -0.4 * k, -5.6 * k, 0, -4 * k);
    g.bezierCurveTo(0.4 * k, -5.6 * k, 1.8 * k, -7.6 * k, 4.6 * k, -7.4 * k);
    g.bezierCurveTo(10 * k, -7 * k, 10 * k, 2 * k, 0, 8 * k);
    const grad = g.createLinearGradient(0, -8 * k, 0, 8 * k);
    grad.addColorStop(0, mixHex(color, '#ffffff', 0.4));
    grad.addColorStop(1, color);
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = rgba(mixHex(color, '#9E5468', 0.5), 0.45);
    g.lineWidth = 0.7;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.beginPath();
    g.ellipse(-4 * k, -3.6 * k, 1.6 * k, 1 * k, -0.6, 0, TAU);
    g.fill();
    return c;
  });
}

export function puffSprite(size = 40, dpr = 1, tint = '#BDDDF2') {
  return cached(`puff:${size}:${dpr}:${tint}`, () => paintCloud(size, size * 0.62, { seed: 31, body: '#FFFFFF', shade: tint, dpr, alpha: 0.98 }));
}
