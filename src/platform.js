/* =====================================================================
   platform.js  -  talks to the game portal the game is running on
   ---------------------------------------------------------------------
   The game only ever calls this "Platform" object. It works with:
     - CrazyGames  (their SDK v3:   window.CrazyGames.SDK)
     - Playgama    (Playgama Bridge: window.bridge)
     - nothing     (opened locally / offline / ad blocker)
   Which one is used depends on which SDK script index.html loads; the
   packaging script (tools/package.ps1) builds one zip per portal.

   What the game reports:  gameplay start/stop, "ready", big moments
   What the portal controls: mute, pause, video ads, saving
   Every function is safe to call when there's no SDK: it does nothing,
   saving falls back to localStorage, and "ads" finish instantly.

   Docs: CrazyGames  https://docs.crazygames.com/sdk/intro/
         Playgama    https://wiki.playgama.com/playgama/bridge-sdk/api
   ===================================================================== */

const SAVE_KEYS = ['stoneAgeDashHigh', 'stoneAgeDashTutorial'];   // every key the game saves (Playgama wants them all read at start)

const Platform = {
  name: 'none',       // 'crazygames' | 'playgama' | 'none'
  ready: false,
  playing: false,     // have we told the portal that gameplay is running?
  adBusy: false,      // an ad has been requested and hasn't finished yet
  saved: {},          // Playgama: save data loaded at startup (its storage is async)
  language: 'en',

  async init() {
    let timer = null;
    try {
      const timeout = new Promise((_, no) => { timer = setTimeout(() => no(new Error('SDK start timed out')), 10000); });
      if (window.bridge && window.bridge.initialize) await Promise.race([this.initPlaygama(), timeout]);
      else if (window.CrazyGames && window.CrazyGames.SDK) await Promise.race([this.initCrazyGames(), timeout]);
    } catch (e) {
      console.warn('Game portal SDK not available:', e);
      this.name = 'none';
      this.ready = false;
    }
    clearTimeout(timer);   // no stray "timed out" error once the SDK has answered
    return this.ready;
  },

  async initCrazyGames() {
    await window.CrazyGames.SDK.init();
    this.sdk = window.CrazyGames.SDK;
    this.name = 'crazygames';
    this.ready = true;
    this.sdk.game.loadingStart();
    // CrazyGames' own mute setting takes priority over ours
    const apply = (s) => Sound.silence('portal', !!(s && s.muteAudio));
    apply(this.sdk.game.settings);
    this.sdk.game.addSettingsChangeListener(apply);
  },

  async initPlaygama() {
    const b = window.bridge;
    await b.initialize();
    this.sdk = b;
    this.name = 'playgama';
    this.ready = true;
    this.language = b.platform.language || 'en';     // the game is English-only for now
    // Mute when the portal says so (start muted if audio is off)
    Sound.silence('portal', b.platform.isAudioEnabled === false);
    b.platform.on(b.EVENT_NAME.AUDIO_STATE_CHANGED, (on) => Sound.silence('portal', !on));
    // Pause when the portal says so (tab hidden, ad opened...)
    b.platform.on(b.EVENT_NAME.PAUSE_STATE_CHANGED, (paused) => {
      Sound.silence('portalPause', paused);
      if (paused && Game.state === 'playing') Game.togglePause(true);
    });
    // Load all saved data in one call, as Playgama asks
    try {
      const data = await b.storage.get(SAVE_KEYS);
      SAVE_KEYS.forEach((k, i) => { if (data && data[i] !== null && data[i] !== undefined) this.saved[k] = String(data[i]); });
    } catch (e) { console.warn('Playgama storage read failed:', e); }
  },

  // Wrap every SDK call so a problem there can never crash the game
  call(fn) {
    if (!this.ready) return;
    try { fn(this.sdk); } catch (e) { console.warn('Portal SDK call failed:', e); }
  },

  // The title screen is up and playable
  loadingDone() {
    if (this.name === 'crazygames') this.call(s => s.game.loadingStop());
    if (this.name === 'playgama') this.call(s => s.platform.sendMessage('game_ready'));
  },

  // Gameplay events. The "playing" flag stops us sending the same event twice.
  gameplayStart() {
    if (this.playing) return;
    this.playing = true;
    if (this.name === 'crazygames') this.call(s => s.game.gameplayStart());
  },
  gameplayStop() {
    if (!this.playing) return;
    this.playing = false;
    if (this.name === 'crazygames') this.call(s => s.game.gameplayStop());
  },
  happytime() {
    if (this.name === 'crazygames') this.call(s => s.game.happytime());
  },

  // ---- Saving ----
  getItem(key) {
    if (this.name === 'crazygames') { try { return this.sdk.data.getItem(key); } catch (e) { return null; } }
    if (this.name === 'playgama') return this.saved[key] !== undefined ? this.saved[key] : null;
    try { return localStorage.getItem(key); } catch (e) { return null; }
  },
  setItem(key, value) {
    value = String(value);
    if (this.name === 'crazygames') { this.call(s => s.data.setItem(key, value)); return; }
    if (this.name === 'playgama') {
      this.saved[key] = value;
      this.call(s => s.storage.set([key], [value]).catch(e => console.warn('Playgama save failed:', e)));
      return;
    }
    try { localStorage.setItem(key, value); } catch (e) { /* storage blocked: ignore */ }
  },

  // ---- Video ad at a natural break (Game Over -> Retry) ----
  // done() is called when the ad is over - or straight away if there's no ad.
  // While an ad is requested the game blocks input (Platform.adBusy); sound
  // is muted only once the ad really starts.
  midgameAd(done) {
    if (!this.ready || this.adBusy) { done(); return; }
    this.adBusy = true;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      this.adBusy = false;
      Sound.silence('ad', false);
      if (this.offAd) { this.offAd(); this.offAd = null; }
      done();
    };
    try {
      if (this.name === 'crazygames') {
        this.sdk.ad.requestAd('midgame', {
          adStarted: () => Sound.silence('ad', true),
          adFinished: finish,
          adError: finish,           // no ad available, ad blocker, too soon... just carry on
        });
      } else if (this.name === 'playgama') {
        const b = this.sdk;
        let started = false;
        const onState = (state) => {
          if (state === 'loading' || state === 'opened') started = true;
          if (state === 'opened') Sound.silence('ad', true);
          if (state === 'closed' || state === 'failed') finish();
        };
        b.advertisement.on(b.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState);
        this.offAd = () => { try { b.advertisement.off(b.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState); } catch (e) { /* ignore */ } };
        b.advertisement.showInterstitial('game_over');   // placement from playgama-bridge-config.json
        // Bridge may decide not to show an ad at all (too soon): then nothing happens - carry on
        setTimeout(() => { if (!started) finish(); }, 1500);
        setTimeout(finish, 60000);   // safety net: never get stuck
      } else {
        finish();
      }
    } catch (e) {
      finish();
    }
  },
};
