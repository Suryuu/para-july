/* =====================================================================
   fx-canvas.js · Capa de destellos por encima del texto.
   Ráfagas breves con física real (gravedad, arrastre, aleteo y giro 3D):
   pétalos del sello, nubecitas, pétalos rosa, margaritas y corazoncitos.
   Solo anima mientras hay partículas vivas.
   ===================================================================== */

import { TAU, ticker, fitCanvas, getDpr, motion, rand, pick, viewport } from './utils.js';
import { petalSprite, sparkleSprite, daisySprite, heartSprite, puffSprite } from './watercolor.js';

const RECIPES = {
  seal: [
    { count: 26, sprites: () => [petalSprite('#F2A7B5', 28, getDpr()), petalSprite('#F9CBB8', 28, getDpr()), petalSprite('#FBE3D8', 28, getDpr()), petalSprite('#F6BCC7', 28, getDpr())], speed: [170, 420], angle: [-165, -15], gravity: 300, drag: 1.5, life: [1.8, 2.8], size: [12, 20], spin: 3.2, flutter: 1 },
    { count: 10, sprites: () => [sparkleSprite('#F7E09B', 24, getDpr()), sparkleSprite('#FFF1CC', 24, getDpr())], speed: [80, 220], angle: [0, 360], gravity: 30, drag: 2.4, life: [0.8, 1.3], size: [9, 15], twinkle: true },
  ],
  cinnamoroll: [
    { count: 7, sprites: () => [puffSprite(46, getDpr(), '#BDDDF2')], speed: [40, 110], angle: [-160, -20], gravity: -26, drag: 1.4, life: [1.6, 2.4], size: [30, 46], grow: 0.35 },
    { count: 14, sprites: () => [sparkleSprite('#9CCBEB', 24, getDpr()), sparkleSprite('#BDDDF2', 24, getDpr()), sparkleSprite('#FFFFFF', 24, getDpr())], speed: [120, 280], angle: [0, 360], gravity: 50, drag: 2.2, life: [0.9, 1.5], size: [9, 16], twinkle: true },
  ],
  hellokitty: [
    { count: 18, sprites: () => [petalSprite('#F2A7B5', 28, getDpr()), petalSprite('#F6BCC7', 28, getDpr()), petalSprite('#E992A6', 28, getDpr())], speed: [140, 330], angle: [-160, -20], gravity: 260, drag: 1.6, life: [1.6, 2.5], size: [11, 18], spin: 3, flutter: 1 },
    { count: 10, sprites: () => [sparkleSprite('#F7E09B', 24, getDpr()), sparkleSprite('#F9CBB8', 24, getDpr())], speed: [90, 230], angle: [0, 360], gravity: 40, drag: 2.3, life: [0.8, 1.4], size: [9, 15], twinkle: true },
  ],
  mymelody: [
    { count: 13, sprites: () => [daisySprite(26, getDpr())], speed: [120, 300], angle: [-160, -20], gravity: 230, drag: 1.5, life: [1.7, 2.6], size: [12, 19], spin: 2.4 },
    { count: 9, sprites: () => [heartSprite('#F6BCC7', 26, getDpr()), heartSprite('#F9CBB8', 26, getDpr()), heartSprite('#DCD3EC', 26, getDpr())], speed: [50, 130], angle: [-130, -50], gravity: -55, drag: 1.2, life: [1.6, 2.4], size: [12, 18], sway: 1 },
  ],
  moment: [
    { count: 9, sprites: (c) => [sparkleSprite(c || '#F7E09B', 24, getDpr()), sparkleSprite('#FFF6DC', 24, getDpr())], speed: [60, 170], angle: [0, 360], gravity: -10, drag: 2.4, life: [0.8, 1.3], size: [8, 14], twinkle: true },
  ],
  plant: [
    { count: 7, sprites: () => [sparkleSprite('#F7E09B', 24, getDpr()), sparkleSprite('#C7DDC5', 24, getDpr())], speed: [40, 120], angle: [-170, -10], gravity: -20, drag: 2.2, life: [0.8, 1.3], size: [7, 12], twinkle: true },
  ],
  shimmer: [
    { count: 16, sprites: () => [sparkleSprite('#F7E09B', 24, getDpr()), sparkleSprite('#FFF1CC', 24, getDpr()), sparkleSprite('#F9CBB8', 24, getDpr())], speed: [30, 140], angle: [0, 360], gravity: -14, drag: 1.6, life: [1.2, 2.2], size: [9, 18], twinkle: true },
  ],
};

export function initFx(canvas) {
  if (!canvas || !canvas.getContext) return null;
  let ctx;
  let dpr = getDpr();
  let W = 0;
  let H = 0;
  const parts = [];
  let unsub = null;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = getDpr();
    ({ ctx } = fitCanvas(canvas, W, H, dpr));
  }

  function spawn(recipe, x, y, color) {
    const sprites = recipe.sprites(color);
    for (let i = 0; i < recipe.count; i++) {
      const ang = (rand(recipe.angle[0], recipe.angle[1]) * Math.PI) / 180;
      const sp = rand(recipe.speed[0], recipe.speed[1]);
      parts.push({
        x: x + rand(-6, 6),
        y: y + rand(-6, 6),
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        g: recipe.gravity,
        drag: recipe.drag,
        life: 0,
        dur: rand(recipe.life[0], recipe.life[1]),
        size: rand(recipe.size[0], recipe.size[1]),
        rot: rand(0, TAU),
        vrot: rand(-1, 1) * (recipe.spin || 0.6),
        flip: rand(0, TAU),
        vflip: recipe.flutter ? rand(4, 9) : 0,
        twinkle: Boolean(recipe.twinkle),
        sway: recipe.sway ? rand(0.6, 1.4) : 0,
        grow: recipe.grow || 0,
        phase: rand(0, TAU),
        sprite: pick(sprites),
      });
    }
  }

  function burst(kind, x, y, { color, scale = 1 } = {}) {
    if (motion.reduced) return;
    const recipes = RECIPES[kind];
    if (!recipes) return;
    recipes.forEach((r) => spawn(scale === 1 ? r : { ...r, count: Math.max(2, Math.round(r.count * scale)) }, x, y, color));
    if (parts.length > 220) parts.splice(0, parts.length - 220);
    if (!unsub) unsub = ticker.add(frame);
  }

  function frame(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      if (p.life >= p.dur) {
        parts.splice(i, 1);
        continue;
      }
      const k = p.life / p.dur;
      p.vy += p.g * dt;
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag;
      p.vy *= drag;
      if (p.vflip) p.vx += Math.sin(p.flip) * 40 * dt; // aleteo del pétalo
      if (p.sway) p.vx += Math.sin(p.life * 3 + p.phase) * 60 * p.sway * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.flip += p.vflip * dt;

      const fadeIn = Math.min(1, p.life / 0.12);
      const fadeOut = 1 - Math.pow(k, 2.2);
      let alpha = fadeIn * fadeOut;
      if (p.twinkle) alpha *= 0.65 + 0.35 * Math.sin(p.life * 16 + p.phase);
      const size = p.size * (1 + p.grow * k);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.vflip) ctx.scale(Math.max(0.2, Math.abs(Math.cos(p.flip))), 1);
      ctx.drawImage(p.sprite, -size / 2, -size / 2, size, size * (p.sprite.height / p.sprite.width));
      ctx.restore();
    }
    if (!parts.length && unsub) {
      ctx.clearRect(0, 0, W, H);
      unsub();
      unsub = null;
    }
  }

  resize();
  viewport.onResize(resize);
  return { burst };
}
