/* =====================================================================
   audio-engine.js · Sonido artesanal con Web Audio.
   - Sintetizador procedural (kalimba, cajita de música, piano de fieltro)
     con envolvente suave, filtro cálido, eco y reverberación generada.
   - Música opcional: si existe musica.mp3 junto a index.html, entra
     con un fundido suave al abrir el sobre.
   - Un único interruptor de sonido, recordado entre visitas.
   ===================================================================== */

const MUSIC_CANDIDATES = ['./musica.mp3'];
const PREF_KEY = 'july-v2-sound';
const MUSIC_LEVEL = 0.5;

const NOTE_INDEX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
export function noteToFreq(note) {
  if (typeof note === 'number') return note;
  const m = /^([A-G]#?)(-?\d)$/.exec(note);
  if (!m) return 440;
  const semis = NOTE_INDEX[m[1]] + (Number(m[2]) + 1) * 12;
  return 440 * Math.pow(2, (semis - 69) / 12);
}

/** Acorde cálido pentatónico (Sol mayor 6/9) para los cinco momentos. */
export const MOMENT_NOTES = ['G4', 'B4', 'D5', 'E5', 'G5'];
const GARDEN_SCALE = ['G4', 'A4', 'B4', 'D5', 'E5', 'G5', 'A5', 'B5', 'D6'];

function readPref() {
  try {
    return localStorage.getItem(PREF_KEY) !== 'off';
  } catch (_) {
    return true;
  }
}

function writePref(on) {
  try {
    localStorage.setItem(PREF_KEY, on ? 'on' : 'off');
  } catch (_) { /* modo privado: no pasa nada */ }
}

/** Respuesta al impulso: ruido estéreo que se apaga con una curva suave. */
function makeImpulse(ctx, seconds = 2.6, decay = 2.6) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const white = Math.random() * 2 - 1;
      last = last * 0.55 + white * 0.45; // ligeramente filtrado: reverberación cálida
      data[i] = last * Math.pow(1 - t, decay) * (i < rate * 0.012 ? i / (rate * 0.012) : 1);
    }
  }
  return buf;
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = readPref();
    this.listeners = new Set();
    this.music = { el: null, src: null, available: null, playing: false, wanted: false, gain: null, node: null };
    this.noiseBuffer = null;
    this.gardenStep = 0;
  }

  /* ── Estado y suscriptores ──────────────────────────────────────── */
  on(fn) {
    this.listeners.add(fn);
    fn(this.state());
    return () => this.listeners.delete(fn);
  }

  state() {
    return { enabled: this.enabled, musicAvailable: this.music.available === true, musicPlaying: this.music.playing };
  }

  emit() {
    const s = this.state();
    this.listeners.forEach((fn) => fn(s));
  }

  init() {
    this.detectMusic();
    document.addEventListener('visibilitychange', () => this.onVisibility());
    window.addEventListener('pagehide', () => this.pauseMusicElement());
  }

  async detectMusic() {
    for (const src of MUSIC_CANDIDATES) {
      try {
        const res = await fetch(src, { method: 'HEAD', cache: 'no-cache' });
        const type = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && (type.startsWith('audio') || type.includes('octet') || type === '' || type.includes('mpeg'))) {
          this.music.src = src;
          this.music.available = true;
          this.emit();
          return;
        }
      } catch (_) { /* sin red o sin archivo */ }
    }
    this.music.available = false;
    this.emit();
  }

  /* ── Grafo de audio (se crea en el primer gesto) ───────────────── */
  unlock() {
    if (!this.ctx) this.build();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return Boolean(this.ctx);
  }

  build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.9 : 0;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 24;
    comp.ratio.value = 3;
    comp.attack.value = 0.012;
    comp.release.value = 0.3;

    this.bus = ctx.createGain();
    this.bus.gain.value = 0.6;

    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 5200;
    warm.Q.value = 0.4;

    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.34;

    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.32;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.22;
    const delayTone = ctx.createBiquadFilter();
    delayTone.type = 'lowpass';
    delayTone.frequency.value = 2300;
    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.14;

    this.bus.connect(warm);
    warm.connect(comp);
    warm.connect(reverb);
    reverb.connect(wet);
    wet.connect(comp);
    warm.connect(delay);
    delay.connect(delayTone);
    delayTone.connect(feedback);
    feedback.connect(delay);
    delayTone.connect(delayWet);
    delayWet.connect(comp);
    comp.connect(this.master);
    this.master.connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 0.6);
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
  }

  get ready() {
    return Boolean(this.ctx && this.enabled && this.ctx.state !== 'closed');
  }

  /* ── Voces ──────────────────────────────────────────────────────── */
  output(pan = 0) {
    const ctx = this.ctx;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.bus);
      return p;
    }
    return this.bus;
  }

  partial(freq, type, peak, attack, decay, when, dest) {
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + attack + decay + 0.05);
  }

  /** Kalimba: fundamental redonda, octava suave y un "tin" inarmónico breve. */
  kalimba(note, { when = 0, gain = 0.2, pan = 0, decay = 2.1 } = {}) {
    if (!this.ready) return;
    const f = noteToFreq(note);
    const out = this.output(pan);
    this.partial(f, 'sine', gain, 0.004, decay, when, out);
    this.partial(f * 2, 'sine', gain * 0.16, 0.004, decay * 0.35, when, out);
    this.partial(f * 5.43, 'triangle', gain * 0.05, 0.002, 0.14, when, out);
  }

  /** Cajita de música: parciales de campana, brillo largo. */
  bell(note, { when = 0, gain = 0.14, pan = 0, decay = 2.8 } = {}) {
    if (!this.ready) return;
    const f = noteToFreq(note);
    const out = this.output(pan);
    this.partial(f, 'sine', gain, 0.003, decay, when, out);
    this.partial(f * 2.76, 'sine', gain * 0.22, 0.003, decay * 0.45, when, out);
    this.partial(f * 5.4, 'sine', gain * 0.07, 0.002, decay * 0.18, when, out);
  }

  /** Piano de fieltro: triangular filtrada, ataque aterciopelado. */
  felt(note, { when = 0, gain = 0.2, pan = 0, decay = 1.7 } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const f = noteToFreq(note);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(3200, f * 4);
    filter.Q.value = 0.6;
    filter.connect(this.output(pan));
    this.partial(f, 'triangle', gain, 0.012, decay, when, filter);
    this.partial(f * 2, 'sine', gain * 0.22, 0.012, decay * 0.5, when, filter);
    this.partial(f * 0.5, 'sine', gain * 0.12, 0.02, decay * 0.7, when, filter);
  }

  /** Pajarito lejano: dos silbidos muy breves. */
  chirp({ when = 0, gain = 0.035, pan = 0 } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const out = this.output(pan);
    for (let i = 0; i < 2; i++) {
      const t = ctx.currentTime + when + i * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2700 + Math.random() * 300, t);
      osc.frequency.exponentialRampToValueAtTime(4100 + Math.random() * 400, t + 0.06);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  /** Papel: un susurro de ruido filtrado (abrir el sobre). */
  rustle({ when = 0, gain = 0.07, duration = 0.45 } = {}) {
    if (!this.ready || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(1800, t);
    band.frequency.linearRampToValueAtTime(3600, t + duration);
    band.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.04);
    g.gain.linearRampToValueAtTime(gain * 0.4, t + duration * 0.5);
    g.gain.linearRampToValueAtTime(gain * 0.7, t + duration * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(band);
    band.connect(g);
    g.connect(this.bus);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  /* ── Momentos sonoros ──────────────────────────────────────────── */
  cue(name, opts = {}) {
    if (!this.ready) return;
    switch (name) {
      case 'seal':
        this.rustle({ gain: 0.06, duration: 0.5 });
        this.kalimba('G4', { gain: 0.2 });
        break;
      case 'flap':
        this.rustle({ gain: 0.045, duration: 0.6 });
        this.kalimba('B4', { gain: 0.16, pan: -0.2 });
        break;
      case 'rise':
        this.kalimba('D5', { gain: 0.16, pan: 0.2 });
        break;
      case 'reveal':
        this.bell('G5', { gain: 0.12 });
        this.kalimba('D6', { when: 0.18, gain: 0.07, pan: 0.3 });
        this.kalimba('G6', { when: 0.36, gain: 0.05, pan: -0.3 });
        break;
      case 'moment': {
        const i = opts.index || 0;
        this.kalimba(MOMENT_NOTES[i % MOMENT_NOTES.length], { gain: 0.2, pan: -0.5 + i * 0.25 });
        this.bell(MOMENT_NOTES[i % MOMENT_NOTES.length].replace(/\d/, (d) => String(Number(d) + 1)), { when: 0.02, gain: 0.03 });
        break;
      }
      case 'all-moments':
        MOMENT_NOTES.forEach((n, i) => this.kalimba(n, { when: 0.35 + i * 0.09, gain: 0.11, pan: -0.5 + i * 0.25, decay: 3 }));
        this.bell('D6', { when: 0.9, gain: 0.07, decay: 3.4 });
        break;
      case 'plant': {
        const note = GARDEN_SCALE[(this.gardenStep++ * 3 + Math.floor(Math.random() * 2)) % GARDEN_SCALE.length];
        this.felt(note, { gain: 0.2, pan: (opts.pan || 0) * 0.6 });
        break;
      }
      case 'bloom':
        this.bell(GARDEN_SCALE[(this.gardenStep + 4) % GARDEN_SCALE.length].replace(/\d/, (d) => String(Number(d) + 1)), { gain: 0.05, pan: (opts.pan || 0) * 0.6 });
        break;
      case 'cinnamoroll':
        this.bell('D6', { gain: 0.08, pan: -0.2 });
        this.bell('A6', { when: 0.12, gain: 0.05, pan: 0.2 });
        this.kalimba('D5', { when: 0.02, gain: 0.1 });
        break;
      case 'hellokitty':
        this.kalimba('E5', { gain: 0.16 });
        this.kalimba('G5', { when: 0.14, gain: 0.14 });
        this.bell('B5', { when: 0.28, gain: 0.05 });
        break;
      case 'mymelody':
        this.kalimba('G5', { gain: 0.15 });
        this.kalimba('E5', { when: 0.15, gain: 0.13 });
        this.kalimba('D5', { when: 0.3, gain: 0.13 });
        this.bell('G5', { when: 0.48, gain: 0.05 });
        break;
      case 'birds':
        this.chirp({ pan: opts.pan || 0 });
        this.chirp({ when: 0.32, gain: 0.025, pan: (opts.pan || 0) + 0.2 });
        break;
      case 'shimmer':
        ['D6', 'E6', 'G6', 'B6'].forEach((n, i) => this.bell(n, { when: i * 0.07, gain: 0.035, pan: -0.3 + i * 0.2, decay: 2 }));
        break;
      case 'postcard':
        ['G4', 'D5', 'G5', 'B5'].forEach((n, i) => this.kalimba(n, { when: i * 0.12, gain: 0.13 }));
        break;
      case 'close':
        ['G5', 'D5', 'B4', 'G4'].forEach((n, i) => this.kalimba(n, { when: i * 0.13, gain: 0.12 }));
        break;
      case 'sign':
        this.bell('B5', { gain: 0.05, decay: 3 });
        break;
      default:
        break;
    }
  }

  /* ── Música opcional ───────────────────────────────────────────── */
  ensureMusicElement() {
    if (this.music.el || !this.music.src) return this.music.el;
    const el = new Audio();
    el.src = this.music.src;
    el.loop = true;
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.addEventListener('playing', () => { this.music.playing = true; this.emit(); });
    el.addEventListener('pause', () => { this.music.playing = false; this.emit(); });
    el.addEventListener('error', () => {
      this.music.available = false;
      this.music.playing = false;
      this.emit();
    });
    this.music.el = el;
    if (this.ctx && this.ctx.createMediaElementSource) {
      try {
        this.music.node = this.ctx.createMediaElementSource(el);
        this.music.gain = this.ctx.createGain();
        this.music.gain.gain.value = 0;
        this.music.node.connect(this.music.gain);
        this.music.gain.connect(this.master);
      } catch (_) {
        this.music.node = null;
      }
    }
    return el;
  }

  /** Se llama dentro del gesto (toque del sello): arranca en silencio y sube despacio. */
  startMusic({ delay = 1.2, fade = 3.5 } = {}) {
    if (this.music.available !== true || !this.enabled) return;
    this.unlock();
    const el = this.ensureMusicElement();
    if (!el) return;
    this.music.wanted = true;
    this.setMusicLevel(0, 0);
    el.play().then(() => this.setMusicLevel(MUSIC_LEVEL, fade, delay)).catch(() => {
      this.music.wanted = false;
      this.emit();
    });
  }

  setMusicLevel(level, seconds = 0.6, delay = 0) {
    const el = this.music.el;
    if (!el) return;
    if (this.music.gain && this.ctx) {
      const p = this.music.gain.gain;
      const t = this.ctx.currentTime + delay;
      p.cancelScheduledValues(this.ctx.currentTime);
      p.setValueAtTime(p.value, this.ctx.currentTime);
      p.setValueAtTime(p.value, t);
      p.linearRampToValueAtTime(level, t + Math.max(0.01, seconds));
    } else {
      // Respaldo sin Web Audio (el volumen puede estar fijo en iOS).
      try { el.volume = Math.min(1, level * 1.2); } catch (_) { /* iOS */ }
    }
  }

  toggleMusic() {
    if (this.music.available !== true) return;
    this.unlock();
    const el = this.ensureMusicElement();
    if (!el) return;
    if (!el.paused) {
      this.music.wanted = false;
      this.setMusicLevel(0, 0.6);
      setTimeout(() => { if (!this.music.wanted) el.pause(); }, 650);
      return;
    }
    if (!this.enabled) this.setEnabled(true);
    this.music.wanted = true;
    this.setMusicLevel(0, 0);
    el.play().then(() => this.setMusicLevel(MUSIC_LEVEL, 1.6)).catch(() => {});
  }

  pauseMusicElement() {
    if (this.music.el && !this.music.el.paused) this.music.el.pause();
  }

  /* ── Interruptor general ───────────────────────────────────────── */
  setEnabled(on) {
    this.enabled = on;
    writePref(on);
    if (on) this.unlock();
    if (this.ctx && this.master) {
      const p = this.master.gain;
      const now = this.ctx.currentTime;
      p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      p.linearRampToValueAtTime(on ? 0.9 : 0, now + 0.35);
    }
    const el = this.music.el;
    if (el) {
      if (!on && !el.paused) {
        setTimeout(() => { if (!this.enabled) el.pause(); }, 400);
      } else if (on && this.music.wanted && el.paused) {
        el.play().then(() => this.setMusicLevel(MUSIC_LEVEL, 1.4)).catch(() => {});
      }
    }
    this.emit();
  }

  toggle() {
    this.setEnabled(!this.enabled);
  }

  onVisibility() {
    if (!this.ctx) return;
    if (document.hidden) {
      this.ctx.suspend().catch(() => {});
      this.pauseMusicElement();
    } else {
      this.ctx.resume().catch(() => {});
      const el = this.music.el;
      if (el && this.music.wanted && this.enabled && el.paused) {
        this.setMusicLevel(0, 0);
        el.play().then(() => this.setMusicLevel(MUSIC_LEVEL, 2)).catch(() => {});
      }
    }
  }
}

export const audio = new AudioEngine();
