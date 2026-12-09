/* =====================================================================
   postcard.js · La postal de recuerdo (Acto 6).
   Pinta en un lienzo oculto de 1080×1350 (formato ideal para celular):
   papel de acuarela, el amanecer pastel, los tulipanes exactos que July
   plantó, la fecha y la cita. La descarga como PNG y además la muestra en
   una vista previa (mantener presionado para guardar en iOS / WhatsApp).
   ===================================================================== */

import { TAU, mulberry32, makeCanvas, wait } from './utils.js';
import { wash, grainOver, smoothClosedPath } from './watercolor.js';
import { paintSunriseScene } from './sunrise-canvas.js';
import { paintMeadow, drawTulip, makeTulip } from './garden-canvas.js';

export const POSTCARD_SIZE = { width: 1080, height: 1350 };
const QUOTE = '“Este año también aprendí un poquito más de mí.”';
const DATE = '1 de octubre';

async function fontsReady() {
  if (!document.fonts || !document.fonts.load) return;
  const loads = Promise.all([
    document.fonts.load('600 64px "Caveat"'),
    document.fonts.load('italic 500 56px "Cormorant Garamond"'),
    document.fonts.load('600 24px "Nunito"'),
  ]).catch(() => {});
  await Promise.race([loads, wait(2500)]);
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  // equilibrar: evita una última línea huérfana muy corta
  if (lines.length === 2 && ctx.measureText(lines[1]).width < maxWidth * 0.45) {
    const all = text.split(' ');
    const mid = Math.ceil(all.length / 2);
    return [all.slice(0, mid).join(' '), all.slice(mid).join(' ')];
  }
  return lines;
}

function spacedText(ctx, text, cx, y, spacing) {
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let x = cx - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((c, i) => {
    ctx.fillText(c, x, y);
    x += widths[i] + spacing;
  });
  ctx.textAlign = 'center';
}

/** Pinta la escena ilustrada (cielo + pradera + tulipanes) dentro de un rectángulo. */
export function paintScenePanel(ctx, x, y, w, h, tulips, { radius = 40, p = 0.84, seed = 11 } = {}) {
  ctx.save();
  roundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  paintSunriseScene(ctx, x, y, w, h, { p, seed });
  const meadow = paintMeadow(w, h, { dpr: 1, seed: 21, sky: false });
  ctx.drawImage(meadow, x, y, w, h);
  const unit = h * 0.44;
  const ordered = [...tulips].sort((a, b) => a.y - b.y);
  for (const t of ordered) {
    const tulip = { ...makeTulip({ x: t.x, y: t.y, color: t.color, seed: t.seed, grown: true }), ...t, _sprite: null };
    drawTulip(ctx, tulip, { baseX: x + t.x * w, baseY: y + t.y * h, unit, growth: 1, sway: Math.sin(t.phase || 0) * 0.25, useCache: false });
  }
  grainOver(ctx, x, y, w, h, { alpha: 0.55 });
  ctx.restore();

  // borde de papel recortado
  ctx.save();
  roundedRect(ctx, x, y, w, h, radius);
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(255, 253, 249, .95)';
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(115, 96, 85, .22)';
  roundedRect(ctx, x - 6, y - 6, w + 12, h + 12, radius + 6);
  ctx.stroke();
  ctx.restore();
}

/** Dibuja la postal completa y devuelve el lienzo. */
export async function renderPostcard(tulips, { width = POSTCARD_SIZE.width, height = POSTCARD_SIZE.height } = {}) {
  await fontsReady();
  const c = makeCanvas(width, height);
  const ctx = c.getContext('2d');
  const rng = mulberry32(1001);

  // papel
  ctx.fillStyle = '#FAF6F0';
  ctx.fillRect(0, 0, width, height);
  wash(ctx, { x: width * 0.08, y: height * 0.95, r: 260, color: '#F9CBB8', alpha: 0.22, layers: 7, seed: 3, squash: 0.7 });
  wash(ctx, { x: width * 0.95, y: height * 0.78, r: 220, color: '#BDDDF2', alpha: 0.2, layers: 7, seed: 4, squash: 0.8 });
  wash(ctx, { x: width * 0.5, y: height * 0.02, r: 300, color: '#F7E09B', alpha: 0.12, layers: 6, seed: 5, squash: 0.4 });
  grainOver(ctx, 0, 0, width, height, { alpha: 1 });

  // ilustración con sombra suave
  const px = 72;
  const py = 72;
  const pw = width - px * 2;
  const ph = Math.round(height * 0.64);
  ctx.save();
  ctx.shadowColor = 'rgba(71, 56, 48, .18)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#FFFDF9';
  roundedRect(ctx, px, py, pw, ph, 40);
  ctx.fill();
  ctx.restore();
  paintScenePanel(ctx, px, py, pw, ph, tulips, { radius: 40 });

  // textos
  const cx = width / 2;
  let y = py + ph + 112;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // fecha con dos ramitas
  ctx.fillStyle = '#9E5468';
  ctx.font = '600 68px "Caveat", "Segoe Print", cursive';
  ctx.fillText(DATE, cx, y);
  const dateW = ctx.measureText(DATE).width;
  for (const side of [-1, 1]) {
    const sx = cx + side * (dateW / 2 + 70);
    ctx.save();
    ctx.translate(sx, y - 22);
    ctx.scale(side, 1);
    ctx.strokeStyle = '#86A589';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-44, 6);
    ctx.quadraticCurveTo(-10, -2, 30, 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(155, 184, 158, .85)';
    for (const [lx, ly, a] of [[-24, 2, -0.9], [-2, 0, 0.8], [16, 1, -0.7]]) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, -7, 4.5, 9, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#F2A7B5';
    ctx.beginPath();
    ctx.ellipse(36, 0, 7, 9, 0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // cita
  y += 84;
  ctx.fillStyle = '#473830';
  ctx.font = 'italic 500 58px "Cormorant Garamond", Garamond, Georgia, serif';
  const lines = wrapLines(ctx, QUOTE, width - 220);
  lines.forEach((line, i) => ctx.fillText(line, cx, y + i * 72));
  y += (lines.length - 1) * 72;

  // pie
  ctx.fillStyle = 'rgba(115, 96, 85, .85)';
  ctx.font = '600 24px "Nunito", "Segoe UI", sans-serif';
  spacedText(ctx, 'PARA JULY', cx, height - 70, 7);
  ctx.fillStyle = '#F2A7B5';
  ctx.beginPath();
  ctx.arc(cx - 118, height - 78, 4, 0, TAU);
  ctx.arc(cx + 118, height - 78, 4, 0, TAU);
  ctx.fill();

  // borde interior de papel
  ctx.save();
  ctx.strokeStyle = 'rgba(115, 96, 85, .14)';
  ctx.lineWidth = 2;
  const pts = [];
  const n = 120;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    let x;
    let yy;
    if (t < 0.25) { x = 28 + (width - 56) * (t / 0.25); yy = 28; }
    else if (t < 0.5) { x = width - 28; yy = 28 + (height - 56) * ((t - 0.25) / 0.25); }
    else if (t < 0.75) { x = width - 28 - (width - 56) * ((t - 0.5) / 0.25); yy = height - 28; }
    else { x = 28; yy = height - 28 - (height - 56) * ((t - 0.75) / 0.25); }
    pts.push([x + (rng() - 0.5) * 1.6, yy + (rng() - 0.5) * 1.6]);
  }
  smoothClosedPath(ctx, pts);
  ctx.stroke();
  ctx.restore();

  return c;
}

const canvasToBlob = (canvas, type = 'image/png', quality) =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), type, quality));

const blobToDataURL = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

/* ── Interfaz: botón, vista previa, descarga y compartir ─────────── */
export function initPostcard({ button, modal, garden, audio }) {
  if (!button || !modal || !garden) return null;
  const img = modal.querySelector('#postcard-img');
  const download = modal.querySelector('#postcard-download');
  const share = modal.querySelector('#postcard-share');
  const tip = modal.querySelector('#postcard-tip');
  const card = modal.querySelector('.modal__card');
  const label = button.querySelector('span');
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|; wv\)/i.test(ua);
  let url = null;
  let file = null;
  let lastFocus = null;

  async function create() {
    if (button.getAttribute('aria-busy') === 'true') return;
    button.setAttribute('aria-busy', 'true');
    const original = label.textContent;
    label.textContent = 'Pintando tu postal…';
    try {
      await wait(30);
      const canvas = await renderPostcard(garden.getTulips());
      const blob = await canvasToBlob(canvas);
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      const name = 'postal-july-1-de-octubre.png';
      file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      img.src = await blobToDataURL(blob);
      download.href = url;
      download.download = name;

      const canShare = Boolean(file && navigator.canShare && navigator.canShare({ files: [file] }));
      share.hidden = !canShare;

      let autoDownloaded = false;
      if (!isIOS && !inApp) {
        try {
          download.click();
          autoDownloaded = true;
        } catch (_) { /* el navegador puede impedirlo: queda la vista previa */ }
      }
      tip.textContent = isIOS || inApp
        ? 'Mantén presionada la imagen y elige «Guardar en Fotos» (o usa Compartir).'
        : autoDownloaded
          ? 'La postal se descargó. Si no la ves, mantén presionada la imagen (o clic derecho) para guardarla.'
          : 'Mantén presionada la imagen para guardarla en tu galería.';
      open();
      if (audio) audio.cue('postcard');
    } catch (err) {
      console.error('[July] No se pudo crear la postal:', err);
      label.textContent = 'Inténtalo de nuevo, por favor';
      await wait(1800);
    } finally {
      label.textContent = original;
      button.removeAttribute('aria-busy');
    }
  }

  function open() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.documentElement.classList.add('is-modal-open');
    garden.pause(true);
    requestAnimationFrame(() => card.focus({ preventScroll: true }));
  }

  function close() {
    modal.hidden = true;
    document.documentElement.classList.remove('is-modal-open');
    garden.pause(false);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  button.addEventListener('click', create);
  modal.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', close));
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = [...modal.querySelectorAll('a[href], button:not([hidden])')].filter((el) => !el.hidden && el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === card)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  share.addEventListener('click', async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: 'Postal · 1 de octubre' });
    } catch (_) { /* cancelado */ }
  });

  return { create, close };
}
