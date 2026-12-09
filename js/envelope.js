/* =====================================================================
   envelope.js · Acto 1: el ritual de apertura.
   Toque en el sello → halo cálido y pétalos con física → la solapa se
   abre con un resorte → la hoja emerge → la cámara entra en la carta.
   También puede volver a cerrarse ("Volver al sobre").
   ===================================================================== */

import { spring, wait, motion } from './utils.js';

export function initEnvelope({ scene, audio, fx, onOpenStart, onReveal, onOpened, onClosed }) {
  if (!scene) return null;
  const flap = scene.querySelector('#envelope-flap');
  const sheet = scene.querySelector('.envelope__sheet');
  const seal = scene.querySelector('#seal');
  let state = 'closed';

  const setFlap = (deg) => {
    flap.style.setProperty('--flap', `${deg.toFixed(2)}deg`);
    flap.classList.toggle('is-behind', deg > 90);
  };
  const setRise = (v) => sheet.style.setProperty('--rise', v.toFixed(4));

  async function open({ instant = false } = {}) {
    if (state !== 'closed') return;
    state = 'opening';
    scene.classList.add('is-opening');
    if (audio) {
      audio.unlock();
      audio.cue('seal');
      audio.startMusic({ delay: instant ? 0.4 : 1.4 });
    }
    if (onOpenStart) onOpenStart();

    if (instant || motion.reduced) {
      scene.classList.add('is-instant', 'is-revealing');
      setFlap(180);
      setRise(1);
      if (audio) audio.cue('reveal');
      await wait(motion.reduced ? 60 : 460);
      finish();
      return;
    }

    // 1 · El sello: halo cálido y pétalos que se desprenden
    seal.classList.add('is-pressed');
    const r = seal.getBoundingClientRect();
    if (fx) fx.burst('seal', r.left + r.width / 2, r.top + r.height / 2);
    await wait(240);

    // 2 · La solapa se abre con un resorte (papel firme: casi sin rebote)
    if (audio) audio.cue('flap');
    const flapDone = spring({ from: 0, to: 180, stiffness: 95, damping: 15, onUpdate: setFlap });
    await wait(560);

    // 3 · La hoja emerge despacio
    if (audio) audio.cue('rise');
    const riseDone = spring({ from: 0, to: 1, stiffness: 62, damping: 12.5, onUpdate: setRise });
    await Promise.all([flapDone, wait(1050)]);

    // 4 · Entramos en la carta
    scene.classList.add('is-revealing');
    if (audio) audio.cue('reveal');
    if (onReveal) onReveal();
    await Promise.race([riseDone, wait(400)]);
    await wait(760);
    finish();
  }

  function finish() {
    state = 'open';
    scene.classList.add('is-gone');
    scene.setAttribute('aria-hidden', 'true');
    if (onOpened) onOpened();
  }

  /** Cierra el sobre de nuevo para revivir la experiencia. */
  function close() {
    if (state !== 'open') return;
    state = 'closed';
    setFlap(0);
    setRise(0);
    seal.classList.remove('is-pressed');
    scene.classList.remove('is-opening', 'is-revealing', 'is-instant');
    scene.removeAttribute('aria-hidden');
    scene.style.opacity = '0';
    scene.classList.remove('is-gone');
    requestAnimationFrame(() => {
      scene.style.transition = 'opacity .9s ease';
      scene.style.opacity = '1';
      setTimeout(() => { scene.style.transition = ''; scene.style.opacity = ''; }, 950);
    });
    if (onClosed) onClosed();
    setTimeout(() => seal.focus({ preventScroll: true }), 300);
  }

  seal.addEventListener('click', () => open());

  return {
    open,
    close,
    get state() { return state; },
  };
}
