/* =====================================================================
   audio.js  -  sound effects and music, played from the files in audio/
   ---------------------------------------------------------------------
   All sounds are CC0 (public domain) recordings - see audio/CREDITS.txt.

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
};
