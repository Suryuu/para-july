/* =====================================================================
   main.js · Director de orquesta.
   Arranca cada módulo de forma aislada (si uno falla, la carta sigue
   intacta), conecta el sobre, la lectura, los momentos sonoros, el
   amanecer, el jardín, la postal, los personajes y el sonido.
   ===================================================================== */

import { ticker, motion, damp, clamp, viewport, onIdle, wait } from './utils.js';
import { audio } from './audio-engine.js';
import { initAmbient } from './ambient-canvas.js';
import { initFx } from './fx-canvas.js';
import { initSunrise } from './sunrise-canvas.js';
import { initGarden } from './garden-canvas.js';
import { initPostcard } from './postcard.js';
import { initCharacters } from './characters.js';
import { initEnvelope } from './envelope.js';
import { initStem } from './stem.js';

const html = document.documentElement;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const lateStart = html.classList.contains('js-fallback');
window.__julyReady = true;
clearTimeout(window.__julyFallback);

function safe(label, fn) {
  try {
    return fn();
  } catch (err) {
    console.error(`[July] ${label}:`, err);
    return null;
  }
}

const announcer = $('#announcer');
function announce(message) {
  if (!announcer) return;
  announcer.textContent = '';
  setTimeout(() => { announcer.textContent = message; }, 60);
}

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* ── Capas vivas ────────────────────────────────────────────────── */
audio.init();
const fx = safe('destellos', () => initFx($('#fx-canvas')));
const ambient = safe('ambiente', () => initAmbient($('#ambient-canvas')));
const sunrise = safe('amanecer', () => initSunrise({ canvas: $('#sky-canvas'), scene: $('#cap-4'), audio, fx, ambient }));
const garden = safe('jardín', () => initGarden({ canvas: $('#garden-canvas'), countEl: $('#garden-count'), audio, fx, announce }));
safe('postal', () => initPostcard({ button: $('#postcard-btn'), modal: $('#postcard-modal'), garden, audio }));
safe('personajes', () => initCharacters({ fx, audio }));
safe('tallo', () => initStem({ root: $('#stem'), chapters: $$('[data-chapter]') }));

/* ── Revelado editorial con IntersectionObserver (sin secuestrar el scroll) ── */
safe('revelado', () => {
  const targets = $$('.reveal');
  const drawables = $$('.separator, .closing');
  if (!('IntersectionObserver' in window) || motion.reduced) {
    targets.forEach((el) => el.classList.add('is-in'));
    drawables.forEach((el) => el.classList.add('is-drawn', 'is-signed'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      io.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
  targets.forEach((el) => io.observe(el));

  const drawIo = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      el.classList.add('is-drawn');
      if (el.classList.contains('closing')) {
        el.classList.add('is-signed');
        setTimeout(() => audio.cue('sign'), 900);
      }
      drawIo.unobserve(el);
    });
  }, { rootMargin: '0px 0px -18% 0px', threshold: 0.3 });
  drawables.forEach((el) => drawIo.observe(el));
});

/* ── Cápsulas de los pequeños momentos (un carillón que July toca) ── */
safe('momentos', () => {
  const buttons = $$('.moment');
  const lit = new Set();
  let chordPlayed = false;
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.moment || 0);
      audio.unlock();
      audio.cue('moment', { index: i });
      btn.classList.remove('is-ringing');
      void btn.offsetWidth; // reinicia la aureola
      btn.classList.add('is-ringing', 'is-lit');
      const icon = btn.querySelector('.moment__icon');
      const r = icon.getBoundingClientRect();
      if (fx) fx.burst('moment', r.left + r.width / 2, r.top + r.height / 2, { color: ['#F7E09B', '#F2A7B5', '#9BB89E', '#BDDDF2', '#DCD3EC'][i] });
      lit.add(i);
      if (lit.size === buttons.length && !chordPlayed) {
        chordPlayed = true;
        audio.cue('all-moments');
        if (sunrise) sunrise.shimmerAll();
        announce('Los cinco momentos están encendidos.');
      }
    });
    btn.addEventListener('animationend', () => btn.classList.remove('is-ringing'));
  });
});

/* ── Controles de sonido ────────────────────────────────────────── */
safe('sonido', () => {
  const toggle = $('#sound-toggle');
  const pill = $('#music-pill');
  const label = pill.querySelector('.music-pill__label');
  toggle.addEventListener('click', () => audio.toggle());
  pill.addEventListener('click', () => audio.toggleMusic());
  audio.on((s) => {
    toggle.setAttribute('aria-pressed', String(s.enabled));
    toggle.setAttribute('aria-label', s.enabled ? 'Sonido activado. Toca para silenciar.' : 'Sonido en silencio. Toca para activarlo.');
    toggle.title = s.enabled ? 'Silenciar sonido' : 'Activar sonido';
    pill.hidden = !s.musicAvailable;
    pill.setAttribute('aria-pressed', String(s.musicPlaying));
    pill.setAttribute('aria-label', s.musicPlaying ? 'Pausar la música' : 'Reanudar la música');
    label.textContent = s.musicPlaying ? 'Música' : 'Música en pausa';
  });
});

/* ── Diorama: profundidad de papel recortado (cursor, giroscopio y scroll) ── */
safe('diorama', () => {
  const diorama = $('#diorama');
  const img = $('.diorama__img');
  if (!diorama) return;
  const markEmpty = () => diorama.classList.add('is-empty');
  if (img) {
    img.addEventListener('error', markEmpty);
    if (img.complete && img.naturalWidth === 0) markEmpty();
  }
  if (motion.reduced) return;
  const target = { x: 0, y: 0 };
  const cur = { x: 0, y: 0, s: 0 };
  let gyro = false;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || gyro) return;
    target.x = (e.clientX / window.innerWidth) * 2 - 1;
    target.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  // Giroscopio solo si el navegador lo ofrece sin pedir permisos (Android).
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma == null || e.beta == null) return;
    gyro = true;
    target.x = clamp(e.gamma / 25, -1, 1);
    target.y = clamp((e.beta - 45) / 25, -1, 1);
  }, { passive: true });
  let visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(diorama);
  }
  ticker.add((dt) => {
    if (!visible) return;
    const s = clamp(viewport.scrollY / Math.max(1, window.innerHeight), 0, 1.2);
    const nx = damp(cur.x, target.x, 3.2, dt);
    const ny = damp(cur.y, target.y, 3.2, dt);
    const ns = damp(cur.s, s, 8, dt);
    if (Math.abs(nx - cur.x) + Math.abs(ny - cur.y) + Math.abs(ns - cur.s) < 0.0005) return;
    cur.x = nx;
    cur.y = ny;
    cur.s = ns;
    diorama.style.setProperty('--tx', cur.x.toFixed(4));
    diorama.style.setProperty('--ty', cur.y.toFixed(4));
    diorama.style.setProperty('--sy', (-cur.s).toFixed(4));
  });
});

/* ── Anclas suaves (sin secuestrar el desplazamiento nativo) ─────── */
safe('anclas', () => {
  $$('a[href^="#"]:not(.skip-link)').forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = document.getElementById(a.getAttribute('href').slice(1));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: motion.reduced ? 'auto' : 'smooth', block: 'start' });
    });
  });
});

/* ── Acto 1: el sobre ───────────────────────────────────────────── */
const scene = $('#sobre');
const page = $('#pagina');
const heroTitle = $('#hero-title');
const diorama = $('#diorama');

function revealPage() {
  html.classList.add('is-open');
  html.classList.remove('is-locked');
  page.inert = false;
  page.removeAttribute('aria-hidden');
  setTimeout(() => diorama && diorama.classList.add('is-drawn'), 300);
}

let revealTimer = 0;
const envelope = safe('sobre', () => initEnvelope({
  scene,
  audio,
  fx,
  onOpenStart() {
    window.scrollTo(0, 0);
  },
  onReveal() {
    // la página aparece mientras la cámara entra en la carta (fundido cruzado)
    clearTimeout(revealTimer);
    revealTimer = setTimeout(revealPage, 480);
  },
  onOpened() {
    clearTimeout(revealTimer);
    revealPage();
    viewport.measure();
    if (sunrise) sunrise.measure();
    setTimeout(() => heroTitle && heroTitle.focus({ preventScroll: true }), 400);
  },
  onClosed() {
    html.classList.remove('is-open');
    html.classList.add('is-locked');
    page.inert = true;
  },
}));

if (lateStart || !envelope) {
  // El módulo llegó tarde (o el sobre falló): la carta ya se estaba mostrando.
  // Se activan las interacciones sin volver a esconderla tras el sobre.
  if (scene) scene.classList.add('is-gone');
  html.classList.remove('is-locked', 'js-fallback');
  html.classList.add('js', 'is-open');
  page.inert = false;
} else {
  page.inert = true;
  window.scrollTo(0, 0);
}

// "Ir directo a la carta" abre el sobre sin ceremonia.
safe('atajo', () => {
  $('.skip-link').addEventListener('click', (e) => {
    e.preventDefault();
    if (envelope && envelope.state === 'closed') envelope.open({ instant: true });
    setTimeout(() => {
      const first = $('#cap-1');
      if (first) first.scrollIntoView({ block: 'start' });
    }, 600);
  });
});

/* ── Volver al sobre ────────────────────────────────────────────── */
safe('volver', () => {
  $('#back-to-envelope').addEventListener('click', async () => {
    if (!envelope) {
      window.scrollTo({ top: 0, behavior: motion.reduced ? 'auto' : 'smooth' });
      return;
    }
    audio.cue('close');
    html.classList.remove('is-open');
    await wait(motion.reduced ? 0 : 700);
    window.scrollTo(0, 0);
    envelope.close();
  });
});

/* ── Métricas al terminar de cargar fuentes e imágenes ──────────── */
const remeasure = () => {
  viewport.measure();
  if (sunrise) sunrise.measure();
};
if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
window.addEventListener('load', remeasure);
onIdle(remeasure, 3000);
