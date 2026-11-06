/* =====================================================================
   main.js  -  STONE AGE DASH: config, game loop, states, HUD, screens
   ---------------------------------------------------------------------
   Script load order (see index.html):
     sprites -> audio -> biomes -> player -> enemies -> coins -> powerups -> main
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
  width: 320, height: 180,        // the game is laid out on a 320x180 grid...
  renderScale: 3,                 // ...but drawn at 3x that resolution, so it looks smooth, not blocky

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
    fogStart: 500, fogMax: 0.8,   // distant land fades into the sky colour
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
  overT: 0, deathT: 0, touchUsed: false,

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
    Particles.list = []; Ambient.list = [];
    Sound.play('select');
    Sound.setBiome(0, 0);
    this.banner(BIOMES[0].name, 'ZONE 1');
    CG.gameplayStart();
  },

  gameOver() {
    this.state = 'gameover';
    this.overT = 0;
    CG.gameplayStop();
    this.finalScore = this.score();
    if (this.finalScore > this.highScore) {
      this.highScore = this.finalScore;
      this.newHigh = true;
      CG.setItem('stoneAgeDashHigh', this.highScore);
      CG.happytime();
    }
  },

  // fromBlur: the tab lost focus. CrazyGames handles that itself, so we
  // don't send gameplayStop for it (the docs ask for this).
  togglePause(fromBlur) {
    if (this.state === 'playing') { this.state = 'paused'; Sound.stopMusic(); if (!fromBlur) CG.gameplayStop(); }
    else if (this.state === 'paused') { this.state = 'playing'; Sound.setBiome(this.biome, this.loop); CG.gameplayStart(); }
  },
};

function loadHighScore() { Game.highScore = Math.max(Game.highScore, parseInt(CG.getItem('stoneAgeDashHigh') || '0', 10) || 0); }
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
    KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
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
  fireflies: { rate: 3, max: 24, spawn: () => ({ x: rand(0, 340), y: rand(50, 150), vx: rand(-12, 4), vy: rand(-5, 5), life: rand(3, 5), ph: rand(0, 6) }) },
  snow:      { rate: 45, max: 140, spawn: () => ({ x: rand(0, 380), y: -4, vx: rand(-90, -50), vy: rand(30, 55), life: 5, size: Math.random() < 0.2 ? 2 : 1 }) },
  spray:     { rate: 10, max: 30, spawn: () => ({ x: Math.random() < 0.5 ? rand(0, 90) : rand(230, 320), y: 182, vx: rand(-20, 20), vy: rand(-110, -50), life: 1.2, gravity: 160 }) },
  embers:    { rate: 6, max: 26, spawn: () => ({ x: rand(0, 340), y: 182, vx: rand(-25, -5), vy: rand(-40, -20), life: 5, ph: rand(0, 6) }) },
  dust:      { rate: 6, max: 30, spawn: () => ({ x: rand(0, 340), y: rand(20, 160), vx: rand(-14, -4), vy: rand(-4, 4), life: rand(4, 6), ph: rand(0, 6) }) },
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
    this.list = this.list.filter(p => p.t < p.life && p.x > -20 && p.y < 190);
  },
  draw(ctx) {
    for (const p of this.list) {
      const x = Math.round(p.x), y = Math.round(p.y);
      switch (p.kind) {
        case 'fireflies': {
          const glow = Math.sin(p.t * 4 + p.ph) > 0;
          if (glow) Paint.rect(ctx, 'rgba(220,255,120,0.25)', x - 1, y - 1, 3, 3);
          Paint.rect(ctx, glow ? '#f4ff8a' : '#8a9a3a', x, y, 1, 1);
          break;
        }
        case 'snow': Paint.rect(ctx, '#ffffff', x, y, p.size, p.size); break;
        case 'spray': Paint.rect(ctx, p.t < 0.6 ? '#ffffff' : '#a2d2ea', x, y, 1, 1); break;
        case 'embers': Paint.rect(ctx, Math.sin(p.t * 6 + p.ph) > 0 ? '#ffb45a' : '#e2582a', x, y, 1, 1); break;
        case 'dust': Paint.rect(ctx, 'rgba(200,190,230,0.6)', x, y, 1, 1); break;
      }
    }
    // Wind streaks in the mountains
    if (this.list.some(p => p.kind === 'snow') && Math.abs(this.wind) > 25) {
      for (let i = 0; i < 4; i++) {
        const y = 30 + i * 31, x = 320 - ((Game.time * 260 + i * 97) % 380);
        Paint.rect(ctx, 'rgba(255,255,255,0.35)', Math.round(x), y, 14, 1);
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
    lc.fillStyle = `rgba(6,2,16,${darkness.toFixed(3)})`;
    lc.fillRect(0, 0, CONFIG.width, CONFIG.height);
    lc.globalCompositeOperation = 'destination-out';
    const lights = World.lightList.slice();
    if (heroLight) lights.push(heroLight);
    for (const [x, y, r] of lights) {
      if (r < 2 || x < -r || x > CONFIG.width + r) continue;
      // Hard "steps" in the gradient give a retro banded look
      const g = lc.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,1)');
      g.addColorStop(0.51, 'rgba(0,0,0,0.65)'); g.addColorStop(0.75, 'rgba(0,0,0,0.65)');
      g.addColorStop(0.76, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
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
canvas.width = CONFIG.width * CONFIG.renderScale;
canvas.height = CONFIG.height * CONFIG.renderScale;

// Fill the window while keeping the 16:9 shape
function resize() {
  const s = Math.min(window.innerWidth / CONFIG.width, window.innerHeight / CONFIG.height);
  canvas.style.width = Math.floor(CONFIG.width * s) + 'px';
  canvas.style.height = Math.floor(CONFIG.height * s) + 'px';
}
window.addEventListener('resize', resize);
resize();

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
    // Small pause button in the top-right corner
    if (p.x > CONFIG.width - 22 && p.y < 20 && (Game.state === 'playing' || Game.state === 'paused')) { Game.togglePause(); continue; }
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

  if (Game.state === 'title') {
    Ambient.update(dt, 0);
    if (Input.startPressed) Game.startRun();
  } else if (Game.state === 'gameover') {
    Game.overT += dt;
    Particles.update(dt);
    if (Game.overT > 1 && Input.startPressed && !CG.adBusy) CG.midgameAd(() => Game.startRun());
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
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
  if (Game.state === 'title') { drawTitle(); return; }

  ctx.save();
  if (Game.shakeT > 0) {
    const m = Game.shakeMag;
    ctx.translate(rand(-m, m), rand(-m, m));
  }
  World.beginFrame(Game.camZ, Game.camX, Game.camY);
  World.drawBackground(ctx, Game.time);
  World.drawRoad(ctx, Game.time);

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
  ctx.restore();

  drawHUD();
  if (Game.state === 'paused') drawPause();
  if (Game.state === 'gameover') drawGameOver();
}

const pad = (n, len) => String(n).padStart(len, '0');

function drawHUD() {
  const T = Sprites.text.bind(Sprites);
  Paint.rect(ctx, 'rgba(10,6,4,0.5)', 0, 0, CONFIG.width, 13);
  for (let i = 0; i < CONFIG.maxHearts; i++) Sprites.draw(ctx, 'heart', i < Game.hearts ? 0 : 1, 8 + i * 10, 11);
  Sprites.draw(ctx, 'coin', 0, 44, 12);
  T(ctx, 'X' + pad(Game.coins, 3), 50, 4, '#ffe25a', { shadow: '#1a0e0a' });
  T(ctx, 'SCORE ' + pad(Game.score(), 6), 168, 4, '#ffffff', { align: 'center', shadow: '#1a0e0a' });
  T(ctx, 'HI ' + pad(Math.max(Game.highScore, Game.score()), 6), CONFIG.width - (Game.touchUsed ? 26 : 4), 4, '#b8d8ff', { align: 'right', shadow: '#1a0e0a' });
  if (Game.touchUsed) { Paint.rect(ctx, '#ffffff', CONFIG.width - 15, 3, 2, 7); Paint.rect(ctx, '#ffffff', CONFIG.width - 10, 3, 2, 7); }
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
    Paint.rect(ctx, '#1a0e0a', 15, y + 3, 32, 4);
    Paint.rect(ctx, t < 2 && Math.floor(t * 8) % 2 ? '#ff5a4a' : '#7cf07a', 16, y + 4, Math.round(30 * t / max), 2);
    y += 12;
  }
  // Big banner when entering a biome (or for the T-Rex)
  if (Game.bannerT > 0) {
    const k = Game.bannerT;
    const slide = k > 2.3 ? (k - 2.3) * 300 : 0;
    T(ctx, Game.bannerTitle, 160 + slide, 40, '#ffe25a', { align: 'center', scale: 2, outline: '#1a0e0a' });
    if (Game.bannerSub) T(ctx, Game.bannerSub, 160 - slide, 56, '#ffffff', { align: 'center', outline: '#1a0e0a' });
  }
}

function panel(x, y, w, h) {
  Paint.rect(ctx, 'rgba(10,6,4,0.82)', x, y, w, h);
  Paint.rect(ctx, '#8a5a2e', x, y, w, 2); Paint.rect(ctx, '#8a5a2e', x, y + h - 2, w, 2);
  Paint.rect(ctx, '#8a5a2e', x, y, 2, h); Paint.rect(ctx, '#8a5a2e', x + w - 2, y, 2, h);
  Paint.rect(ctx, '#d48a3a', x + 2, y + 2, w - 4, 1);
}

function drawPause() {
  Paint.rect(ctx, 'rgba(0,0,0,0.45)', 0, 0, CONFIG.width, CONFIG.height);
  panel(90, 60, 140, 60);
  Sprites.text(ctx, 'PAUSED', 160, 72, '#ffe25a', { align: 'center', scale: 2, outline: '#1a0e0a' });
  Sprites.text(ctx, Game.touchUsed ? 'TAP TO RESUME' : 'P TO RESUME', 160, 94, '#ffffff', { align: 'center' });
  Sprites.text(ctx, 'M: SOUND ' + (Sound.muted ? 'OFF' : 'ON'), 160, 105, '#b8d8ff', { align: 'center' });
}

function drawGameOver() {
  Paint.rect(ctx, 'rgba(0,0,0,0.5)', 0, 0, CONFIG.width, CONFIG.height);
  panel(66, 26, 188, 132);
  const T = Sprites.text.bind(Sprites);
  T(ctx, 'GAME OVER', 160, 36, '#ff7a4a', { align: 'center', scale: 2, outline: '#1a0e0a' });
  const rows = [
    ['DISTANCE', Game.meters() + 'M'],
    ['COINS', String(Game.coins)],
    ['ENEMIES', String(Game.enemiesDefeated)],
    ['BIOME', BIOMES[Game.biome].name],
    ['LOOP', String(Game.loop + 1)],
  ];
  rows.forEach(([a, b], i) => { T(ctx, a, 78, 58 + i * 10, '#d8c8a8'); T(ctx, b, 242, 58 + i * 10, '#ffffff', { align: 'right' }); });
  T(ctx, 'SCORE', 78, 114, '#ffe25a');
  T(ctx, pad(Game.finalScore, 6), 242, 114, '#ffe25a', { align: 'right' });
  if (Game.newHigh && Math.floor(Game.time * 4) % 2) T(ctx, 'NEW HIGH SCORE!', 160, 126, '#7cf07a', { align: 'center' });
  else if (!Game.newHigh) T(ctx, 'HI ' + pad(Game.highScore, 6), 160, 126, '#b8d8ff', { align: 'center' });
  if (CG.adBusy) T(ctx, 'LOADING...', 160, 142, '#ffffff', { align: 'center' });   // waiting for an ad: input is blocked
  else if (Game.overT > 1 && Math.floor(Game.time * 2) % 2 === 0) {
    T(ctx, Game.touchUsed ? 'TAP TO RETRY' : 'PRESS SPACE TO RETRY', 160, 142, '#ffffff', { align: 'center' });
  }
}

function drawTitle() {
  const t = Game.time;
  World.drawBiomeBackground(ctx, 0, TITLE_CAM + Math.sin(t * 0.2) * 20, t);
  // The cliff the hero stands on
  const tiles = Sprites.tilesFor('jungle', BIOMES[0].tiles);
  const cliffX = 206, cliffY = 124;
  for (let x = cliffX; x < CONFIG.width; x += 16) {
    ctx.drawImage(tiles.top, x, cliffY, 16, 8);
    for (let y = cliffY + 8; y < 180; y += 16) ctx.drawImage(tiles.fill, x, y, 16, 16);
    for (let gx = 0; gx < 16; gx += 3) if ((x + gx) % 7 < 3) Paint.rect(ctx, '#9ade4a', x + gx, cliffY - 2, 1, 2);
  }
  Paint.rect(ctx, '#1a0e0a', cliffX, cliffY, 1, 56);
  Paint.rect(ctx, 'rgba(0,0,0,0.3)', cliffX + 1, cliffY + 3, 3, 53);
  // Hero: idle with blinking, then a victory pose with the club raised
  const victory = (t % 6) > 3.6;
  const blink = (t % 2.7) < 0.12;
  Player.drawPoseSide(ctx, victory ? 'victory' : 'idle', victory ? 'happy' : (blink ? 'blink' : 'normal'), 254, cliffY);
  Ambient.draw(ctx);
  // Logo and prompts
  Sprites.blit(ctx, Sprites.logo, 4, 6 + Math.sin(t * 1.5));
  if (Math.floor(t * 2.2) % 2 === 0) Sprites.text(ctx, Game.touchUsed ? 'TAP TO START' : 'PRESS SPACE', 116, 92, '#ffffff', { align: 'center', outline: '#1a0e0a' });
  Sprites.text(ctx, 'HI SCORE ' + pad(Game.highScore, 6), 116, 106, '#ffe25a', { align: 'center', outline: '#1a0e0a' });
  Paint.rect(ctx, 'rgba(10,6,4,0.65)', 0, 156, CONFIG.width, 24);
  Sprites.text(ctx, 'FLY: ARROWS / WASD     CLUB: SPACE / X', 160, 159, '#ffffff', { align: 'center' });
  Sprites.text(ctx, 'PAUSE: P     MUTE: M', 160, 166, '#ffffff', { align: 'center' });
  Sprites.text(ctx, 'TOUCH: DRAG TO STEER, TAP TO SWING', 160, 173, '#c8c8c8', { align: 'center' });
}

// =====================================================================
//  MAIN LOOP: fixed-timestep updates, render every animation frame
// =====================================================================
Sprites.init();
World.reset();          // so the title screen has a world to look at
CG.init().then(() => { loadHighScore(); CG.loadingDone(); });
Player.reset();
let lastTime = performance.now();
let accumulator = 0;
function frame(now) {
  accumulator += Math.min(0.25, (now - lastTime) / 1000);   // avoid a huge catch-up after a tab switch
  lastTime = now;
  let steps = 0;
  while (accumulator >= STEP && steps < 8) {
    update(STEP);
    accumulator -= STEP;
    steps++;
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
