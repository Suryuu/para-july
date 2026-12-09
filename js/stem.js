/* =====================================================================
   stem.js · El tallo botánico de progreso.
   Un tallo SVG procedural crece en el margen con el porcentaje de lectura,
   despliega hojitas y hace florecer un capullo de tulipán por capítulo.
   Nunca tapa el texto: vive en el margen izquierdo, que la columna respeta.
   ===================================================================== */

import { clamp, docTop, viewport, ticker, motion } from './utils.js';

const NS = 'http://www.w3.org/2000/svg';
const BUD_COLORS = [
  ['#F2A7B5', '#C97A8E'],
  ['#F9CBB8', '#D99A82'],
  ['#F7E09B', '#D4AE55'],
  ['#BDDDF2', '#7FAFD1'],
  ['#F6AF98', '#C9725E'],
];

export function initStem({ root, chapters }) {
  if (!root) return null;
  const svg = root.querySelector('svg');
  const guide = svg.querySelector('.stem__guide');
  const grow = svg.querySelector('.stem__grow');
  const leavesG = svg.querySelector('.stem__leaves');
  const budsG = svg.querySelector('.stem__buds');
  let length = 1;
  let leaves = [];
  let buds = [];
  let shown = -1;
  let current = 0;

  function el(name, attrs) {
    const n = document.createElementNS(NS, name);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  }

  function build() {
    const w = root.clientWidth || 32;
    const h = root.clientHeight || window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const cx = w / 2;
    const top = 28;
    const bottom = h - 26;
    const pts = [];
    const steps = Math.max(12, Math.round((bottom - top) / 26));
    for (let i = 0; i <= steps; i++) {
      const y = top + ((bottom - top) * i) / steps;
      const x = cx + Math.sin(y / 74) * (w * 0.12) + Math.sin(y / 23 + 1.3) * (w * 0.035);
      pts.push([x, y]);
    }
    let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      d += ` Q${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
    }
    const lastP = pts[pts.length - 1];
    d += ` L${lastP[0].toFixed(2)} ${lastP[1].toFixed(2)}`;
    guide.setAttribute('d', d);
    grow.setAttribute('d', d);
    length = grow.getTotalLength();
    grow.style.strokeDasharray = `${length} ${length}`;

    // hojitas alternadas
    leavesG.replaceChildren();
    leaves = [];
    const leafEvery = 64;
    for (let s = 44, i = 0; s < length - 20; s += leafEvery, i++) {
      const p = grow.getPointAtLength(s);
      const side = i % 2 ? 1 : -1;
      const leaf = el('path', {
        class: 'stem__leaf',
        d: `M${p.x} ${p.y}c${side * 3} -6 ${side * 9} -8 ${side * 12} -6c${-side * 2} 5 ${-side * 7} 8 ${-side * 12} 6Z`,
        style: `transform-origin:${p.x}px ${p.y}px`,
      });
      leavesG.appendChild(leaf);
      leaves.push({ el: leaf, at: s / length });
    }

    // capullos por capítulo
    budsG.replaceChildren();
    buds = chapters.map((chapter, i) => {
      const g = el('g', { class: 'stem__bud' });
      const [fill, edge] = BUD_COLORS[i % BUD_COLORS.length];
      g.style.setProperty('--bud-color', fill);
      g.style.setProperty('--bud-edge', edge);
      g.appendChild(el('path', { class: 'bud__petal', d: 'M-6 -1c0-6 2-10 4-12l2 5 2-5c2 2 4 6 4 12-2 4-10 4-12 0Z' }));
      budsG.appendChild(g);
      return { g, chapter, at: 0 };
    });
    shown = -1;
    measure();
  }

  function measure() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    buds.forEach((b) => {
      b.at = clamp((docTop(b.chapter) - window.innerHeight * 0.55) / max, 0.02, 0.98);
      const p = grow.getPointAtLength(b.at * length);
      b.g.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
    });
  }

  function update() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const target = clamp(viewport.scrollY / max);
    current = motion.reduced ? target : current + (target - current) * 0.18;
    if (Math.abs(target - current) < 0.0004) current = target;
    grow.style.strokeDashoffset = String(length * (1 - current));
    const key = Math.round(current * 400);
    if (key === shown) return;
    shown = key;
    leaves.forEach((l) => l.el.classList.toggle('is-on', current >= l.at));
    buds.forEach((b) => b.g.classList.toggle('is-bloom', current >= b.at - 0.004));
  }

  build();
  viewport.onResize(build);
  window.addEventListener('load', measure);
  if ('ResizeObserver' in window) new ResizeObserver(() => measure()).observe(document.body);
  ticker.add(update);
  return { build, measure };
}
