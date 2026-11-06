/* =====================================================================
   crazygames.js  -  CrazyGames SDK integration (v3)
   ---------------------------------------------------------------------
   All the game talks to is this small "CG" object. Every function is
   safe to call even when the SDK isn't there (the file opened locally,
   no internet, an ad blocker...): then it simply does nothing, saving
   falls back to the browser's localStorage, and "ads" finish instantly.

   What the game reports to CrazyGames:
     gameplayStart / gameplayStop  - when flying starts and stops
     loadingStart / loadingStop    - while the game starts up
     happytime                     - big moments (new high score, beating the boss)
   What CrazyGames controls:
     muteAudio setting             - overrides the game's own sound setting
     midgame video ads             - shown on Game Over, before a retry
   Docs: https://docs.crazygames.com/sdk/intro/
   ===================================================================== */

const CG = {
  sdk: null,          // window.CrazyGames.SDK once it's ready
  ready: false,
  playing: false,     // have we told CrazyGames that gameplay is running?
  adBusy: false,      // an ad has been requested and hasn't finished yet

  async init() {
    try {
      if (!(window.CrazyGames && window.CrazyGames.SDK)) return false;   // SDK script didn't load
      await window.CrazyGames.SDK.init();
      this.sdk = window.CrazyGames.SDK;
      this.ready = true;
      this.sdk.game.loadingStart();
      // CrazyGames' own mute setting takes priority over ours
      const apply = (s) => Sound.silence('crazygames', !!(s && s.muteAudio));
      apply(this.sdk.game.settings);
      this.sdk.game.addSettingsChangeListener(apply);
      return true;
    } catch (e) {
      console.warn('CrazyGames SDK not available:', e);
      this.ready = false;
      return false;
    }
  },

  // Wrap every SDK call so a problem there can never crash the game
  call(fn) {
    if (!this.ready) return;
    try { fn(this.sdk); } catch (e) { console.warn('CrazyGames SDK call failed:', e); }
  },

  loadingDone() { this.call(s => s.game.loadingStop()); },

  // Gameplay events. The "playing" flag stops us sending the same event twice.
  gameplayStart() {
    if (this.playing) return;
    this.playing = true;
    this.call(s => s.game.gameplayStart());
  },
  gameplayStop() {
    if (!this.playing) return;
    this.playing = false;
    this.call(s => s.game.gameplayStop());
  },
  happytime() { this.call(s => s.game.happytime()); },

  // ---- Saving (cloud save for logged-in players, localStorage otherwise) ----
  getItem(key) {
    if (this.ready) { try { return this.sdk.data.getItem(key); } catch (e) { /* fall through */ } }
    try { return localStorage.getItem(key); } catch (e) { return null; }
  },
  setItem(key, value) {
    if (this.ready) { try { this.sdk.data.setItem(key, String(value)); return; } catch (e) { /* fall through */ } }
    try { localStorage.setItem(key, String(value)); } catch (e) { /* storage blocked: ignore */ }
  },

  // ---- Midgame video ad ----
  // done() is called when the ad is over - or straight away if there's no ad.
  // While an ad is requested the game blocks input (CG.adBusy); sound is
  // muted only once the ad really starts, as the ad rules require.
  midgameAd(done) {
    if (!this.ready || this.adBusy) { done(); return; }
    this.adBusy = true;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      this.adBusy = false;
      Sound.silence('ad', false);
      done();
    };
    try {
      this.sdk.ad.requestAd('midgame', {
        adStarted: () => Sound.silence('ad', true),
        adFinished: finish,
        adError: finish,           // no ad available, ad blocker, too soon... just carry on
      });
    } catch (e) {
      finish();
    }
  },
};
