/* =====================================================================
   audio.js  -  chiptune sound effects and tribal drum music
   ---------------------------------------------------------------------
   Everything is made with Web Audio oscillators and a noise buffer,
   so there are no sound files. Browsers only allow audio after the
   player presses a key or taps, so Sound.init() is called on the first
   input (see main.js).
   ===================================================================== */

const Sound = {
  ctx: null, master: null, sfxBus: null, musicBus: null, noiseBuf: null,
  muted: false,
  music: { pattern: null, step: 0, nextTime: 0, biome: -1, loop: 0 },

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;                          // very old browser: play silently
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.isSilent() ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 0.8; this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0.32; this.musicBus.connect(this.master);
    // One second of white noise, reused for drums, whooshes and roars
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // The music scheduler looks a little ahead and queues notes on time
    setInterval(() => this.schedule(), 25);
  },

  // Other things can silence the game too (CrazyGames' mute setting, a video ad).
  // Each one adds a reason here; sound only plays when there are no reasons.
  silencedBy: {},
  isSilent() { return this.muted || Object.values(this.silencedBy).some(Boolean); },
  silence(reason, on) { this.silencedBy[reason] = on; this.applyVolume(); },
  applyVolume() {
    if (this.master) this.master.gain.setTargetAtTime(this.isSilent() ? 0 : 0.5, this.ctx.currentTime, 0.02);
  },

  toggleMute() {
    this.muted = !this.muted;
    this.applyVolume();
    return this.muted;
  },

  // A single oscillator note with a quick envelope.
  // f -> f2 slides the pitch (great for jumps and lasers).
  tone({ f = 440, f2 = null, dur = 0.1, type = 'square', vol = 0.2, delay = 0, bus = null, attack = 0.005 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  },

  // A burst of filtered noise.
  noise({ dur = 0.1, vol = 0.2, filter = 'lowpass', freq = 1000, f2 = null, q = 1, delay = 0, bus = null }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const fl = this.ctx.createBiquadFilter();
    fl.type = filter; fl.Q.value = q;
    fl.frequency.setValueAtTime(freq, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(bus || this.sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  },

  play(name) {
    if (!this.ctx || this.isSilent()) return;
    const fx = SFX[name];
    if (fx) fx(this);
  },

  // ---------------- MUSIC ----------------
  setBiome(index, loop = 0) {
    this.music.biome = index;
    this.music.loop = loop;
    this.music.pattern = MUSIC[index % MUSIC.length];
    if (this.ctx) this.music.nextTime = Math.max(this.music.nextTime, this.ctx.currentTime + 0.05);
  },
  stopMusic() { this.music.pattern = null; },

  schedule() {
    const m = this.music;
    if (!this.ctx || !m.pattern) return;
    const p = m.pattern;
    const stepLen = 60 / (p.bpm * (1 + m.loop * 0.05)) / 4;     // one 16th note
    if (m.nextTime < this.ctx.currentTime - 0.2) m.nextTime = this.ctx.currentTime + 0.05;
    while (m.nextTime < this.ctx.currentTime + 0.12) {
      this.playStep(p, m.step, m.nextTime - this.ctx.currentTime);
      m.nextTime += stepLen;
      m.step = (m.step + 1) % 32;
    }
  },

  playStep(p, step, delay) {
    const bus = this.musicBus;
    const s16 = step % 16;
    if (p.kick[s16] === 'x') this.tone({ f: 140, f2: 40, dur: 0.18, type: 'sine', vol: 0.9, delay, bus });
    if (p.tom[s16] === 'x') this.tone({ f: p.tomPitch, f2: p.tomPitch * 0.55, dur: 0.16, type: 'triangle', vol: 0.55, delay, bus });
    if (p.tom[s16] === 'o') this.tone({ f: p.tomPitch * 1.5, f2: p.tomPitch * 0.8, dur: 0.12, type: 'triangle', vol: 0.45, delay, bus });
    if (p.shaker[s16] === 'x') this.noise({ dur: 0.04, vol: 0.12, filter: 'highpass', freq: 6000, delay, bus });
    if (p.clack && p.clack[s16] === 'x') this.tone({ f: 1250, dur: 0.03, type: 'square', vol: 0.08, delay, bus });
    const n = p.bass[step];
    if (n) {
      const f = 440 * Math.pow(2, (n - 69) / 12);
      this.tone({ f, dur: p.bassLen || 0.14, type: p.bassType || 'square', vol: 0.16, delay, bus });
      this.tone({ f: f / 2, dur: (p.bassLen || 0.14) * 1.2, type: 'triangle', vol: 0.3, delay, bus });
    }
    if (p.lead && p.lead[step]) {
      const f = 440 * Math.pow(2, (p.lead[step] - 69) / 12);
      this.tone({ f, dur: 0.12, type: 'square', vol: 0.05, delay, bus });
      if (p.echo) this.tone({ f, dur: 0.1, type: 'square', vol: 0.02, delay: delay + 0.18, bus });
    }
  },
};

// ---------------------------------------------------------------------
// Sound effects. Each one is a tiny recipe of tones and noise.
// ---------------------------------------------------------------------
const SFX = {
  jump: (s) => s.tone({ f: 260, f2: 620, dur: 0.13, type: 'square', vol: 0.16 }),
  doubleJump: (s) => { s.tone({ f: 500, f2: 1000, dur: 0.12, vol: 0.14 }); s.tone({ f: 750, f2: 1400, dur: 0.1, vol: 0.08, delay: 0.05 }); },
  land: (s) => s.noise({ dur: 0.06, vol: 0.12, freq: 400 }),
  swing: (s) => { s.noise({ dur: 0.14, vol: 0.22, filter: 'bandpass', freq: 1800, f2: 400, q: 2 }); },
  hit: (s) => { s.tone({ f: 220, f2: 70, dur: 0.14, vol: 0.22 }); s.noise({ dur: 0.1, vol: 0.25, freq: 2500 }); },
  stomp: (s) => s.tone({ f: 420, f2: 140, dur: 0.12, vol: 0.2 }),
  clang: (s) => { s.tone({ f: 1400, dur: 0.08, vol: 0.12 }); s.tone({ f: 2100, dur: 0.06, vol: 0.08, delay: 0.02 }); },
  coin: (s) => { s.tone({ f: 988, dur: 0.06, vol: 0.12 }); s.tone({ f: 1319, dur: 0.16, vol: 0.12, delay: 0.06 }); },
  gem: (s) => [784, 988, 1175, 1568, 1976].forEach((f, i) => s.tone({ f, dur: 0.12, vol: 0.12, delay: i * 0.06 })),
  powerup: (s) => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => s.tone({ f, dur: 0.1, type: 'triangle', vol: 0.25, delay: i * 0.055 })),
  hatch: (s) => { s.noise({ dur: 0.08, vol: 0.3, freq: 3000 }); s.noise({ dur: 0.08, vol: 0.3, freq: 3000, delay: 0.12 }); SFX.powerup(s); },
  heal: (s) => [392, 523, 659, 784].forEach((f, i) => s.tone({ f, dur: 0.14, type: 'triangle', vol: 0.25, delay: i * 0.07 })),
  hurt: (s) => { s.tone({ f: 440, f2: 90, dur: 0.32, type: 'sawtooth', vol: 0.18 }); s.noise({ dur: 0.2, vol: 0.2, freq: 900 }); },
  creak: (s) => { s.tone({ f: 130, f2: 95, dur: 0.25, type: 'triangle', vol: 0.12 }); s.noise({ dur: 0.18, vol: 0.06, filter: 'bandpass', freq: 600, q: 6 }); },
  break: (s) => { s.noise({ dur: 0.25, vol: 0.3, freq: 1600, f2: 300 }); s.tone({ f: 160, f2: 50, dur: 0.18, vol: 0.18 }); },
  fire: (s) => { s.noise({ dur: 0.18, vol: 0.18, filter: 'highpass', freq: 2000 }); s.tone({ f: 220, f2: 660, dur: 0.12, type: 'sawtooth', vol: 0.08 }); },
  splash: (s) => s.noise({ dur: 0.45, vol: 0.35, filter: 'bandpass', freq: 1200, f2: 250, q: 1.5 }),
  slide: (s) => s.noise({ dur: 0.18, vol: 0.12, freq: 700, f2: 200 }),
  // Red grabber's screech: a wobbly high slide
  screech: (s) => { s.tone({ f: 1400, f2: 700, dur: 0.35, type: 'sawtooth', vol: 0.08 }); s.tone({ f: 1800, f2: 900, dur: 0.3, type: 'square', vol: 0.05, delay: 0.04 }); },
  swish: (s) => s.noise({ dur: 0.09, vol: 0.1, filter: 'bandpass', freq: 900, f2: 2400, q: 3 }),
  select: (s) => { s.tone({ f: 660, dur: 0.06, vol: 0.14 }); s.tone({ f: 990, dur: 0.1, vol: 0.14, delay: 0.06 }); },
  // T-Rex roar: a noise burst plus a low pitch sweep
  roar: (s) => {
    s.noise({ dur: 1.2, vol: 0.5, freq: 900, f2: 160, q: 2 });
    s.tone({ f: 150, f2: 45, dur: 1.2, type: 'sawtooth', vol: 0.28, attack: 0.05 });
    s.tone({ f: 75, f2: 38, dur: 1.1, type: 'square', vol: 0.18, attack: 0.05 });
  },
  gameover: (s) => {
    [523, 440, 349, 262].forEach((f, i) => s.tone({ f, dur: 0.24, type: 'triangle', vol: 0.3, delay: i * 0.22 }));
    s.tone({ f: 131, f2: 65, dur: 0.8, type: 'square', vol: 0.12, delay: 0.88 });
  },
  escape: (s) => [523, 659, 784, 659, 784, 1047].forEach((f, i) => s.tone({ f, dur: 0.13, vol: 0.14, delay: i * 0.09 })),
};

// ---------------------------------------------------------------------
// MUSIC: one tribal drum + bass loop per biome (same order as BIOMES).
//   kick/tom/shaker/clack: 16 steps, 'x' = hit ('o' = high tom)
//   bass/lead: 32 steps of MIDI note numbers (0 = rest)
// ---------------------------------------------------------------------
const MUSIC = [
  { // Jungle: bouncy A minor pentatonic
    bpm: 112, tomPitch: 180,
    kick:   "x.....x...x.....", tom: "..x..o..x..x.o..", shaker: "x.xxx.xxx.xxx.xx", clack: "....x.......x...",
    bass: [45,0,45,0, 48,0,50,0, 45,0,45,52, 0,50,48,0, 45,0,45,0, 55,0,52,0, 50,0,48,0, 45,0,0,0],
    lead: [0,0,0,0, 0,0,0,0, 69,0,72,0, 74,0,0,0, 0,0,0,0, 0,0,0,0, 76,0,74,0, 72,0,69,0],
  },
  { // Mountains: slow and heavy D minor
    bpm: 98, tomPitch: 120, bassType: 'triangle', bassLen: 0.22,
    kick:   "x.......x..x....", tom: "....x..o....x.oo", shaker: "..x...x...x...x.",
    bass: [38,0,0,38, 0,0,45,0, 43,0,0,41, 0,0,38,0, 38,0,0,38, 0,0,48,0, 45,0,43,0, 41,0,0,0],
  },
  { // Ocean coast: swaying G pentatonic
    bpm: 104, tomPitch: 200,
    kick:   "x.....x.x.......", tom: "...o..x....o..x.", shaker: "x..x..x.x..x..x.", clack: "......x.......x.",
    bass: [43,0,0,47, 0,0,50,0, 52,0,0,50, 0,47,0,0, 43,0,0,47, 0,0,50,0, 45,0,0,47, 0,0,0,0],
    lead: [0,0,0,0, 79,0,0,0, 0,0,0,0, 74,0,76,0, 0,0,0,0, 79,0,0,0, 81,0,79,0, 76,0,0,0],
  },
  { // Rope bridges: tense driving E minor
    bpm: 126, tomPitch: 160,
    kick:   "x...x...x...x.x.", tom: "..o...o...o..oo.", shaker: "xxxxxxxxxxxxxxxx",
    bass: [40,0,40,0, 40,0,43,0, 40,0,40,0, 45,0,43,0, 40,0,40,0, 40,0,47,0, 45,0,43,0, 42,0,43,0],
  },
  { // Crystal caves: sparse and echoing
    bpm: 84, tomPitch: 100, bassType: 'triangle', bassLen: 0.3, echo: true,
    kick:   "x...........x...", tom: "......x.......o.", shaker: "....x.......x...",
    bass: [36,0,0,0, 0,0,39,0, 0,0,0,0, 43,0,0,0, 36,0,0,0, 0,0,46,0, 0,0,43,0, 0,0,39,0],
    lead: [0,0,84,0, 0,0,0,0, 87,0,0,0, 0,0,0,0, 0,0,91,0, 0,0,0,0, 89,0,87,0, 0,0,0,0],
  },
];
