/* =====================================================================
   ambient-canvas.js · El aire de la página.
   Pocos pétalos translúcidos con viento orgánico y giro 3D simulado,
   motas doradas de luz de mañana y ondas de acuarela al tocar el papel.
   Vive detrás del texto; se pausa al cambiar de pestaña.
   ===================================================================== */

import { TAU, ticker, fitCanvas, getDpr, motion, makeNoise1D, rand, pick, clamp, isEmptySpace, viewport } from './utils.js';
import { petalSprite, glowSprite, sparkleSprite } from './watercolor.js';

const PETAL_COLORS = ['#F2A7B5', '#F9CBB8', '#F6BCC7', '#FBE3D8', '#F7E09B'];
const RIPPLE_COLORS = ['#F2A7B5', '#BDDDF2', '#F7E09B', '#9BB89E', '#F9CBB8', '#DCD3EC'];

export function initAmbient(canvas) {
  if (!canvas || !canvas.getContext) return null;
  const wind = makeNoise1D(17);
  const gust = makeNoise1D(41);
  let ctx;
  let dpr = getDpr();
  let W = 0;
  let H = 0;
  let petals = [];
  let motes = [];
  const ripples = [];
  const sparks = [];
  let glow = 1;          // brillo extra de las motas (el amanecer lo sube)
  let lastScroll = viewport.scrollY;
  let scrollVel = 0;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = getDpr();
    ({ ctx } = fitCanvas(canvas, W, H, dpr));
    const small = W < 640;
    const petalCount = small ? 9 : 15;
    const moteCount = small ? 14 : 24;
    while (petals.length < petalCount) petals.push(makePetal(true));
    petals.length = petalCount;
    while (motes.length < moteCount) motes.push(makeMote());
    motes.length = moteCount;
    if (motion.reduced) drawStatic();
  }

  function makePetal(anywhere = false) {
    const size = rand(11, 19);
    return {
      x: anywhere ? rand(0, W) : rand(-40, W * 0.9),
      y: anywhere ? rand(-H * 0.2, H) : rand(-80, -20),
      vx: rand(-6, 10),
      vy: rand(14, 26),
      rot: rand(0, TAU),
      vrot: rand(-0.7, 0.7),
      flip: rand(0, TAU),
      vflip: rand(1.1, 2.4),
      size,
      sprite: petalSprite(pick(PETAL_COLORS), 28, dpr),
      alpha: rand(0.38, 0.62),
      depth: rand(0.6, 1.15),
      seed: rand(0, 1000),
    };
  }

  function makeMote() {
    return {
      x: rand(0, W),
      y: rand(0, H),
      r: rand(2, 5.5),
      phase: rand(0, TAU),
      speed: rand(0.25, 0.7),
      drift: rand(4, 12),
      sprite: glowSprite(Math.random() < 0.7 ? '#F7E09B' : '#FFF6DC', 32, dpr),
    };
  }

  function update(dt, t) {
    const sv = viewport.scrollY - lastScroll;
    lastScroll = viewport.scrollY;
    scrollVel = scrollVel * 0.9 + (sv / Math.max(dt, 1 / 120)) * 0.1;

    const g = gust(t * 0.08) * 0.5 + 0.5;
    for (const p of petals) {
      const wx = (wind(t * 0.22 + p.seed) * 26 + 10 + g * 22) * p.depth;
      const wy = (22 + wind(t * 0.31 + p.seed * 2) * 8) * p.depth;
      p.vx += (wx - p.vx) * Math.min(1, dt * 1.4);
      p.vy += (wy - p.vy) * Math.min(1, dt * 1.2);
      p.x += (p.vx + Math.sin(p.flip) * 9) * dt;
      p.y += p.vy * dt - scrollVel * dt * 0.08 * p.depth;
      p.rot += p.vrot * dt;
      p.flip += p.vflip * dt;
      if (p.y > H + 40 || p.x > W + 50 || p.x < -60 || p.y < -140) Object.assign(p, makePetal(false));
    }
    for (const m of motes) {
      m.phase += dt * m.speed;
      m.y -= dt * m.drift * 0.6;
      m.x += Math.sin(m.phase * 1.3) * dt * 4;
      if (m.y < -20) { m.y = H + 20; m.x = rand(0, W); }
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.life += dt;
      if (r.life > r.dur) ripples.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - dt * 2.2;
      s.vy = s.vy * (1 - dt * 2.2) - 6 * dt;
      if (s.life > s.dur) sparks.splice(i, 1);
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // ondas de acuarela (debajo de todo lo demás)
    for (const r of ripples) drawRipple(r);

    for (const m of motes) {
      const a = (0.18 + 0.3 * (0.5 + 0.5 * Math.sin(m.phase * 2.2))) * glow;
      ctx.globalAlpha = clamp(a, 0, 0.9);
      const s = m.r * 4;
      ctx.drawImage(m.sprite, m.x - s / 2, m.y - s / 2, s, s);
    }

    for (const p of petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(Math.max(0.18, Math.abs(Math.cos(p.flip))), 1);
      ctx.globalAlpha = p.alpha * (0.75 + 0.25 * Math.abs(Math.sin(p.flip)));
      const s = p.size * p.depth * 1.5;
      ctx.drawImage(p.sprite, -s / 2, -s / 2, s, s);
      ctx.restore();
    }

    for (const s of sparks) {
      const k = s.life / s.dur;
      ctx.globalAlpha = (1 - k) * 0.9;
      const size = s.size * (1 - k * 0.4);
      ctx.drawImage(s.sprite, s.x - size / 2, s.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawRipple(r) {
    const k = clamp(r.life / r.dur);
    const ease = 1 - Math.pow(1 - k, 3);
    const radius = r.r0 + ease * r.r1;
    const alpha = (1 - k) * (1 - k) * 0.5;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.fillStyle = r.color;
    ctx.strokeStyle = r.color;
    // cuerpo: lavado muy tenue
    ctx.globalAlpha = alpha * 0.28;
    pathBlob(radius * 0.92, r.waves);
    ctx.fill();
    // borde de pigmento (el agua lleva el color al borde)
    ctx.globalAlpha = alpha * 0.75;
    ctx.lineWidth = 1.6 * (1 - k * 0.5);
    pathBlob(radius, r.waves);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.3;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  function pathBlob(radius, waves) {
    ctx.beginPath();
    const n = 36;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      let s = 0;
      for (const w of waves) s += Math.sin(a * w.f + w.p) * w.a;
      const rr = radius * (1 + s * 0.06);
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr * 0.92;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
  }

  function drawStatic() {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // una composición quieta y serena: unos pocos pétalos posados
    for (const p of petals.slice(0, 5)) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha * 0.8;
      const s = p.size * 1.5;
      ctx.drawImage(p.sprite, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
  }

  /* ── API pública ─────────────────────────────────────────────── */
  function ripple(x, y, color = pick(RIPPLE_COLORS)) {
    if (motion.reduced) return;
    ripples.push({
      x, y, color, life: 0, dur: rand(1.5, 2.1), r0: 4, r1: rand(34, 52),
      waves: Array.from({ length: 4 }, () => ({ f: 2 + Math.floor(Math.random() * 4), p: Math.random() * TAU, a: Math.random() })),
    });
    for (let i = 0; i < 3; i++) sparkle(x, y, color, 1);
    if (ripples.length > 8) ripples.shift();
  }

  function sparkle(x, y, color = '#F7E09B', count = 1) {
    if (motion.reduced) return;
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const v = rand(14, 46);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, life: 0, dur: rand(0.7, 1.2), size: rand(7, 12), sprite: sparkleSprite(color, 24, dpr) });
    }
    if (sparks.length > 60) sparks.splice(0, sparks.length - 60);
  }

  // Estelas táctiles: tocar el papel vacío deja una onda; el cursor, un rastro de chispas.
  let lastTrail = { x: -999, y: -999 };
  document.addEventListener('pointerdown', (e) => {
    if (!isEmptySpace(e.target)) return;
    ripple(e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || motion.reduced) return;
    const dx = e.clientX - lastTrail.x;
    const dy = e.clientY - lastTrail.y;
    if (dx * dx + dy * dy < 46 * 46) return;
    lastTrail = { x: e.clientX, y: e.clientY };
    if (!isEmptySpace(e.target)) return;
    sparkle(e.clientX, e.clientY, pick(['#F7E09B', '#F2A7B5', '#BDDDF2']), 1);
  }, { passive: true });

  resize();
  viewport.onResize(resize);

  let unsub = null;
  const start = () => {
    if (unsub || motion.reduced) return;
    unsub = ticker.add((dt, t) => {
      update(dt, t);
      draw();
    });
  };
  const stop = () => {
    if (unsub) unsub();
    unsub = null;
  };
  motion.onChange(() => (motion.reduced ? (stop(), drawStatic()) : start()));
  start();

  return {
    ripple,
    sparkle,
    setGlow(v) { glow = v; },
  };
}
