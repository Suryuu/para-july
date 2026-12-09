/* =====================================================================
   utils.js · Matemáticas suaves, azar con semilla, lienzos nítidos (DPR),
   un único reloj de animación y un resorte físico.
   ===================================================================== */

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a));
export const smoothstep = (a, b, v) => {
  const t = invLerp(a, b, v);
  return t * t * (3 - 2 * t);
};
/** Interpolación exponencial independiente de los FPS. */
export const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easeOutBack = (t, s = 1.4) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rand = (min = 0, max = 1, rng = Math.random) => min + (max - min) * rng();
export const pick = (arr, rng = Math.random) => arr[Math.floor(rng() * arr.length) % arr.length];

/** Ruido de valor 2D suave y opcionalmente periódico (para texturas sin costuras). */
export function makeNoise2D(seed = 1, period = 256) {
  const rng = mulberry32(seed);
  const values = new Float32Array(period * period);
  for (let i = 0; i < values.length; i++) values[i] = rng();
  const fade = (t) => t * t * (3 - 2 * t);
  const at = (x, y) => values[(((y % period) + period) % period) * period + (((x % period) + period) % period)];
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = fade(x - xi);
    const v = fade(y - yi);
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), u), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
  };
}

/** Ruido 1D suave (viento, balanceo). */
export function makeNoise1D(seed = 3) {
  const rng = mulberry32(seed);
  const n = 512;
  const values = Float32Array.from({ length: n }, () => rng() * 2 - 1);
  return (x) => {
    const xi = Math.floor(x);
    const t = x - xi;
    const u = t * t * (3 - 2 * t);
    return lerp(values[((xi % n) + n) % n], values[(((xi + 1) % n) + n) % n], u);
  };
}

/* ── Colores ─────────────────────────────────────────────────────── */
export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function rgba(hex, a = 1) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(lerp(v, B[i], t)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/* ── Lienzos ─────────────────────────────────────────────────────── */
export const MAX_DPR = 2;
export const getDpr = () => Math.min(MAX_DPR, window.devicePixelRatio || 1);

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Ajusta un lienzo a su tamaño CSS con densidad de píxeles (Retina) y devuelve su contexto. */
export function fitCanvas(canvas, width, height, dpr = getDpr()) {
  const w = Math.max(1, Math.round(width * dpr));
  const h = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, dpr, width, height };
}

/* ── Preferencias de movimiento ──────────────────────────────────── */
const reducedQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
export const motion = {
  get reduced() {
    return Boolean(reducedQuery && reducedQuery.matches);
  },
  onChange(fn) {
    if (!reducedQuery) return;
    if (reducedQuery.addEventListener) reducedQuery.addEventListener('change', fn);
    else if (reducedQuery.addListener) reducedQuery.addListener(fn);
  },
};

export const isSmallScreen = () => window.innerWidth < 640;

/* ── Un solo reloj para todos los lienzos (se pausa al cambiar de pestaña) ── */
class Ticker {
  constructor() {
    this.subs = new Set();
    this.raf = 0;
    this.last = 0;
    this.time = 0;
    this.loop = this.loop.bind(this);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
      else this.start();
    });
  }

  add(fn) {
    this.subs.add(fn);
    this.start();
    return () => this.subs.delete(fn);
  }

  start() {
    if (this.raf || document.hidden || !this.subs.size) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    for (const fn of this.subs) {
      try {
        fn(dt, this.time);
      } catch (err) {
        console.error('[July] Una animación se detuvo:', err);
        this.subs.delete(fn);
      }
    }
    this.raf = this.subs.size ? requestAnimationFrame(this.loop) : 0;
  }
}

export const ticker = new Ticker();

/** Resorte físico amortiguado (integración semiimplícita con subpasos). */
export function spring({ from = 0, to = 1, stiffness = 140, damping = 18, mass = 1, velocity = 0, restDelta = 0.001, onUpdate } = {}) {
  return new Promise((resolve) => {
    let x = from;
    let v = velocity;
    let last = performance.now();
    const range = Math.max(1e-6, Math.abs(to - from));
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const n = Math.max(1, Math.ceil(dt / 0.004));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        const a = (-stiffness * (x - to) - damping * v) / mass;
        v += a * h;
        x += v * h;
      }
      const done = Math.abs(x - to) / range < restDelta && Math.abs(v) / range < restDelta * 20;
      if (onUpdate) onUpdate(done ? to : x, v);
      if (done) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ── Métricas de la ventana compartidas ──────────────────────────── */
export const viewport = {
  w: window.innerWidth,
  h: window.innerHeight,
  scrollY: window.scrollY || 0,
  docH: document.documentElement.scrollHeight,
  _resize: new Set(),
  onResize(fn) {
    this._resize.add(fn);
    return () => this._resize.delete(fn);
  },
  measure() {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.docH = document.documentElement.scrollHeight;
    this.scrollY = window.scrollY || 0;
  },
};

let resizeTimer = 0;
window.addEventListener('scroll', () => { viewport.scrollY = window.scrollY || 0; }, { passive: true });
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    viewport.measure();
    viewport._resize.forEach((fn) => fn());
  }, 120);
}, { passive: true });

/** Posición de un elemento en coordenadas del documento. */
export function docTop(el) {
  let y = 0;
  let node = el;
  while (node) {
    y += node.offsetTop || 0;
    node = node.offsetParent;
  }
  return y;
}

/** Ejecuta en tiempo libre del navegador (con respaldo). */
export const onIdle = (fn, timeout = 1200) =>
  ('requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout }) : setTimeout(fn, 200));

/** ¿El toque cayó sobre un espacio vacío del papel (no texto ni controles)? */
const BUSY = 'a, button, input, textarea, select, label, p, h1, h2, h3, li, img, figure, canvas.garden__canvas, .modal, .controls, .envelope, [data-interactive]';
export const isEmptySpace = (target) => !(target instanceof Element) || !target.closest(BUSY);
