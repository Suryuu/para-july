/* =====================================================================
   characters.js · Sistema "conectar y listo" para los personajes.
   Busca los PNG en ./imagenes/ (junto a index.html).
   Si un archivo no existe, su contenedor sigue oculto y no
   deja huecos. En cuanto subas el PNG con ese nombre exacto, aparece
   solo, como una figura de libro pop-up que se despliega y flota.
   No hace falta editar código.
   ===================================================================== */

import { spring, motion, onIdle } from './utils.js';

export const CHARACTERS = {
  cinnamoroll: { file: './imagenes/cinnamoroll.png', burst: 'cinnamoroll', name: 'Cinnamoroll' },
  hellokitty: { file: './imagenes/hellokitty.png', burst: 'hellokitty', name: 'Hello Kitty' },
  mymelody: { file: './imagenes/mymelody.png', burst: 'mymelody', name: 'My Melody' },
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No encontrado: ${src}`));
    img.src = src;
  });
}

/** ¿El PNG tiene fondo transparente? Mira las esquinas y los bordes. */
function hasTransparentEdges(img) {
  try {
    const s = 24;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, s, s);
    const d = g.getImageData(0, 0, s, s).data;
    let transparent = 0;
    let total = 0;
    for (let i = 0; i < s; i++) {
      for (const [x, y] of [[i, 0], [i, s - 1], [0, i], [s - 1, i]]) {
        total++;
        if (d[(y * s + x) * 4 + 3] < 24) transparent++;
      }
    }
    return transparent / total > 0.5;
  } catch (_) {
    return true;
  }
}

export function initCharacters({ fx, audio } = {}) {
  const slots = [...document.querySelectorAll('[data-character]')];
  const ready = [];

  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-awake');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.2 })
    : null;

  async function mount(slot) {
    const key = slot.dataset.character;
    const info = CHARACTERS[key];
    if (!info) return;
    let img;
    try {
      img = await loadImage(info.file);
    } catch (_) {
      slot.hidden = true; // todavía no está el PNG: sin huecos, sin íconos rotos
      return;
    }
    img.alt = '';
    img.draggable = false;
    const art = slot.querySelector('.character__art');
    art.replaceChildren(img);
    slot.classList.add(hasTransparentEdges(img) ? 'is-cutout' : 'is-opaque');
    slot.hidden = false;
    if (motion.reduced || !io) slot.classList.add('is-awake');
    else io.observe(slot);
    wire(slot, info, art);
    ready.push(key);
  }

  function wire(slot, info, art) {
    const btn = slot.querySelector('.character__btn');
    let busy = false;
    btn.addEventListener('click', () => {
      const r = art.getBoundingClientRect();
      if (fx) fx.burst(info.burst, r.left + r.width / 2, r.top + r.height * 0.4);
      if (audio) audio.cue(info.burst);
      if (motion.reduced || busy) return;
      busy = true;
      // rebote tierno: aplastar y estirar con resorte
      art.style.setProperty('--sx', '1.1');
      art.style.setProperty('--sy', '0.88');
      spring({
        from: 0, to: 1, stiffness: 260, damping: 11,
        onUpdate: (v) => {
          const k = 1 - v;
          art.style.setProperty('--sx', String(1 + 0.1 * k));
          art.style.setProperty('--sy', String(1 - 0.12 * k));
          art.style.setProperty('--hop', `${-14 * Math.sin(Math.min(1, v) * Math.PI)}px`);
        },
      }).then(() => {
        art.style.setProperty('--sx', '1');
        art.style.setProperty('--sy', '1');
        art.style.setProperty('--hop', '0px');
        busy = false;
      });
    });
  }

  // Se cargan en tiempo libre para no competir con la apertura del sobre.
  onIdle(() => slots.forEach(mount), 2000);
  return { get ready() { return ready.slice(); } };
}
