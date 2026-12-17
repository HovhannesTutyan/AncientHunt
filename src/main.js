/* =====================================================================
   main.js  -  STONE AGE DASH: config, game loop, states, HUD, screens
   ---------------------------------------------------------------------
   Script load order (see index.html):
     sprites -> audio -> biomes -> weather -> player -> enemies -> coins -> powerups -> main
   Every other file only uses CONFIG inside functions, so it's fine that
   CONFIG is defined here, in the last file.
   ===================================================================== */

// =====================================================================
//  CONFIG - every tuning value in one place. Tweak and reload!
//  Units: world units (about one screen pixel at the hero's distance
//  is 1.4 units), seconds, and units per second.
// =====================================================================
const CONFIG = {
  // ---- Screen ----
  // The game is laid out in "game units". The height is 180 units and the
  // width follows the window's shape, so the game always fills the screen:
  // 320 x 180 on a 16:9 screen, 180 x 180 in a square window, and so on.
  // (Portrait windows keep 180 wide and grow taller instead.) resize() sets these.
  width: 320, height: 180,
  renderScale: 3,                 // drawn at the screen's real resolution (2-6x), set by resize()

  // ---- Camera and the land far below ----
  track: {
    segLength: 10,                // the land is built from strips this long
    riverHalf: 36,                // half the width of the river that winds through the land
    drawDistance: 1600,           // how far ahead you can see
    groundDepth: 380,             // the land is this far below the flying height
    camAbove: 30,                 // the camera flies this far above the hero...
    camBehind: 110,               // ...and this far behind him
    focal: 70,                    // zoom: bigger = everything looks bigger
    horizon: 80,                  // screen row of the horizon
    nearClip: 20,                 // don't draw things closer to the camera than this
    fogStart: 380, fogMax: 1,     // distant land fades into the biome's haze colour
    transitionLength: 300,        // length of the blend between two biomes
    camFollow: 0.6,               // how much the camera follows the hero sideways
  },

  // ---- Flying ----
  flight: {
    startY: 220,                  // starting height
    minY: 150, maxY: 300,         // how low / high you can fly
    maxX: 125,                    // how far left / right you can fly
    sideSpeed: 170,               // steering speed sideways
    climbSpeed: 150,              // steering speed up / down
    steerEase: 7,                 // how quickly steering responds (higher = snappier)
  },
  gravity: 980,                   // only used for falling things (and the hero when knocked out)

  // ---- Combat ----
  maxHearts: 3,
  attackDuration: 0.28,           // length of a club swing
  attackCooldown: 0.12,
  hurtTime: 0.45,                 // how long the "ouch" pose lasts
  invulnTime: 1.5,                // blinking invincibility after a hit
  redClawStalk: 1.2,              // how long a red grabber hovers in front of you before it lunges

  // ---- Speed ----
  startSpeed: 210,                // flying speed at the start
  speedGain: 0.5,                 // added every second
  maxSpeed: 360,                  // cap for the time-based speed-up
  loopSpeedBonus: 0.12,           // +12% speed for each completed loop of all biomes
  absoluteMaxSpeed: 470,

  // ---- World ----
  biomeTimeScale: 1,              // multiply every biome's length (seconds) by this

  // ---- Spawning ----
  minHazardGap: 1.0,              // seconds between dangers (keeps every section passable)
  minHazardGapFloor: 0.75,        // ...it shrinks each loop, but never below this
  densityStart: 0.5,              // chance a free spot gets an enemy/hazard
  densityPerMinute: 0.08,
  densityPerLoop: 0.1,
  densityMax: 0.85,
  coins: { patternChance: 0.55, gemChance: 0.06, gemValue: 50 },
  powerups: { firstAt: 1800, spacing: [16, 26], rideSeconds: 10, torchSeconds: 12, featherSeconds: 10 },

  // ---- Sky Tyrant boss (once per loop) ----
  boss: {
    biome: 1, atFraction: 0.35,   // appears 35% of the way into biome 2 (Mountains)
    seconds: 20, rewardCoins: 25, // how long it chases you, and the reward for surviving
    warnTime: 1.4,                // how long the red ring shows before it grabs
    grabEvery: [2.6, 3.6],        // seconds between grabs
    grabSize: 15,                 // how far its hands reach around the ring's centre
    maxHits: 2,                   // it can hurt you at most this many times per chase (so it can never take all 3 hearts by itself)
    afterHitPause: 4,             // after hurting you it backs off this long
    stunTime: 3,                  // clubbing its hand mid-grab stuns it this long
  },

  // ---- Score = distance + coins x 10 + enemies x 25 ----
  score: { unitsPerMeter: 10, coin: 10, enemy: 25 },
};

const STEP = 1 / 60;   // fixed update step (60 updates per second)

// =====================================================================
//  GAME STATE
// =====================================================================
const Game = {
  state: 'title',      // 'title' | 'playing' | 'paused' | 'gameover'
  time: 0, runTime: 0, camZ: 0, camX: 0, camY: 250, speed: CONFIG.startSpeed,
  coins: 0, enemiesDefeated: 0, hearts: CONFIG.maxHearts,
  loop: 0, biome: 0, lastBoundary: null,
  highScore: 0, newHigh: false, finalScore: 0,
  shakeT: 0, shakeMag: 0, hitStop: 0,
  bannerT: 0, bannerTitle: '', bannerSub: '',
  overT: 0, deathT: 0,
  // Phones and tablets show touch hints from the start (switches on at the first touch anywhere too)
  touchUsed: typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches,

  score() {
    return this.meters() + this.coins * CONFIG.score.coin + this.enemiesDefeated * CONFIG.score.enemy;
  },
  meters() { return Math.floor(Math.max(0, this.camZ) / CONFIG.score.unitsPerMeter); },
  minHazardGap() { return Math.max(CONFIG.minHazardGapFloor, CONFIG.minHazardGap - this.loop * 0.05); },
  density() {
    return Math.min(CONFIG.densityMax, CONFIG.densityStart + CONFIG.densityPerMinute * this.runTime / 60 + CONFIG.densityPerLoop * this.loop);
  },
  computeSpeed() {
    const base = Math.min(CONFIG.maxSpeed, CONFIG.startSpeed + CONFIG.speedGain * this.runTime);
    return Math.min(CONFIG.absoluteMaxSpeed, base * (1 + this.loop * CONFIG.loopSpeedBonus));
  },
  shake(mag, time) { this.shakeMag = Math.max(this.shakeMag, mag); this.shakeT = Math.max(this.shakeT, time); },
  banner(title, sub) { this.bannerTitle = title; this.bannerSub = sub || ''; this.bannerT = 2.6; },

  breakObstacle(o) {
    o.gone = true;
    Sound.play('break');
    Particles.burst(o.x, (o.y0 + o.y1) / 2, o.z, 12, ['#8a7c6a', '#b8a892', '#5c5046'], 130, 2);
    Game.shake(2, 0.1);
  },

  onPlayerDied() { this.deathT = 1.6; },

  startRun() {
    Sound.init();
    Object.assign(this, {
      state: 'playing', runTime: 0, camZ: 0, camX: 0, camY: CONFIG.flight.startY + CONFIG.track.camAbove, speed: CONFIG.startSpeed, coins: 0, enemiesDefeated: 0,
      hearts: CONFIG.maxHearts, loop: 0, biome: 0, lastBoundary: null, newHigh: false,
      shakeT: 0, hitStop: 0, deathT: 0, overT: 0,
    });
    World.reset(); Player.reset(); Enemies.reset(); Boss.reset(); Coins.reset(); Powerups.reset();
    Particles.list = []; Ambient.list = []; Weather.reset();
    Sound.play('select');
    Sound.setBiome(0, 0);
    this.banner(BIOMES[0].name, 'ZONE 1');
    // The very first flight teaches the controls
    if (Tutorial.needed()) Tutorial.start(); else Tutorial.active = false;
    Platform.gameplayStart();
  },

  gameOver() {
    this.state = 'gameover';
    this.overT = 0;
    Platform.gameplayStop();
    this.finalScore = this.score();
    if (this.finalScore > this.highScore) {
      this.highScore = this.finalScore;
      this.newHigh = true;
      Platform.setItem('stoneAgeDashHigh', this.highScore);
      Platform.happytime();
    }
  },

  // fromBlur: the tab lost focus. CrazyGames handles that itself, so we
  // don't send gameplayStop for it (the docs ask for this).
  togglePause(fromBlur) {
    if (this.state === 'playing') { this.state = 'paused'; Sound.stopMusic(); if (!fromBlur) Platform.gameplayStop(); }
    else if (this.state === 'paused') { this.state = 'playing'; Sound.setBiome(this.biome, this.loop); Platform.gameplayStart(); }
  },
};

function loadHighScore() { Game.highScore = Math.max(Game.highScore, parseInt(Platform.getItem('stoneAgeDashHigh') || '0', 10) || 0); }
loadHighScore();

// =====================================================================
//  INPUT - keyboard and touch both turn into the same "actions"
// =====================================================================
const Input = {
  down: { up: false, down: false, left: false, right: false, attack: false, start: false },
  pressed: { up: false, down: false, left: false, right: false, attack: false, start: false },   // true only on the tick a key went down
  stick: { x: 0, y: 0 },          // touch steering (-1..1)
  keyMap: {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Space: 'attack', KeyX: 'attack', KeyJ: 'attack', Enter: 'start',
    KeyP: 'pause', KeyM: 'mute',          // (not Esc: browsers use it to leave full screen)
  },
  touches: {},   // touch id -> { x0, y0, moved }

  press(a) { if (!this.down[a]) this.pressed[a] = true; this.down[a] = true; },
  release(a) { this.down[a] = false; },
  releaseAll() { for (const k in this.down) this.down[k] = false; this.stick.x = this.stick.y = 0; },
  endTick() { for (const k in this.pressed) this.pressed[k] = false; },
  tap(a) { this.press(a); setTimeout(() => this.release(a), 120); },
  // Space, Enter or a tap start the game
  get startPressed() { return this.pressed.attack || this.pressed.start; },
};

window.addEventListener('keydown', (e) => {
  const a = Input.keyMap[e.code];
  if (!a) return;
  e.preventDefault();
  Sound.init();                      // audio may only start after an input
  if (e.repeat) return;
  if (a === 'pause') Game.togglePause();
  else if (a === 'mute') Sound.toggleMute();
  else Input.press(a);
});
window.addEventListener('keyup', (e) => {
  const a = Input.keyMap[e.code];
  if (a && Input.down[a] !== undefined) Input.release(a);
});
window.addEventListener('blur', () => {
  Input.releaseAll();
  if (Game.state === 'playing') Game.togglePause(true);
});
// Hidden tab or minimized browser: no sound, and the game pauses
document.addEventListener('visibilitychange', () => {
  Sound.silence('hidden', document.hidden);
  if (document.hidden) { Input.releaseAll(); if (Game.state === 'playing') Game.togglePause(true); }
});
// No browser menu on right-click or long press
window.addEventListener('contextmenu', (e) => e.preventDefault());

// =====================================================================
//  PARTICLES (in the 3D world): dust, sparks, floating score text...
//  Each has x (sideways), h (height), z (along the track).
// =====================================================================
const DUST_COLORS = { jungle: '#c8a878', mountains: '#eef2f8', ocean: '#f0dca0', bridges: '#c89a7a', caves: '#7a7094' };

const Particles = {
  list: [],
  add(p) { p.t = 0; p.maxLife = p.life; p.vx = p.vx || 0; p.vy = p.vy || 0; p.vz = p.vz || 0; this.list.push(p); return p; },
  burst(x, y, z, n, colors, speed, size = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6);
      this.add({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 30, vz: rand(-0.5, 0.5) * s, life: rand(0.3, 0.6), color: pick(colors), size, gravity: 300 });
    }
  },
  sparkle(x, y, z) { this.add({ type: 'sparkle', x, y, z, vz: Game.speed * 0.8, life: 0.3 }); },
  text(x, y, z, str, color) { this.add({ type: 'text', x, y, z, vy: 30, vz: Game.speed, life: 0.8, str, color }); },

  update(dt) {
    for (const p of this.list) {
      p.t += dt;
      p.vy -= (p.gravity || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    this.list = this.list.filter(p => p.t < p.maxLife);
  },

  collect(list) {
    for (const p of this.list) list.push({ z: p.z, draw: (ctx) => this.drawOne(ctx, p) });
  },

  drawOne(ctx, p) {
    const q = World.project(p.x, p.y, p.z);
    if (!q) return;
    const k = p.t / p.maxLife, zoom = World.zoom(q);   // k: 0 -> 1 over its life
    if (p.type === 'streak') {
      // Wind rushing past: thin lines that stretch toward you
      const q2 = World.project(p.x, p.y, p.z + 30);
      if (!q2) return;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 * (1 - k)).toFixed(2) + ')';
      ctx.lineWidth = Math.max(0.4, 0.8 * zoom);
      ctx.beginPath(); ctx.moveTo(q.sx, q.sy); ctx.lineTo(q2.sx, q2.sy); ctx.stroke();
    } else if (p.type === 'sparkle') {
      const r = (k < 0.5 ? 3 : 4) * zoom;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(q.sx - r, q.sy - 0.4, r * 2, 0.8);
      ctx.fillRect(q.sx - 0.4, q.sy - r, 0.8, r * 2);
      Paint.circle(ctx, '#fff27a', q.sx, q.sy, 1.2 * zoom);
    } else if (p.type === 'text') {
      if (k > 0.7 && Math.floor(p.t * 20) % 2) return;
      Sprites.text(ctx, p.str, q.sx, q.sy, p.color, { align: 'center', outline: '#1a0e0a' });
    } else if (p.sprite) {
      World.sprite(ctx, World.img(p.sprite, Math.floor(p.t * 12)), p.x, p.y, p.z, p.k || 1, { center: true, noClip: true });
    } else {
      ctx.globalAlpha = 1 - k * 0.6;
      Paint.circle(ctx, p.color, q.sx, q.sy, Math.max(0.5, (p.size || 1) * zoom * 0.8));
      ctx.globalAlpha = 1;
    }
  },
};

// =====================================================================
//  AMBIENT PARTICLES (screen space): fireflies, snow, spray, embers, dust
// =====================================================================
const AMBIENT_TYPES = {
  fireflies: { rate: 3, max: 24, spawn: () => ({ x: rand(0, CONFIG.width + 20), y: rand(50, CONFIG.height - 30), vx: rand(-12, 4), vy: rand(-5, 5), life: rand(3, 5), ph: rand(0, 6) }) },
  snow:      { rate: 45, max: 140, spawn: () => ({ x: rand(0, CONFIG.width + 60), y: -4, vx: rand(-90, -50), vy: rand(30, 55), life: 5, size: Math.random() < 0.2 ? 2 : 1 }) },
  spray:     { rate: 10, max: 30, spawn: () => ({ x: Math.random() < 0.5 ? rand(0, 90) : rand(CONFIG.width - 90, CONFIG.width), y: CONFIG.height + 2, vx: rand(-20, 20), vy: rand(-110, -50), life: 1.2, gravity: 160 }) },
  embers:    { rate: 6, max: 26, spawn: () => ({ x: rand(0, CONFIG.width + 20), y: CONFIG.height + 2, vx: rand(-25, -5), vy: rand(-40, -20), life: 5, ph: rand(0, 6) }) },
  dust:      { rate: 6, max: 30, spawn: () => ({ x: rand(0, CONFIG.width + 20), y: rand(20, CONFIG.height - 20), vx: rand(-14, -4), vy: rand(-4, 4), life: rand(4, 6), ph: rand(0, 6) }) },
};

const Ambient = {
  list: [], acc: 0, wind: 0,
  update(dt, z) {
    const b = World.blendAt(z);
    const kind = BIOMES[b.to !== null && b.p > 0.5 ? b.to : b.from].ambient;
    const def = AMBIENT_TYPES[kind];
    this.wind = Math.sin(Game.time * 0.7) * 30 + Math.sin(Game.time * 2.3) * 12;
    if (def) {
      this.acc += dt * def.rate;
      while (this.acc > 1) {
        this.acc--;
        if (this.list.filter(p => p.kind === kind).length < def.max) this.list.push(Object.assign({ kind, t: 0 }, def.spawn()));
      }
    }
    for (const p of this.list) {
      p.t += dt;
      p.vy += (p.gravity || 0) * dt;
      p.x += (p.vx + (p.kind === 'snow' ? this.wind : 0)) * dt;
      p.y += p.vy * dt;
      if (p.kind === 'fireflies') { p.vx += Math.sin(p.t * 2 + p.ph) * 10 * dt; p.vy += Math.cos(p.t * 1.7 + p.ph) * 10 * dt; }
    }
    this.list = this.list.filter(p => p.t < p.life && p.x > -20 && p.y < CONFIG.height + 10);
  },
  draw(ctx) {
    for (const p of this.list) {
      const x = p.x, y = p.y;
      switch (p.kind) {
        case 'fireflies': {
          const glow = 0.5 + 0.5 * Math.sin(p.t * 4 + p.ph);
          Paint.circle(ctx, 'rgba(220,255,120,' + (0.25 * glow).toFixed(2) + ')', x, y, 2.2);
          Paint.circle(ctx, glow > 0.5 ? '#f4ff8a' : '#b8c860', x, y, 0.6);
          break;
        }
        case 'snow': Paint.circle(ctx, 'rgba(255,255,255,0.9)', x, y, p.size * 0.55); break;
        case 'spray': Paint.circle(ctx, p.t < 0.6 ? '#ffffff' : '#a2d2ea', x, y, 0.6); break;
        case 'embers': Paint.circle(ctx, Math.sin(p.t * 6 + p.ph) > 0 ? '#ffc46a' : '#ff6a2a', x, y, 0.6); break;
        case 'dust': Paint.circle(ctx, 'rgba(200,190,230,0.55)', x, y, 0.5); break;
      }
    }
    // Wind streaks in the mountains
    if (this.list.some(p => p.kind === 'snow') && Math.abs(this.wind) > 25) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.7; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const y = 30 + i * 31, x = CONFIG.width - ((Game.time * 260 + i * 97) % (CONFIG.width + 60));
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 14, y); ctx.stroke();
      }
    }
  },
};

// =====================================================================
//  LIGHTING - the caves are dark except around the hero, crystals,
//  mushrooms and fireballs
// =====================================================================
const Lighting = {
  canvas: null, ctx: null,
  draw(ctx, darkness, heroLight) {
    if (!this.canvas) {
      this.canvas = Sprites.makeCanvas(CONFIG.width * CONFIG.renderScale, CONFIG.height * CONFIG.renderScale);
      this.ctx = this.canvas.getContext('2d');
      this.ctx.scale(CONFIG.renderScale, CONFIG.renderScale);
    }
    const lc = this.ctx;
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, CONFIG.width, CONFIG.height);
    lc.fillStyle = `rgba(10,5,30,${darkness.toFixed(3)})`;
    lc.fillRect(0, 0, CONFIG.width, CONFIG.height);
    lc.globalCompositeOperation = 'destination-out';
    const lights = World.lightList.slice();
    if (heroLight) lights.push(heroLight);
    for (const [x, y, r] of lights) {
      if (r < 2 || x < -r || x > CONFIG.width + r) continue;
      // A soft pool of light
      const g = lc.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,0.92)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.drawImage(this.canvas, 0, 0, CONFIG.width, CONFIG.height);
  },
};

// =====================================================================
//  CANVAS SETUP + integer scaling
// =====================================================================
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// If this device cannot keep up, the picture is drawn with slightly fewer
// pixels: still sharp, and the game stays smooth. It is checked over a few
// seconds of play and only ever steps down (so it never flickers back and forth).
const Quality = {
  scale: 1, frames: 0, slow: 0,
  tick(dt) {                                   // dt = real seconds since the last frame
    if (dt > 0.1 || document.hidden || Game.state !== 'playing') return;   // hiccups and hidden tabs don't count
    this.frames++;
    if (dt > 1 / 48) this.slow++;
    if (this.frames < 150) return;
    if (this.slow > this.frames * 0.4 && this.scale > 0.6) { this.scale = Math.max(0.6, this.scale - 0.14); resize(); }
    this.frames = this.slow = 0;
  },
};
// Fill the whole window, whatever its shape: no empty bars, nothing stretched.
// The game is 180 units tall and as wide as the window's shape needs.
function resize() {
  const ww = Math.max(1, window.innerWidth), wh = Math.max(1, window.innerHeight);
  const aspect = ww / wh;
  if (aspect >= 1) { CONFIG.width = Math.round(180 * aspect); CONFIG.height = 180; }
  else { CONFIG.width = 180; CONFIG.height = Math.round(180 / aspect); }
  // Draw at the screen's real pixel density, so every edge is sharp
  // (capped at 6x = 1080 rows, which keeps it fast on 4K screens)
  CONFIG.renderScale = clamp(wh * (window.devicePixelRatio || 1) / CONFIG.height * Quality.scale, 2, 6);
  canvas.width = Math.round(CONFIG.width * CONFIG.renderScale);
  canvas.height = Math.round(CONFIG.height * CONFIG.renderScale);
  canvas.style.width = ww + 'px';
  canvas.style.height = wh + 'px';
  Lighting.canvas = null;      // the cave darkness layer is re-made at the new size
}
window.addEventListener('resize', resize);
resize();

// ---- On-screen buttons in the top-right corner ----
const MUTE_BUTTON = { get x() { return CONFIG.width - 14; }, y: 1, w: 13, h: 12 };
const PAUSE_BUTTON = { get x() { return CONFIG.width - 28; }, y: 1, w: 13, h: 12 };   // shown on touch screens
const inButton = (p, b) => p.x >= b.x - 2 && p.x <= b.x + b.w + 2 && p.y >= b.y - 2 && p.y <= b.y + b.h + 2;
function toggleSoundButton() { Sound.init(); Sound.toggleMute(); }
// Mouse clicks (touch screens are handled below)
canvas.addEventListener('mousedown', (e) => {
  const r = canvas.getBoundingClientRect();
  const p = { x: (e.clientX - r.left) / r.width * CONFIG.width, y: (e.clientY - r.top) / r.height * CONFIG.height };
  if (inButton(p, MUTE_BUTTON)) { e.preventDefault(); toggleSoundButton(); }
});

// ---- Touch: drag anywhere to steer (like a joystick), tap to swing the club ----
function touchPos(t) {
  const r = canvas.getBoundingClientRect();
  return { x: (t.clientX - r.left) / r.width * CONFIG.width, y: (t.clientY - r.top) / r.height * CONFIG.height };
}
window.addEventListener('touchstart', (e) => {
  e.preventDefault();
  Sound.init();
  Game.touchUsed = true;
  for (const t of e.changedTouches) {
    const p = touchPos(t);
    // Mute and pause buttons in the top-right corner
    if (inButton(p, MUTE_BUTTON)) { toggleSoundButton(); continue; }
    if (inButton(p, PAUSE_BUTTON) && (Game.state === 'playing' || Game.state === 'paused')) { Game.togglePause(); continue; }
    if (Game.state === 'paused') { Game.togglePause(); continue; }
    if (Game.state !== 'playing') { Input.tap('start'); continue; }
    Input.touches[t.identifier] = { x0: p.x, y0: p.y, moved: false };
  }
}, { passive: false });
window.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    const info = Input.touches[t.identifier];
    if (!info) continue;
    const p = touchPos(t), dx = p.x - info.x0, dy = p.y - info.y0;
    if (Math.hypot(dx, dy) > 4) info.moved = true;
    Input.stick.x = clamp(dx / 25, -1, 1);
    Input.stick.y = clamp(-dy / 25, -1, 1);
  }
}, { passive: false });
const touchEnd = (e) => {
  for (const t of e.changedTouches) {
    const info = Input.touches[t.identifier];
    if (!info) continue;
    if (!info.moved) Input.tap('attack');          // a tap swings the club
    Input.stick.x = Input.stick.y = 0;
    delete Input.touches[t.identifier];
  }
};
window.addEventListener('touchend', touchEnd);
window.addEventListener('touchcancel', touchEnd);

// =====================================================================
//  UPDATE (runs exactly 60 times per second)
// =====================================================================
function update(dt) {
  Game.time += dt;
  Game.shakeT = Math.max(0, Game.shakeT - dt);
  if (Game.shakeT <= 0) Game.shakeMag = 0;
  Game.bannerT = Math.max(0, Game.bannerT - dt);
  if (Game.state !== 'playing') Weather.hush();   // no rain or wind sound on the title, pause and game over screens

  if (Game.state === 'title') {
    Ambient.update(dt, 0);
    if (Input.startPressed) Game.startRun();
  } else if (Game.state === 'gameover') {
    Game.overT += dt;
    Particles.update(dt);
    if (Game.overT > 1 && Input.startPressed && !Platform.adBusy) Platform.midgameAd(() => Game.startRun());
  } else if (Game.state === 'playing') {
    updatePlaying(dt);
  }
  Input.endTick();
}

function updatePlaying(dt) {
  // A tiny freeze when you land a hit makes it feel punchy
  if (Game.hitStop > 0) { Game.hitStop -= dt; return; }
  Game.runTime += dt;
  Game.speed = Player.dead ? Game.speed * 0.95 : Game.computeSpeed();
  Game.camZ += Game.speed * dt;

  World.ensure(Game.camZ, Game.speed);
  Player.update(dt, Input);
  Tutorial.update(dt);
  // The camera glides after the hero (sideways and up/down); the sky drifts on curves
  Game.camX += (Player.x * CONFIG.track.camFollow - Game.camX) * Math.min(1, dt * 5);
  Game.camY += (Player.y + CONFIG.track.camAbove - Game.camY) * Math.min(1, dt * 4);
  const seg = World.segAt(Player.z);
  if (seg) World.bgX += seg.curve * Game.speed * dt * 4;

  // The club smashes floating rocks
  const ab = Player.attackBox();
  if (ab) for (const o of World.obstacles) if (o.breakable && !o.gone && overlap3(ab, obBox(o))) Game.breakObstacle(o);

  World.update(dt);
  Enemies.update(dt);
  Boss.update(dt);
  Coins.update(dt);
  Powerups.update(dt);
  Particles.update(dt);
  Ambient.update(dt, Player.z);
  Weather.update(dt);

  // Entering a new biome?
  let latest = null;
  for (const b of World.boundaries) if (b.z <= Player.z) latest = b;
  if (latest && latest !== Game.lastBoundary) {
    Game.lastBoundary = latest;
    Game.biome = latest.to;
    if (latest.loop > Game.loop) Game.loop = latest.loop;
    Game.banner(BIOMES[latest.to].name, Game.loop > 0 && latest.to === 0 ? 'LOOP ' + (Game.loop + 1) + ' - FASTER!' : 'ZONE ' + (latest.to + 1));
    if (!Player.dead) Sound.setBiome(latest.to, Game.loop);
  }
  // Time for the boss?
  for (const z of World.bossZones) {
    if (!z.done && Player.z >= z.start && !Player.dead) { z.done = true; Boss.start(); }
  }
  // After dying, wait a moment before the Game Over screen
  if (Game.deathT > 0) {
    Game.deathT -= dt;
    if (Game.deathT <= 0) Game.gameOver();
  }
}

// =====================================================================
//  RENDER
// =====================================================================
const TITLE_CAM = -760;   // background scroll for the title screen (puts the volcano on the right)

function render() {
  // Draw in 320x180 "game units"; the canvas itself is renderScale times bigger
  ctx.setTransform(CONFIG.renderScale, 0, 0, CONFIG.renderScale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low';     // 'high' halves the frame rate on laptop graphics; Sprites.mip keeps small things smooth instead
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
  if (Game.state === 'title') { drawTitle(); drawMuteButton(); return; }

  ctx.save();
  if (Game.shakeT > 0) {
    const m = Game.shakeMag;
    ctx.translate(rand(-m, m), rand(-m, m));
  }
  World.beginFrame(Game.camZ, Game.camX, Game.camY);
  World.drawBackground(ctx, Game.time);
  Weather.drawSky(ctx);                  // storm clouds and lightning, behind the world
  World.drawRoad(ctx, Game.time);
  World.drawPatches(ctx);
  World.drawHaze(ctx);

  // Everything else is collected, sorted far -> near, and drawn in that order
  const list = [];
  World.collect(list);
  Coins.collect(list);
  Powerups.collect(list);
  Enemies.collect(list);
  Boss.collect(list);
  Player.collect(list);
  Particles.collect(list);
  list.sort((a, b) => b.z - a.z);
  for (const r of list) r.draw(ctx, Game.time);

  Ambient.draw(ctx);
  const blend = World.blendAt(Player.z);
  const dark = World.amountOf('dark', blend);
  if (dark > 0.02) {
    const p = World.project(Player.x, Player.y, Player.z);
    const flicker = Math.sin(Game.time * 13) * 2 + Math.sin(Game.time * 7) * 1.5;
    Lighting.draw(ctx, dark, p ? [p.sx, p.sy, (Player.torchT > 0 ? 100 : 75) + flicker] : null);
  }
  Weather.drawFront(ctx);                // rain, snow, ash and the flash of lightning, in front of the world
  ctx.restore();

  drawHUD();
  if (Game.state === 'playing' || Game.state === 'paused') Tutorial.draw(ctx);
  if (Game.state === 'paused') drawPause();
  if (Game.state === 'gameover') drawGameOver();
  drawMuteButton();
}

// A speaker icon: sound waves when on, a red cross when muted
function drawMuteButton() {
  const b = MUTE_BUTTON, on = !Sound.isSilent() || (!Sound.muted && !Sound.silencedBy.portal);
  const muted = Sound.muted || Sound.silencedBy.portal;
  pill(b.x, b.y + 0.5, b.w, b.h - 1, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(b.x + 2.5, b.y + 4.5, 2, 3);
  ctx.beginPath(); ctx.moveTo(b.x + 4.5, b.y + 4.5); ctx.lineTo(b.x + 7, b.y + 2.5); ctx.lineTo(b.x + 7, b.y + 9.5); ctx.lineTo(b.x + 4.5, b.y + 7.5); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 0.9; ctx.lineCap = 'round';
  if (muted) {
    ctx.strokeStyle = '#ff6a5a';
    ctx.beginPath(); ctx.moveTo(b.x + 8.3, b.y + 4.3); ctx.lineTo(b.x + 11, b.y + 7.7); ctx.moveTo(b.x + 11, b.y + 4.3); ctx.lineTo(b.x + 8.3, b.y + 7.7); ctx.stroke();
  } else if (on) {
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(b.x + 7.5, b.y + 6, 2, -0.9, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(b.x + 7.5, b.y + 6, 3.6, -0.9, 0.9); ctx.stroke();
  }
}

const pad = (n, len) => String(n).padStart(len, '0');

// A rounded, translucent "glass" panel for the HUD
function pill(x, y, w, h, r = h / 2) {
  ctx.save();
  ctx.fillStyle = 'rgba(14,8,24,0.5)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 0.6; ctx.stroke();
  ctx.restore();
}

function drawHUD() {
  const T = Sprites.text.bind(Sprites);
  const W = CONFIG.width, rightEnd = W - (Game.touchUsed ? 30 : 16);
  // hearts + coins on the left, score in the middle, best score on the right
  pill(2, 1.5, 70, 11);
  for (let i = 0; i < CONFIG.maxHearts; i++) Sprites.draw(ctx, 'heart', i < Game.hearts ? 0 : 1, 9 + i * 10, 11);
  Sprites.draw(ctx, 'coin', 0, 42.5, 11.5);
  T(ctx, 'x' + pad(Game.coins, 3), 48.5, 4, '#ffe25a', { shadow: '#1a0e0a' });
  // (on narrow screens the word SCORE is left out so nothing overlaps)
  const scoreText = (W < 260 ? '' : 'SCORE ') + pad(Game.score(), 6);
  const sw = Sprites.textWidth(scoreText, 1, ctx) + 12, sx = clamp(W / 2 + 4, 74 + sw / 2, rightEnd - 52 - sw / 2);
  pill(sx - sw / 2, 1.5, sw, 11);
  T(ctx, scoreText, sx, 4, '#ffffff', { align: 'center', shadow: '#1a0e0a' });
  const hiText = 'HI ' + pad(Math.max(Game.highScore, Game.score()), 6), hw = Sprites.textWidth(hiText, 1, ctx) + 10;
  pill(rightEnd - hw, 1.5, hw, 11);
  T(ctx, hiText, rightEnd - 5, 4, '#b8d8ff', { align: 'right', shadow: '#1a0e0a' });
  if (Game.touchUsed) {
    const b = PAUSE_BUTTON;
    pill(b.x, b.y + 0.5, b.w, b.h - 1, 3);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(b.x + 4, b.y + 3, 1.8, 6, 0.8); ctx.roundRect(b.x + 7.4, b.y + 3, 1.8, 6, 0.8); ctx.fill();
  }
  // Biome name and distance
  const name = BIOMES[Game.biome].name + (Game.loop > 0 ? '  LOOP ' + (Game.loop + 1) : '');
  T(ctx, name, CONFIG.width - 4, 17, '#ffffff', { align: 'right', shadow: '#1a0e0a' });
  T(ctx, Game.meters() + 'M', CONFIG.width - 4, 25, '#d0d0d0', { align: 'right', shadow: '#1a0e0a' });
  // Power-up timers: icon + shrinking bar
  let y = 17;
  const timers = [['egg', Player.rideT, CONFIG.powerups.rideSeconds], ['torch', Player.torchT, CONFIG.powerups.torchSeconds], ['feather', Player.featherT, CONFIG.powerups.featherSeconds]];
  for (const [sprite, t, max] of timers) {
    if (t <= 0) continue;
    const img = Sprites.sheets[sprite].frames[0];
    ctx.drawImage(img, 4, y, img.lw * 0.7, img.lh * 0.7);
    pill(14.5, y + 2.5, 33, 5);
    ctx.fillStyle = t < 2 && Math.floor(t * 8) % 2 ? '#ff5a4a' : '#7cf07a';
    ctx.beginPath(); ctx.roundRect(16, y + 3.8, Math.max(2.4, 30 * t / max), 2.4, 1.2); ctx.fill();
    y += 12;
  }
  // Big banner when entering a biome (or for the T-Rex)
  if (Game.bannerT > 0) {
    const k = Game.bannerT;
    const slide = k > 2.3 ? (k - 2.3) * 300 : 0;
    T(ctx, Game.bannerTitle, CONFIG.width / 2 + slide, 40, '#ffe25a', { align: 'center', scale: 2, outline: '#1a0e0a' });
    if (Game.bannerSub) T(ctx, Game.bannerSub, CONFIG.width / 2 - slide, 56, '#ffffff', { align: 'center', outline: '#1a0e0a' });
  }
}

// A rounded panel with a warm border and a soft shadow (pause / game over)
function panel(x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.roundRect(x + 1.5, y + 2.5, w, h, 8); ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(58,34,52,0.96)'); g.addColorStop(1, 'rgba(26,14,26,0.96)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = '#e2a04a'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.roundRect(x + 2.2, y + 2.2, w - 4.4, h - 4.4, 6); ctx.stroke();
  ctx.restore();
}

function drawPause() {
  Paint.rect(ctx, 'rgba(0,0,0,0.45)', 0, 0, CONFIG.width, CONFIG.height);
  const cx = CONFIG.width / 2, cy = CONFIG.height / 2;
  panel(cx - 70, cy - 30, 140, 60);
  Sprites.text(ctx, 'PAUSED', cx, cy - 18, '#ffe25a', { align: 'center', scale: 2, outline: '#1a0e0a' });
  Sprites.text(ctx, Game.touchUsed ? 'TAP TO RESUME' : 'P TO RESUME', cx, cy + 4, '#ffffff', { align: 'center' });
  Sprites.text(ctx, 'M: SOUND ' + (Sound.muted ? 'OFF' : 'ON'), cx, cy + 15, '#b8d8ff', { align: 'center' });
}

function drawGameOver() {
  Paint.rect(ctx, 'rgba(0,0,0,0.5)', 0, 0, CONFIG.width, CONFIG.height);
  const pw = Math.min(188, CONFIG.width - 8), px = (CONFIG.width - pw) / 2, py = (CONFIG.height - 132) / 2;
  const cx = CONFIG.width / 2, L = px + 12, R = px + pw - 12;
  panel(px, py, pw, 132);
  const T = Sprites.text.bind(Sprites);
  T(ctx, 'GAME OVER', cx, py + 10, '#ff7a4a', { align: 'center', scale: 2, outline: '#1a0e0a' });
  const rows = [
    ['DISTANCE', Game.meters() + 'M'],
    ['COINS', String(Game.coins)],
    ['ENEMIES', String(Game.enemiesDefeated)],
    ['BIOME', BIOMES[Game.biome].name],
    ['LOOP', String(Game.loop + 1)],
  ];
  rows.forEach(([a, b], i) => { T(ctx, a, L, py + 32 + i * 10, '#d8c8a8'); T(ctx, b, R, py + 32 + i * 10, '#ffffff', { align: 'right' }); });
  T(ctx, 'SCORE', L, py + 88, '#ffe25a');
  T(ctx, pad(Game.finalScore, 6), R, py + 88, '#ffe25a', { align: 'right' });
  if (Game.newHigh && Math.floor(Game.time * 4) % 2) T(ctx, 'NEW HIGH SCORE!', cx, py + 100, '#7cf07a', { align: 'center' });
  else if (!Game.newHigh) T(ctx, 'HI ' + pad(Game.highScore, 6), cx, py + 100, '#b8d8ff', { align: 'center' });
  if (Platform.adBusy) T(ctx, 'LOADING...', cx, py + 116, '#ffffff', { align: 'center' });   // waiting for an ad: input is blocked
  else if (Game.overT > 1 && Math.floor(Game.time * 2) % 2 === 0) {
    T(ctx, Game.touchUsed ? 'TAP TO RETRY' : 'PRESS SPACE TO RETRY', cx, py + 116, '#ffffff', { align: 'center' });
  }
}

// The grassy cliff on the title screen: rounded edge, layered soil, a few stones
function drawCliff(x0, y0, W, H) {
  ctx.save();
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(x0 + 4, H + 1); ctx.lineTo(x0 + 1, y0 + 14); ctx.quadraticCurveTo(x0, y0 + 2, x0 + 8, y0); ctx.lineTo(W + 1, y0); ctx.lineTo(W + 1, H + 1); ctx.closePath();
  };
  body();
  ctx.fillStyle = (() => { const g = ctx.createLinearGradient(0, y0, 0, H); g.addColorStop(0, '#9a6a3e'); g.addColorStop(0.5, '#7a4a2a'); g.addColorStop(1, '#4a2a14'); return g; })();
  ctx.fill();
  ctx.strokeStyle = '#2a1408'; ctx.lineWidth = 1; ctx.stroke();
  ctx.clip();
  ctx.strokeStyle = 'rgba(40,20,8,0.35)'; ctx.lineWidth = 1.2;
  for (let y = y0 + 16; y < H; y += 11) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.bezierCurveTo(x0 + 30, y + 3, x0 + 70, y - 3, W, y + 1); ctx.stroke(); }
  for (const [sx, sy, r] of [[x0 + 18, y0 + 22, 3], [x0 + 52, y0 + 34, 2.4], [x0 + 86, y0 + 20, 2.8], [x0 + 32, y0 + 44, 2.2], [x0 + 100, y0 + 42, 3]]) {
    ctx.fillStyle = '#b8a88e'; ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.3, r, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(sx - r * 0.4, sy - r * 0.4, r * 0.5, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x0, y0 + 4, 6, H - y0);
  ctx.restore();
  // grass on top, hanging a little over the edge
  ctx.fillStyle = (() => { const g = ctx.createLinearGradient(0, y0 - 3, 0, y0 + 6); g.addColorStop(0, '#9ae25a'); g.addColorStop(1, '#4a9a2a'); return g; })();
  ctx.strokeStyle = '#1e3a10'; ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x0 - 1, y0 + 4);
  for (let x = x0; x <= W + 4; x += 4) ctx.quadraticCurveTo(x + 2, y0 + 6.5 + Math.sin(x) * 1.2, x + 4, y0 + 4);
  ctx.lineTo(W + 4, y0 - 1.5); ctx.lineTo(x0 + 6, y0 - 1.5); ctx.quadraticCurveTo(x0 - 1, y0 - 1, x0 - 1, y0 + 4);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#6ac43a'; ctx.lineWidth = 0.7; ctx.lineCap = 'round';
  for (let x = x0 + 4; x < W; x += 3.3) { const h = 1.6 + (x * 7 % 3) * 0.6; ctx.beginPath(); ctx.moveTo(x, y0 - 1); ctx.lineTo(x + 0.6, y0 - 1 - h); ctx.stroke(); }
}

function drawTitle() {
  const t = Game.time;
  // Tall (portrait) windows: the scenery sits at the bottom, the sky fills the top
  const extra = Math.max(0, CONFIG.height - 180);
  Paint.rect(ctx, BIOMES[0].sky[0], 0, 0, CONFIG.width, extra + 1);
  ctx.save();
  ctx.translate(0, extra);
  World.drawBiomeBackground(ctx, 0, TITLE_CAM + Math.sin(t * 0.2) * 20, t);
  ctx.restore();
  // The cliff the hero stands on
  const W = CONFIG.width, H = CONFIG.height, narrow = W < 260, ts = narrow ? 0.8 : 1;
  const cliffX = W - 114, cliffY = H - 56;
  drawCliff(cliffX, cliffY, W, H);
  // Hero: idle with blinking, then a victory pose with the club raised
  const victory = (t % 6) > 3.6;
  const blink = (t % 2.7) < 0.12;
  Player.drawPoseSide(ctx, victory ? 'victory' : 'idle', victory ? 'happy' : (blink ? 'blink' : 'normal'), W - 66, cliffY);
  Ambient.draw(ctx);
  // Logo (shrinks to fit narrow screens) and prompts under it
  const logo = Sprites.logo, lw = Math.min(logo.lw, W - 8), lh = lw * logo.lh / logo.lw;
  const lx = narrow ? (W - lw) / 2 : 4;
  const oy = extra * 0.32;   // tall screens: the logo sits lower, in the middle of the open sky
  Sprites.blit(ctx, logo, lx, 6 + oy + Math.sin(t * 1.5), lw, lh);
  const tx = narrow ? W / 2 : lx + lw / 2, ty = (narrow ? lh + 12 : 92) + oy;
  if (Math.floor(t * 2.2) % 2 === 0) Sprites.text(ctx, Game.touchUsed ? 'TAP TO START' : 'PRESS SPACE', tx, ty, '#ffffff', { align: 'center', outline: '#1a0e0a', scale: ts });
  Sprites.text(ctx, 'HI SCORE ' + pad(Game.highScore, 6), tx, ty + 13 * ts, '#ffe25a', { align: 'center', outline: '#1a0e0a', scale: ts });
  // Short control hints (the first flight teaches them properly)
  const hw = Math.min(W - 8, Sprites.textWidth('FLY: ARROWS / WASD   CLUB: SPACE / X', ts, ctx) + 24);
  pill(W / 2 - hw / 2, H - 22, hw, 19.5, 6);
  Sprites.text(ctx, Game.touchUsed ? 'DRAG TO STEER  -  TAP TO SWING' : 'FLY: ARROWS / WASD   CLUB: SPACE / X', W / 2, H - 18.5, '#ffffff', { align: 'center', scale: ts });
  Sprites.text(ctx, Game.touchUsed ? 'PAUSE AND SOUND: TOP RIGHT' : 'PAUSE: P   MUTE: M', W / 2, H - 10.5, '#c8c8c8', { align: 'center', scale: ts });
}

// =====================================================================
//  MAIN LOOP: fixed-timestep updates, render every animation frame
// =====================================================================
let lastTime = performance.now();
let accumulator = 0;
let firstFrameShown = false;
async function startGame() {
  await GameFont.ready;   // the rounded font (falls back to a system font if it cannot load)
  VectorArt.init();       // paints the code-drawn sprites (items, scenery, clouds, logo)
  await ImageArt.loading; // the character pictures from art/ (already loading since the page opened)
  World.reset();          // so the title screen has a world to look at
  Player.reset();
  loadHighScore();        // saved data was loaded by Platform.init
  lastTime = performance.now();
  requestAnimationFrame(frame);
}
function frame(now) {
  Quality.tick((now - lastTime) / 1000);
  accumulator += Math.min(0.25, (now - lastTime) / 1000);   // avoid a huge catch-up after a tab switch
  lastTime = now;
  let steps = 0;
  while (accumulator >= STEP && steps < 8) {
    update(STEP);
    accumulator -= STEP;
    steps++;
  }
  render();
  if (!firstFrameShown) { firstFrameShown = true; Platform.loadingDone(); }   // the title screen is playable now
  requestAnimationFrame(frame);
}
Platform.init().then(startGame);
