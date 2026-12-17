/* =====================================================================
   audio.js  -  sound effects and music, played from the files in audio/
   ---------------------------------------------------------------------
   All sounds are CC0 (public domain) recordings - see audio/CREDITS.txt.
   (Except the weather: thunder, rumbles, rain and wind are made by code
   from filtered noise - see "Weather sounds" at the end of this file.)

   - Sound effects are short: they're loaded into memory once and played
     with the Web Audio API, so many can overlap with no delay.
     (If the page was opened straight from a file, browsers block that
     loading, so we fall back to plain <audio> elements.)
   - Music is long: each biome's track streams from an <audio> element
     that loops, and only the track that's playing is downloaded.

   Browsers only allow sound after the player presses a key or taps,
   so Sound.init() is called on the first input (see main.js).
   ===================================================================== */

const SFX_FILES = {
  swing: 'sfx-swing', hit: 'sfx-hit', stomp: 'sfx-stomp', coin: 'sfx-coin', gem: 'sfx-gem',
  powerup: 'sfx-powerup', hatch: 'sfx-hatch', heal: 'sfx-heal', hurt: 'sfx-hurt', creak: 'sfx-creak',
  break: 'sfx-break', fire: 'sfx-fire', clang: 'sfx-clang', roar: 'sfx-roar', screech: 'sfx-screech',
  select: 'sfx-select', click: 'sfx-click', gameover: 'sfx-gameover', escape: 'sfx-escape',
};
// How loud each effect plays (0..1) - the files themselves are already evened out
const SFX_VOLUME = { swing: 0.6, coin: 0.5, gem: 0.7, roar: 0.9, screech: 0.6, hit: 0.7, creak: 0.5, click: 0.6 };
// One music track per biome, in the same order as BIOMES
const MUSIC_FILES = ['music-jungle', 'music-mountains', 'music-ocean', 'music-bridges', 'music-caves'];
const MUSIC_VOLUME = 0.55;
// The steady weather noises: white noise through a filter. volume = how loud at full strength.
const AMBIENCE = {
  rain: { filter: 'bandpass', freq: 3000, q: 0.45, volume: 0.2 },
  wind: { filter: 'bandpass', freq: 380, q: 1.1, volume: 0.5, sweep: 220 },   // sweep: the pitch wanders by this much (Hz), like gusts
};

const Sound = {
  ctx: null, master: null,
  buffers: {},        // name -> decoded AudioBuffer (Web Audio)
  elements: {},       // name -> <audio> fallback when files can't be loaded into Web Audio
  music: null,        // the <audio> element of the track playing now
  musicIndex: -1,
  muted: false,       // the player's own mute (M key / speaker button)

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.isSilent() ? 0 : 1;
      this.master.connect(this.ctx.destination);
    }
    this.loadEffects();
  },

  // Load every sound effect. Over http(s) they go into Web Audio; when the
  // page was opened from a file (fetch is blocked there) use <audio> instead.
  loadEffects() {
    for (const [name, file] of Object.entries(SFX_FILES)) {
      const url = 'audio/' + file + '.mp3';
      const fallback = () => { const a = new Audio(url); a.preload = 'auto'; this.elements[name] = a; };
      if (!this.ctx || location.protocol === 'file:') { fallback(); continue; }
      fetch(url)
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(data => new Promise((ok, no) => this.ctx.decodeAudioData(data, ok, no)))
        .then(buf => { this.buffers[name] = buf; })
        .catch(fallback);
    }
  },

  // ---------------- Muting ----------------
  // Other things can silence the game too (the portal's mute setting, a
  // video ad, a hidden tab). Each one adds a reason here; sound only plays
  // when there are no reasons.
  silencedBy: {},
  isSilent() { return this.muted || Object.values(this.silencedBy).some(Boolean); },
  silence(reason, on) { this.silencedBy[reason] = on; this.applyVolume(); },
  applyVolume() {
    const silent = this.isSilent();
    if (this.master) this.master.gain.setTargetAtTime(silent ? 0 : 1, this.ctx.currentTime, 0.02);
    if (this.music) {
      this.music.muted = silent;
      // Fully stop the music while silenced (a hidden tab, an ad), resume after
      if (silent) this.music.pause();
      else if (this.musicWanted) this.music.play().catch(() => {});
    }
  },
  toggleMute() {
    this.muted = !this.muted;
    this.applyVolume();
    if (!this.muted) this.play('click');
    return this.muted;
  },

  // ---------------- Effects ----------------
  play(name) {
    if (this.isSilent()) return;
    const vol = SFX_VOLUME[name] !== undefined ? SFX_VOLUME[name] : 0.8;
    const buf = this.buffers[name];
    if (buf && this.ctx) {
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.buffer = buf;
      src.connect(g); g.connect(this.master);
      src.start();
      return;
    }
    const el = this.elements[name];
    if (el) {
      // Clone so the same sound can overlap itself
      const a = el.cloneNode();
      a.volume = vol;
      a.play().catch(() => {});
    }
  },

  // ---------------- Music ----------------
  // Start the biome's track (each later loop plays a touch faster)
  setBiome(index, loop = 0) {
    const i = index % MUSIC_FILES.length;
    this.musicWanted = true;
    if (this.music && this.musicIndex === i) {
      this.music.playbackRate = 1 + Math.min(loop, 4) * 0.03;
      if (!this.isSilent() && this.music.paused) this.music.play().catch(() => {});
      return;
    }
    this.stopMusic();
    this.musicWanted = true;
    const a = new Audio('audio/' + MUSIC_FILES[i] + '.mp3');
    a.loop = true;
    a.volume = MUSIC_VOLUME;
    a.playbackRate = 1 + Math.min(loop, 4) * 0.03;
    a.muted = this.isSilent();
    this.music = a;
    this.musicIndex = i;
    if (!this.isSilent()) a.play().catch(() => {});
  },
  stopMusic() {
    this.musicWanted = false;
    if (this.music) { this.music.pause(); this.music = null; }
    this.musicIndex = -1;
  },

  // ---------------- Weather sounds (made by code, no files) ----------------
  // Three seconds of hiss ("white noise"). Filtering it gives rain, wind, thunder and rumbles.
  noise() {
    if (!this.noiseBuffer) {
      const n = this.ctx.sampleRate * 3;
      this.noiseBuffer = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  },
  // One burst of filtered noise. The filter slides from f0 to f1 (Hz) while the
  // loudness follows shape = [[seconds, loudness], ...] and ends at 0.
  noiseBurst(filter, f0, f1, shape, q = 0.7) {
    if (!this.ctx || this.isSilent()) return;
    const c = this.ctx, t0 = c.currentTime, end = shape[shape.length - 1][0];
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise(); src.loop = true;
    f.type = filter; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + end);
    g.gain.setValueAtTime(0, t0);
    for (const [t, v] of shape) g.gain.linearRampToValueAtTime(v, t0 + t);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0, Math.random() * 2); src.stop(t0 + end + 0.05);
  },
  // Thunder: a sharp crack, then a rumble that swells and rolls away
  thunder() {
    const swell = () => 0.6 + Math.random() * 0.8;
    this.noiseBurst('highpass', 2200, 1200, [[0.008, 0.15], [0.1, 0.02], [0.25, 0]]);
    this.noiseBurst('lowpass', 900, 240, [[0.03, 1.1], [0.3, 0.5], [0.7, swell()], [1.2, 0.4], [1.8, swell() * 0.6], [3.4, 0]]);
    this.noiseBurst('lowpass', 160, 70, [[0.1, 1.6], [1.5, 1.1], [3.6, 0]]);
  },
  // A deep rumble with a thump at the start: the volcano bursting, the cave shaking
  rumble() {
    this.noiseBurst('lowpass', 500, 120, [[0.02, 1.8], [0.35, 0.4], [0.6, 0]]);
    this.noiseBurst('lowpass', 220, 90, [[0.25, 2.4], [0.9, 1.5], [1.4, 2.1], [2.8, 0]]);
  },
  // A steady noise (see AMBIENCE) at a strength of 0..1. It fades in and out smoothly.
  loops: {},
  ambience(name, level) {
    if (!this.ctx) return;
    let L = this.loops[name];
    if (!L) {
      if (level < 0.01) return;
      const def = AMBIENCE[name], c = this.ctx;
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.noise(); src.loop = true;
      f.type = def.filter; f.frequency.value = def.freq; f.Q.value = def.q;
      if (def.sweep) {                                           // a slow wobble of the pitch
        const lfo = c.createOscillator(), amt = c.createGain();
        lfo.frequency.value = 0.13; amt.gain.value = def.sweep;
        lfo.connect(amt); amt.connect(f.frequency); lfo.start();
      }
      g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start();
      L = this.loops[name] = { gain: g, level: 0 };
    }
    if (Math.abs(level - L.level) < 0.02 && !(level === 0 && L.level > 0)) return;   // (only when it has really changed)
    L.level = level;
    L.gain.gain.setTargetAtTime(level * AMBIENCE[name].volume, this.ctx.currentTime, 0.3);
  },
};
