/* =====================================================================
   enemies.js  -  flying dinosaurs and the giant red boss
   ---------------------------------------------------------------------
   HOW TO ADD A NEW ENEMY
   1. Add its pictures to IMAGE_ART in images.js (flying poses, and one knocked-out pose).
   2. Add an entry to ENEMY_TYPES below:
        sprite   - sprite sheet name;  k - draw size multiplier
        out      - sprite sheet of its knocked-out picture
        approach - how fast it flies toward the hero (units/s). Used to
                   spawn it far enough ahead that you meet it at the
                   spot the generator planned (that keeps spacing fair)
        hit      - [width, height, depth] of its (forgiving) hitbox
        club / fire - can it be beaten by the club / by fireballs?
        init(e), update(e, dt) - set up / behave every frame
   3. Put its name in a biome's spawns list in biomes.js.
   Each enemy "e" has x (sideways), y (height), z (along the track),
   t (age) and frame.
   ===================================================================== */

const ENEMY_TYPES = {
  // Pterodactyl: cruises toward you, then swoops at where you are.
  ptero: {
    sprite: 'pteroF', out: 'pteroOut', approach: 60, hit: [24, 12, 12], reserve: 30,
    club: true, fire: true,
    init(e) { e.x = rand(-100, 100); e.y = rand(200, 290); e.state = 'cruise'; },
    update(e, dt) {
      if (e.state === 'cruise') {
        e.z -= 40 * dt;
        e.y += Math.sin(e.t * 2) * 6 * dt;
        e.frame = [0, 1, 2, 1][Math.floor(e.t * 8) % 4];
        if (e.z - Player.z < 260) {
          // Plan the dive so it reaches where the hero is right now
          const sv = 120, T = Math.max(0.3, (e.z - Player.z) / (Game.speed + sv));
          Object.assign(e, { state: 'swoop', st: 0, sdur: T, sv, x0: e.x, y0: e.y, tx: Player.x, ty: Player.y });
          Sound.play('swing');
        }
      } else if (e.state === 'swoop') {
        e.st += dt;
        const p = Math.min(1, e.st / e.sdur);
        e.z -= e.sv * dt;
        e.x = e.x0 + (e.tx - e.x0) * p;
        e.y = e.y0 + (e.ty - e.y0) * Math.sin(p * Math.PI / 2);
        e.frame = 1;
      }
    },
  },
  // Red flying dinosaur with big hands: hovers in front of you, tracks you, then lunges to GRAB.
  redClaw: {
    sprite: 'redClaw', out: 'redClawOut', k: 1.3, approach: 90, hit: [24, 18, 14], reserve: 40,
    club: true, fire: true,
    init(e) { e.x = rand(-90, 90); e.y = rand(190, 270); e.state = 'come'; },
    update(e, dt) {
      const P = Player;
      if (e.state === 'come') {
        e.z -= e.v * dt;
        e.frame = Math.floor(e.t * 6) % 2;
        if (e.z - P.z < 190) { e.state = 'stalk'; e.st = 0; Sound.play('screech'); }
      } else if (e.state === 'stalk') {
        // Keep a fixed distance ahead and follow the hero: hands open, about to grab
        e.st += dt;
        e.z = P.z + 150 - e.st * 15;
        e.x += (P.x - e.x) * Math.min(1, dt * 2.2);
        e.y += (P.y - e.y) * Math.min(1, dt * 2.2);
        e.frame = 0;
        if (e.st > CONFIG.redClawStalk) { e.state = 'lunge'; e.tx = P.x; e.ty = P.y; Sound.play('screech'); }
      } else if (e.state === 'lunge') {
        // Dives at where you WERE - move out of the way!
        e.z -= (Game.speed + 280) * dt;
        e.x += (e.tx - e.x) * Math.min(1, dt * 8);
        e.y += (e.ty - e.y) * Math.min(1, dt * 8);
        e.frame = 1;
      }
    },
  },
  // Giant dragonfly: weaves from side to side and up and down.
  dragonfly: {
    sprite: 'dragonfly', out: 'dragonflyOut', k: 1.4, approach: 30, hit: [16, 10, 10], reserve: 30,
    club: true, fire: true,
    init(e) { e.ph = Math.random() * 6; e.cy = rand(190, 260); },
    update(e, dt) {
      e.z -= e.v * dt;
      const a = e.t * 1.4 + e.ph;
      e.x = Math.sin(a) * 100;
      e.y = e.cy + Math.sin(e.t * 2.3) * 30;
      e.flip = Math.cos(a) < 0;            // face the way it's flying
      e.frame = Math.floor(e.t * 20) % 2;
    },
  },
  // Flocks: 'birds' and 'bats' spawn a group of 'bird' / 'bat'.
  birds: { approach: 50, reserve: 50, group: 'bird' },
  bats: { approach: 70, reserve: 50, group: 'bat' },
  bird: {
    sprite: 'bird', out: 'birdOut', k: 1.2, approach: 50, hit: [10, 6, 8],
    club: true, fire: true,
    update(e, dt) {
      e.z -= e.v * dt;
      e.x += e.vx * dt;
      e.y = e.y0 + Math.sin(e.t * 3 + e.ph) * 6;
      e.flip = e.vx < 0;
      e.frame = Math.floor(e.t * 8 + e.ph) % 2;
    },
  },
  bat: {
    sprite: 'bat', out: 'batOut', k: 1.3, approach: 70, hit: [9, 7, 8],
    club: true, fire: true,
    update(e, dt) {
      e.z -= e.v * dt;
      e.x += Math.sin(e.t * 2 + e.ph) * 30 * dt;
      e.y = e.y0 + Math.sin(e.t * 5 + e.ph) * 5;
      e.frame = Math.floor(e.t * 10 + e.ph) % 2;
    },
  },
};

const Enemies = {
  list: [],
  reset() { this.list = []; },

  // Called by the world generator. meetZ is where the hero should meet it.
  place(type, meetZ, speed) {
    const def = ENEMY_TYPES[type];
    const D = CONFIG.track.drawDistance - CONFIG.track.camBehind;   // distance when it comes into view
    const v = def.approach || 0;
    const ez = meetZ + (D * v) / (speed + v);
    if (def.group) this.spawnFlock(def.group, ez, v);
    else this.spawn(type, ez, { v });
    const r = def.reserve || 20;
    return [meetZ - r, meetZ + r];
  },

  // A flock flies in a loose bunch, leaving room to slip past
  spawnFlock(type, z, v) {
    const cx = rand(-70, 70), cy = rand(180, 270), dir = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0, n = randInt(4, 7); i < n; i++) {
      const e = this.spawn(type, z + rand(0, 40), { v });
      e.x = cx + rand(-40, 40); e.y0 = cy + rand(-22, 22); e.y = e.y0;
      e.ph = rand(0, 6); e.vx = type === 'bird' ? dir * rand(20, 40) : 0;
    }
  },

  spawn(type, z, opts = {}) {
    const def = ENEMY_TYPES[type];
    const e = {
      type, x: 0, y: 220, z, t: 0, frame: 0, v: opts.v !== undefined ? opts.v : def.approach,
      active: false, dead: false, deadT: 0, flip: false,
      hitW: def.hit[0], hitH: def.hit[1], hitD: def.hit[2],
    };
    if (def.init) def.init(e);
    this.list.push(e);
    return e;
  },

  // Hitbox centred on the enemy
  box(e) {
    return { x0: e.x - e.hitW / 2, x1: e.x + e.hitW / 2, z0: e.z - e.hitD / 2, z1: e.z + e.hitD / 2, y0: e.y - e.hitH / 2, y1: e.y + e.hitH / 2 };
  },

  defeat(e) {
    if (e.dead) return;
    e.dead = true; e.deadT = 0;
    Game.enemiesDefeated++;
    Particles.text(e.x, e.y + 16, e.z, '+25', '#ffe25a');
    Sound.play('hit');
    Game.hitStop = 0.05;
    Game.shake(2, 0.1);
    Particles.burst(e.x, e.y, e.z, 8, ['#ffffff', '#ffe25a'], 90);
    e.vy = 60; e.vz = Game.speed + 40; e.vx = rand(-60, 60);
  },

  update(dt) {
    const P = Player;
    for (const e of this.list) {
      const def = ENEMY_TYPES[e.type];
      // Wake up when it comes into view
      if (!e.active) {
        if (e.z - Game.camZ < CONFIG.track.drawDistance) e.active = true;
        else continue;
      }
      e.t += dt;
      if (e.dead) {
        // Knocked out of the sky
        e.deadT += dt;
        e.vy -= 400 * dt; e.x += e.vx * dt; e.z += e.vz * dt; e.y += e.vy * dt;
        if (e.y < -50) e.gone = true;
        continue;
      }
      def.update(e, dt);
      if (e.z < Game.camZ + 5) { e.gone = true; continue; }

      // ---- Collisions with the hero ----
      if (P.dead) continue;
      const eb = this.box(e);
      const ab = P.attackBox();
      if (ab && overlap3(ab, eb) && def.club) { this.defeat(e); continue; }
      for (const f of Powerups.fireballs) {
        if (!f.dead && overlap3({ x0: f.x - 5, x1: f.x + 5, z0: f.z - 8, z1: f.z + 8, y0: f.y - 5, y1: f.y + 5 }, eb)) {
          f.dead = true;
          if (def.fire) this.defeat(e);
        }
      }
      if (!e.dead && overlap3(P.box(), eb)) P.hurt();
    }
    this.list = this.list.filter(e => !e.gone);
  },

  collect(list) {
    for (const e of this.list) if (e.active) list.push({ z: e.z, draw: (ctx, t) => this.drawOne(ctx, e, t) });
  },

  drawOne(ctx, e, t) {
    const def = ENEMY_TYPES[e.type];
    if (!e.dead) {
      World.sprite(ctx, World.img(def.sprite, e.frame, e.flip), e.x, e.y, e.z, def.k || 1, { center: true, noClip: true });
      // The red grabber's hands glow just before it lunges
      if (e.type === 'redClaw' && e.state === 'stalk' && e.st > CONFIG.redClawStalk - 0.5 && Math.floor(t * 16) % 2) {
        const p = World.project(e.x, e.y - 8, e.z);
        if (p) { ctx.globalAlpha = 0.5; Paint.circle(ctx, '#ffe25a', p.sx, p.sy, 14 * World.zoom(p)); ctx.globalAlpha = 1; }
      }
      return;
    }
    // Knocked out: its dizzy picture, rocking from side to side as it falls
    World.sprite(ctx, World.img(def.out, 0, e.flip), e.x, e.y, e.z, def.k || 1, { center: true, noClip: true, rot: Math.sin(e.deadT * 8) * 0.5 });
  },
};

/* =====================================================================
   BOSS: the giant red Sky Tyrant (once per loop)
   It chases you from behind for a while. Every few seconds it locks onto
   where you are - a flashing red ring marks the spot - and then grabs
   there with its huge hands. Fly out of the ring before it grabs!
   You can also club its hand as it grabs, which stuns it for a moment.
   Its roar shakes the sky and knocks rocks loose from above.
   To keep it fair it can hurt you at most CONFIG.boss.maxHits times,
   and it backs off for a while after every hit. Survive and it gives up.
   ===================================================================== */
const Boss = {
  state: 'off', t: 0, x: 0, y: 0, back: 160, roarT: 0, roarShow: 0, grabT: 0, warnT: 0, biteT: 0, tx: 0, ty: 0, hits: 0, hitThisGrab: false,

  reset() { this.state = 'off'; this.t = 0; },
  get active() { return this.state !== 'off'; },

  start() {
    Object.assign(this, { state: 'enter', t: 0, back: 160, roarT: 0.2, roarShow: 1.2, grabT: 2.5, warnT: 0, biteT: 0, hits: 0, x: Player.x + 60, y: Player.y - 60 });
    Game.banner('SKY TYRANT!', 'FLY OUT OF THE RED RING!');
    Sound.play('roar');
    Game.shake(4, 1.0);
  },

  // Nothing extra happens when the hero is hurt by something else
  onPlayerHurt() {},

  // Back off for a while (after landing a hit, or after being clubbed)
  backOff(seconds) {
    this.warnT = 0; this.biteT = 0;
    this.grabT = seconds;
  },

  update(dt) {
    if (this.state === 'off') return;
    const P = Player;
    this.t += dt;
    this.roarT -= dt; this.grabT -= dt; this.roarShow -= dt;
    // Where it hangs around: behind you, off to one side and below
    let hx = P.x + (P.x > 0 ? -80 : 80), hy = P.y - 10, hb = 70;
    if (this.state === 'enter') {
      if (this.t > 1.5) { this.state = 'chase'; this.t = 0; }
    } else if (this.state === 'chase') {
      const B = CONFIG.boss;
      // Lock on: a red ring appears where you are right now
      if (this.grabT <= 0 && this.warnT <= 0 && this.biteT <= 0 && this.hits < B.maxHits) {
        this.tx = P.x; this.ty = P.y; this.warnT = B.warnTime; this.hitThisGrab = false;
        Sound.play('screech');
      }
      if (this.warnT > 0) {
        this.warnT -= dt;
        if (this.warnT <= 0) { this.biteT = 0.4; Sound.play('stomp'); }
      }
      if (this.biteT > 0) {
        this.biteT -= dt;
        hx = this.tx; hy = this.ty - 10; hb = 8;
        const grab = { x0: this.tx - B.grabSize, x1: this.tx + B.grabSize, z0: P.z - 12, z1: P.z + 12, y0: this.ty - B.grabSize, y1: this.ty + B.grabSize };
        const ab = P.attackBox();
        if (ab && overlap3(ab, grab)) {
          // Clubbed its hand! It reels back
          Sound.play('hit'); Game.shake(3, 0.2); Game.enemiesDefeated++;
          Particles.text(this.tx, this.ty + 20, P.z + 20, 'BONK! +25', '#ffe25a');
          Particles.burst(this.tx, this.ty, P.z + 10, 12, ['#ffffff', '#ffe25a', '#e0402c'], 120);
          this.backOff(B.stunTime);
        } else if (!this.hitThisGrab && this.biteT < 0.25 && !P.dead && overlap3(P.box(), grab)) {
          this.hitThisGrab = true;
          if (P.hurt()) { this.hits++; this.backOff(B.afterHitPause); }
        }
        if (this.biteT <= 0 && this.grabT <= 0) this.grabT = rand(B.grabEvery[0], B.grabEvery[1]);
      }
      // Roar: shake the sky and drop rocks from above
      if (this.roarT <= 0) {
        this.roarT = rand(4, 5.5);
        this.roarShow = 0.9;                                 // mouth wide open for a moment
        Sound.play('roar');
        Game.shake(4, 0.7);
        for (let i = 0; i < 3; i++) {
          World.obstacles.push({ type: 'debris', x: rand(-110, 110), w: 20, z: P.z + Game.speed * rand(1.1, 2.0), d: 16, y0: 380 + i * 40, y1: 400 + i * 40, vy: 0, hurts: true, rot: Math.random() * 6 });
        }
      }
      if (this.t > CONFIG.boss.seconds) {
        this.state = 'leave'; this.t = 0;
        Game.banner('IT GAVE UP!', '+' + CONFIG.boss.rewardCoins + ' COINS');
        Game.coins += CONFIG.boss.rewardCoins;
        Sound.play('escape');
        Platform.happytime();
      }
    } else if (this.state === 'leave') {
      hb = 40 + this.t * 120; hy = P.y - 80 - this.t * 60;
      if (this.t > 2) this.state = 'off';
    }
    const k = Math.min(1, dt * (this.biteT > 0 ? 10 : 3));
    this.x += (hx - this.x) * k; this.y += (hy - this.y) * k; this.back += (hb - this.back) * k;
  },

  collect(list) {
    if (this.state === 'off') return;
    list.push({ z: Player.z - this.back, draw: (ctx, t) => this.draw(ctx, t) });
    // The red target ring where it is about to grab
    if (this.warnT > 0) list.push({ z: Player.z + 1, draw: (ctx, t) => this.drawTarget(ctx, t) });
  },

  drawTarget(ctx, t) {
    const p = World.project(this.tx, this.ty + 4, Player.z);
    if (!p) return;
    // The ring shrinks down to the grab size as the grab gets closer
    const k = this.warnT / CONFIG.boss.warnTime;
    const r = (CONFIG.boss.grabSize + 4 + k * 18) * World.zoom(p);
    ctx.fillStyle = 'rgba(255,40,30,' + (0.12 + (1 - k) * 0.2).toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = Math.floor(t * 14) % 2 ? 'rgba(255,60,40,0.95)' : 'rgba(255,220,80,0.95)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.sx - r - 4, p.sy); ctx.lineTo(p.sx - r + 4, p.sy); ctx.moveTo(p.sx + r - 4, p.sy); ctx.lineTo(p.sx + r + 4, p.sy); ctx.stroke();
    Sprites.text(ctx, 'MOVE!', p.sx, p.sy - r - 9, '#ffffff', { align: 'center', outline: '#a01010' });
  },

  draw(ctx, t) {
    const grabbing = this.biteT > 0 || this.warnT > 0;
    const img = World.img('tyrant', grabbing ? 2 : this.roarShow > 0 ? 1 : 0);    // its pictures: flying, roaring, grabbing
    // (it bobs up and down as it beats its wings)
    World.sprite(ctx, img, this.x, this.y + Math.sin(t * 7) * 3, Player.z - this.back, 2.3, { center: true, noClip: true, solid: true, alpha: 0.88 });
  },
};
