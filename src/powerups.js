/* =====================================================================
   powerups.js  -  dino egg, fire torch, feather, meat on the bone
   ---------------------------------------------------------------------
   To add a power-up: draw a sprite, then add an entry to POWERUP_TYPES
   with a weight (how often it appears) and an apply() function.
   ===================================================================== */

const POWERUP_TYPES = {
  // Hatches a baby dino that flies with you: it takes one hit for you.
  egg: {
    sprite: 'egg', weight: () => 1, label: 'DINO BUDDY!',
    apply() {
      Player.startRide();
      Sound.play('hatch');
      for (let i = 0; i < 10; i++) Particles.add({ x: Player.x + rand(-6, 6), y: Player.y + 6, z: Player.z, vx: rand(-90, 90), vy: rand(-40, 120), vz: rand(-40, 40), life: 0.8, color: pick(['#f6eedc', '#c8bca6', '#7cc262']), size: 2, gravity: 400 });
    },
  },
  // Your club throws fireballs.
  torch: {
    sprite: 'torch', weight: () => 1, label: 'FIRE CLUB!',
    apply() { Player.torchT = CONFIG.powerups.torchSeconds; Sound.play('powerup'); },
  },
  // Swift wings: faster steering and a coin magnet.
  feather: {
    sprite: 'feather', weight: () => 1, label: 'SWIFT WINGS!',
    apply() { Player.featherT = CONFIG.powerups.featherSeconds; Sound.play('powerup'); },
  },
  // Restores one heart (more likely to appear when you're hurt).
  meat: {
    sprite: 'meat', weight: () => (Game.hearts < CONFIG.maxHearts ? 2.5 : 0.3), label: '+1 HEART',
    apply() {
      if (Game.hearts < CONFIG.maxHearts) { Game.hearts++; Sound.play('heal'); }
      else { Game.coins += 5; Sound.play('coin'); }
    },
  },
};

const Powerups = {
  list: [], fireballs: [],
  reset() { this.list = []; this.fireballs = []; },

  choose() {
    return weighted(Object.keys(POWERUP_TYPES).map(k => [k, POWERUP_TYPES[k].weight()]));
  },

  spawn(type, x, y, z) { this.list.push({ type, x, y, z, t: 0 }); },

  // Throw a fireball straight ahead from the club
  fire(x, y, z) {
    this.fireballs.push({ x, y, z, vz: Game.speed + 300, life: 1.0, t: 0 });
    Sound.play('fire');
  },

  update(dt) {
    const P = Player;
    const b = P.box();
    for (const p of this.list) {
      p.t += dt;
      if (P.dead || p.taken) continue;
      if (overlap3({ x0: b.x0 - 4, x1: b.x1 + 4, z0: b.z0 - 4, z1: b.z1 + 4, y0: b.y0 - 4, y1: b.y1 + 4 }, { x0: p.x - 8, x1: p.x + 8, z0: p.z - 8, z1: p.z + 8, y0: p.y - 8, y1: p.y + 8 })) {
        p.taken = true;
        const def = POWERUP_TYPES[p.type];
        def.apply();
        P.happy();
        Particles.text(p.x, p.y + 20, p.z, def.label, '#ffffff');
        Particles.burst(p.x, p.y, p.z, 12, ['#ffffff', '#fff27a', '#bfe8ff'], 100);
      }
    }
    this.list = this.list.filter(p => !p.taken && p.z > Game.camZ + 10);

    // Fireballs fly straight ahead and smash floating rocks
    for (const f of this.fireballs) {
      f.t += dt; f.life -= dt;
      f.z += f.vz * dt;
      for (const o of World.obstacles) {
        if (o.breakable && !o.gone && overlap3({ x0: f.x - 5, x1: f.x + 5, z0: f.z - 8, z1: f.z + 8, y0: f.y - 5, y1: f.y + 5 }, obBox(o))) {
          Game.breakObstacle(o); f.dead = true;
        }
      }
      if (Math.random() < 0.7) Particles.add({ x: f.x + rand(-2, 2), y: f.y + rand(-2, 2), z: f.z - 6, life: 0.25, color: pick(['#fff27a', '#ffa83a', '#ff5a2a']), size: 1.5 });
      if (f.life <= 0) f.dead = true;
    }
    this.fireballs = this.fireballs.filter(f => !f.dead);
  },

  collect(list) {
    for (const p of this.list) list.push({ z: p.z, draw: (ctx) => this.drawOne(ctx, p) });
    for (const f of this.fireballs) {
      list.push({ z: f.z, draw: (ctx) => {
        const q = World.sprite(ctx, World.img('fireball', Math.floor(f.t * 12)), f.x, f.y, f.z, 1.6, { center: true, noClip: true });
        if (q) World.lightList.push([q.sx, q.sy, 34 * q.s]);
      } });
    }
  },

  drawOne(ctx, p) {
    const bob = Math.sin(p.t * 4) * 3;
    const q = World.project(p.x, p.y + bob, p.z);
    if (!q) return;
    // A soft glowing halo so power-ups stand out
    const r = 14 * World.zoom(q);
    const g = ctx.createRadialGradient(q.sx, q.sy, 0, q.sx, q.sy, r);
    g.addColorStop(0, 'rgba(255,255,220,0.6)'); g.addColorStop(1, 'rgba(255,255,220,0)');
    ctx.globalAlpha = World.fade(q);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.sx, q.sy, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    World.sprite(ctx, World.img(POWERUP_TYPES[p.type].sprite, Math.floor(p.t * 8)), p.x, p.y + bob, p.z, 1.3, { center: true, noClip: true });
  },
};
