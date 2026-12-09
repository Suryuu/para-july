/* =====================================================================
   sunrise-canvas.js · El amanecer vivo (Acto 4).
   Al recorrer el pasaje de los momentos pequeños, el papel crema se funde
   en un cielo de acuarela: lavanda → durazno → mantequilla → celeste,
   un sol tibio asoma tras colinas pastel, nubes lentas y pajaritos lejanos.
   Un toque en el cielo trae una bandadita o un destello dorado.
   Exporta también el pintor estático que usa la postal.
   ===================================================================== */

import {
  TAU, clamp, lerp, smoothstep, damp, ticker, fitCanvas, getDpr, motion, mulberry32,
  makeCanvas, viewport, docTop, rgba,
} from './utils.js';
import { wash, paintCloud, paintHill, grainOver } from './watercolor.js';

const DAWN = [[0, '#C8C4E4'], [0.32, '#E4D0E5'], [0.58, '#F7CFC4'], [0.78, '#FADBB8'], [1, '#FBE6CB']];
const MORNING = [[0, '#B5D6EE'], [0.38, '#D4E7F3'], [0.62, '#FBEBDD'], [0.8, '#FBE2B2'], [1, '#F9EDD2']];

/* ── Capas pintadas una sola vez por tamaño ──────────────────────── */
function paintSky(w, h, stops, { seed, dpr, tint }) {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const rng = mulberry32(seed);
  // lavados: el cielo no es un degradado digital, es agua con pigmento
  const blooms = tint === 'dawn'
    ? ['#F2A7B5', '#F9CBB8', '#DCD3EC', '#F7E09B', '#E9C3D6']
    : ['#FFFFFF', '#BDDDF2', '#F9CBB8', '#F7E09B', '#E4EEF6'];
  const count = Math.round(8 + (w * h) / 90000);
  for (let i = 0; i < count; i++) {
    const y = rng() * h * 0.8;
    wash(ctx, {
      x: rng() * w, y, r: Math.max(w, h) * (0.08 + rng() * 0.16), color: blooms[i % blooms.length],
      alpha: 0.16 + rng() * 0.12, layers: 6, seed: seed * 7 + i, squash: 0.45 + rng() * 0.3, edge: 0.3, granulation: 0.15,
    });
  }
  // pinceladas horizontales de nube lejana
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const y = h * (0.12 + rng() * 0.45);
    const x = rng() * w;
    const len = w * (0.15 + rng() * 0.3);
    ctx.strokeStyle = rgba(tint === 'dawn' ? '#F6C6CF' : '#FFFFFF', 0.22 + rng() * 0.2);
    ctx.lineWidth = 2 + rng() * 6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.3, y - 4, x + len * 0.6, y + 3, x + len, y - 1);
    ctx.stroke();
  }
  grainOver(ctx, 0, 0, w, h, { alpha: 0.8 });
  return c;
}

function paintSun(r, dpr) {
  const size = r * 7;
  const c = makeCanvas(size * dpr, size * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = size / 2;
  const halo = ctx.createRadialGradient(cx, cx, r * 0.6, cx, cx, size / 2);
  halo.addColorStop(0, 'rgba(255, 238, 190, .75)');
  halo.addColorStop(0.3, 'rgba(249, 214, 170, .32)');
  halo.addColorStop(1, 'rgba(249, 203, 184, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);
  wash(ctx, { x: cx, y: cx, r: r * 1.04, color: '#F9D88E', alpha: 0.85, layers: 7, seed: 5, irregularity: 0.05, edge: 0.4, granulation: 0.1, edgeColor: '#F2B77E' });
  const core = ctx.createRadialGradient(cx - r * 0.25, cx - r * 0.3, 0, cx, cx, r);
  core.addColorStop(0, 'rgba(255, 252, 236, .95)');
  core.addColorStop(0.55, 'rgba(252, 236, 180, .7)');
  core.addColorStop(1, 'rgba(247, 224, 155, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cx, r, 0, TAU);
  ctx.fill();
  return c;
}

function paintRays(r, dpr) {
  const size = r * 9;
  const c = makeCanvas(size * dpr, size * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, r * 1.1, cx, cx, size / 2);
  g.addColorStop(0, 'rgba(255, 240, 200, .55)');
  g.addColorStop(1, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = g;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const wdt = (i % 2 ? 0.07 : 0.11);
    ctx.beginPath();
    ctx.moveTo(cx, cx);
    ctx.arc(cx, cx, size / 2, a - wdt, a + wdt);
    ctx.closePath();
    ctx.fill();
  }
  return c;
}

/** Construye todas las capas para un lienzo de w×h. */
export function buildSkyLayers(w, h, { dpr = 1, seed = 11 } = {}) {
  const rng = mulberry32(seed);
  const sunR = clamp(Math.min(w, h) * 0.075, 22, 64);
  const layers = {
    w, h, seed, sunR,
    dawn: paintSky(w, h, DAWN, { seed, dpr, tint: 'dawn' }),
    morning: paintSky(w, h, MORNING, { seed: seed + 1, dpr, tint: 'morning' }),
    sun: paintSun(sunR, dpr),
    rays: paintRays(sunR, dpr),
    hills: [
      { ...paintHill(w, h * 0.42, { seed: seed + 3, color: '#C7D3DD', deep: '#A9B8C7', top: 0.34, amp: 0.2, freq: 1.3, dpr, alpha: 0.95 }), y: 0.6, depth: 0.04, h: 0.42 },
      { ...paintHill(w, h * 0.36, { seed: seed + 4, color: '#B6CDB3', deep: '#93AF94', top: 0.3, amp: 0.18, freq: 1.8, dpr, flowers: 18 }), y: 0.7, depth: 0.08, h: 0.36 },
      { ...paintHill(w, h * 0.3, { seed: seed + 5, color: '#A2BEA0', deep: '#7E9F82', top: 0.28, amp: 0.16, freq: 2.2, dpr, flowers: 40 }), y: 0.8, depth: 0.13, h: 0.3 },
    ],
    clouds: [],
  };
  const cloudCount = w < 640 ? 4 : 6;
  for (let i = 0; i < cloudCount; i++) {
    const cw = clamp(w * (0.22 + rng() * 0.16), 120, 340);
    const ch = cw * 0.42;
    layers.clouds.push({
      w: cw, h: ch,
      x0: rng() * (w + cw) - cw * 0.5,
      y0: 0.08 + rng() * 0.42,
      speed: 4 + rng() * 7,
      depth: 0.02 + rng() * 0.05,
      dawn: paintCloud(cw, ch, { seed: seed * 3 + i, body: '#FFF6F2', shade: '#E8B6C4', light: '#FFFFFF', dpr }),
      morning: paintCloud(cw, ch, { seed: seed * 3 + i, body: '#FFFFFF', shade: '#C9D7EA', light: '#FFFFFF', dpr }),
    });
  }
  return layers;
}

/** Dibuja la escena del cielo (compartido por el lienzo vivo y la postal). */
export function composeSky(ctx, L, { p = 1, t = 0, scroll = 0, birds = [], glows = [], offsetX = 0, offsetY = 0 } = {}) {
  const { w, h } = L;
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.globalAlpha = 1;
  ctx.drawImage(L.dawn, 0, 0, w, h);
  ctx.globalAlpha = smoothstep(0, 1, p);
  ctx.drawImage(L.morning, 0, 0, w, h);

  // sol que asoma tras las colinas
  const sunX = w * (w < 640 ? 0.64 : 0.68);
  const sunY = lerp(h * 0.86, h * 0.33, smoothstep(0, 1, p)) - scroll * 0.02;
  const rays = L.rays;
  const raySize = L.sunR * 9;
  ctx.save();
  ctx.globalAlpha = 0.1 + 0.28 * smoothstep(0.25, 1, p);
  ctx.translate(sunX, sunY);
  ctx.rotate(t * 0.018);
  ctx.drawImage(rays, -raySize / 2, -raySize / 2, raySize, raySize);
  ctx.restore();
  const sunSize = L.sunR * 7;
  ctx.globalAlpha = 0.75 + 0.25 * p;
  ctx.drawImage(L.sun, sunX - sunSize / 2, sunY - sunSize / 2, sunSize, sunSize);

  // nubes lentas
  for (const c of L.clouds) {
    const span = w + c.w * 2;
    const x = ((((c.x0 + t * c.speed) % span) + span) % span) - c.w;
    const y = c.y0 * h - scroll * c.depth;
    ctx.globalAlpha = 1 - p;
    ctx.drawImage(c.dawn, x, y, c.w, c.h);
    ctx.globalAlpha = p;
    ctx.drawImage(c.morning, x, y, c.w, c.h);
  }

  // destellos dorados en las nubes (toques de July)
  for (const g of glows) {
    const k = clamp(g.life / g.dur);
    const a = Math.sin(k * Math.PI) * 0.65;
    const r = g.r * (0.7 + k * 0.6);
    const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, r);
    grad.addColorStop(0, `rgba(255, 236, 180, ${a})`);
    grad.addColorStop(0.5, `rgba(249, 214, 170, ${a * 0.4})`);
    grad.addColorStop(1, 'rgba(249, 203, 184, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.fillRect(g.x - r, g.y - r, r * 2, r * 2);
  }

  // pajaritos lejanos
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const b of birds) drawBird(ctx, b, t);

  // colinas en capas (con paralaje)
  for (const hl of L.hills) {
    const y = hl.y * h - scroll * hl.depth;
    ctx.globalAlpha = 1;
    ctx.drawImage(hl.canvas, 0, y, w, hl.h * h);
    const below = y + hl.h * h;
    if (below < h) {
      ctx.fillStyle = '#7E9F82';
      ctx.fillRect(0, below - 1, w, h - below + 1);
    }
  }
  ctx.restore();
}

function drawBird(ctx, b, t) {
  const flap = Math.sin(t * b.flapSpeed + b.phase);
  const lift = 0.25 + 0.75 * (0.5 + 0.5 * flap);
  const s = b.size;
  ctx.globalAlpha = b.alpha * (b.fade == null ? 1 : b.fade);
  ctx.strokeStyle = '#5E4B41';
  ctx.lineWidth = Math.max(1, s * 0.16);
  ctx.beginPath();
  ctx.moveTo(b.x - s, b.y - s * 0.32 * lift + s * 0.12);
  ctx.quadraticCurveTo(b.x - s * 0.45, b.y - s * 0.62 * lift, b.x, b.y);
  ctx.quadraticCurveTo(b.x + s * 0.45, b.y - s * 0.62 * lift, b.x + s, b.y - s * 0.32 * lift + s * 0.12);
  ctx.stroke();
}

/** Pintor estático para la postal y la imagen de vista previa. */
export function paintSunriseScene(ctx, x, y, w, h, { p = 0.85, seed = 11, t = 6 } = {}) {
  const L = buildSkyLayers(w, h, { dpr: 1, seed });
  const birds = [
    { x: w * 0.22, y: h * 0.2, size: Math.max(5, w * 0.012), phase: 0.4, flapSpeed: 1, alpha: 0.65 },
    { x: w * 0.27, y: h * 0.17, size: Math.max(4, w * 0.009), phase: 2.2, flapSpeed: 1, alpha: 0.55 },
    { x: w * 0.31, y: h * 0.22, size: Math.max(4, w * 0.008), phase: 4.1, flapSpeed: 1, alpha: 0.5 },
  ];
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  composeSky(ctx, L, { p, t, birds, offsetX: x, offsetY: y });
  ctx.restore();
  return L;
}

/* ── Escena viva ligada al desplazamiento ────────────────────────── */
export function initSunrise({ canvas, scene, audio, fx, ambient }) {
  if (!canvas || !canvas.getContext || !scene) return null;
  let ctx;
  let dpr = getDpr();
  let L = null;
  let W = 0;
  let H = 0;
  let top = 0;
  let height = 1;
  let intensity = 0;
  let progress = 0;
  let shown = false;
  let tapCount = 0;
  const birds = [];
  const glows = [];
  const rng = mulberry32(99);

  function measure() {
    top = docTop(scene);
    height = Math.max(1, scene.offsetHeight);
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = getDpr();
    ({ ctx } = fitCanvas(canvas, W, H, dpr));
    // capas a 1x en pantallas grandes, densidad completa en celulares (más nítido, igual de ligero)
    L = buildSkyLayers(W, H, { dpr: W > 900 ? 1 : Math.min(dpr, 1.5), seed: 11 });
    measure();
    seedBirds();
    if (motion.reduced) staticFrame();
  }

  function seedBirds() {
    birds.length = 0;
    const n = W < 640 ? 3 : 4;
    for (let i = 0; i < n; i++) birds.push(ambientBird(true));
  }

  function ambientBird(anywhere) {
    return {
      x: anywhere ? rng() * W : -30 - rng() * 120,
      y: H * (0.12 + rng() * 0.3),
      vx: 12 + rng() * 14,
      vy: -1 + rng() * 2,
      size: 4 + rng() * 3.5,
      phase: rng() * TAU,
      flapSpeed: 7 + rng() * 3,
      alpha: 0.5 + rng() * 0.3,
      ambient: true,
    };
  }

  function localT() {
    return (viewport.scrollY + H - top) / (height + H);
  }

  function frame(dt, t) {
    const lt = localT();
    const targetI = smoothstep(0.02, 0.2, lt) * (1 - smoothstep(0.8, 0.97, lt));
    const targetP = smoothstep(0.1, 0.7, lt);
    intensity = damp(intensity, targetI, 4.5, dt);
    progress = damp(progress, targetP, 3.2, dt);
    if (ambient) ambient.setGlow(1 + intensity * 1.4);

    if (intensity < 0.004 && targetI < 0.004) {
      if (shown) {
        canvas.style.opacity = '0';
        canvas.style.visibility = 'hidden';
        shown = false;
      }
      return;
    }
    if (!shown) {
      canvas.style.visibility = 'visible';
      shown = true;
    }
    canvas.style.opacity = intensity.toFixed(3);

    // pájaros
    for (let i = birds.length - 1; i >= 0; i--) {
      const b = birds[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt + Math.sin(t * 0.8 + b.phase) * dt * 3;
      if (b.life != null) {
        b.life += dt;
        b.fade = clamp(1 - (b.life - 3) / 2);
        if (b.life > 5) { birds.splice(i, 1); continue; }
      }
      if (b.ambient && (b.x > W + 40)) Object.assign(b, ambientBird(false));
    }
    for (let i = glows.length - 1; i >= 0; i--) {
      glows[i].life += dt;
      if (glows[i].life > glows[i].dur) glows.splice(i, 1);
    }

    const scroll = viewport.scrollY + H / 2 - (top + height / 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    composeSky(ctx, L, { p: progress, t, scroll: clamp(scroll, -H, H), birds, glows });
  }

  function staticFrame() {
    if (!ctx || !L) return;
    const lt = localT();
    const i = smoothstep(0.02, 0.2, lt) * (1 - smoothstep(0.8, 0.97, lt));
    canvas.style.visibility = i > 0.01 ? 'visible' : 'hidden';
    canvas.style.opacity = i.toFixed(3);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    composeSky(ctx, L, { p: smoothstep(0.1, 0.7, lt), t: 0, birds });
  }

  // Un toque en el cielo: bandadita o destello dorado, alternando.
  scene.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button, a')) return;
    if (intensity < 0.25) return;
    tapCount++;
    const x = e.clientX;
    const y = e.clientY;
    if (tapCount % 2) {
      const n = 4 + Math.floor(rng() * 3);
      for (let i = 0; i < n; i++) {
        birds.push({
          x: x + (rng() - 0.5) * 30,
          y: y + (rng() - 0.5) * 20,
          vx: 50 + rng() * 40,
          vy: -26 - rng() * 30,
          size: 4.5 + rng() * 3,
          phase: rng() * TAU,
          flapSpeed: 10 + rng() * 4,
          alpha: 0.7,
          life: 0,
        });
      }
      if (audio) audio.cue('birds', { pan: (x / W) * 2 - 1 });
    } else {
      glows.push({ x, y, r: 120 + rng() * 60, life: 0, dur: 2.4 });
      if (fx) fx.burst('shimmer', x, y);
      if (audio) audio.cue('shimmer');
    }
    if (motion.reduced) staticFrame();
  });

  resize();
  viewport.onResize(resize);
  if ('ResizeObserver' in window) new ResizeObserver(() => measure()).observe(document.body);
  window.addEventListener('load', measure);

  if (motion.reduced) {
    window.addEventListener('scroll', () => requestAnimationFrame(staticFrame), { passive: true });
  } else {
    ticker.add(frame);
  }

  return {
    shimmerAll() {
      if (intensity < 0.2) return;
      for (let i = 0; i < 3; i++) glows.push({ x: W * (0.25 + i * 0.25), y: H * (0.22 + (i % 2) * 0.08), r: 150, life: -i * 0.25, dur: 2.6 });
    },
    get intensity() { return intensity; },
    measure,
  };
}
