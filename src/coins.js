/* =====================================================================
   coins.js  -  gold coins and the rare amber gem, floating in the sky
   ---------------------------------------------------------------------
   Coins are placed in patterns by the world generator. Positions:
   x (sideways), y (height), z (along the track).
   To add a pattern, add a function to COIN_PATTERNS. It gets the
   pattern's centre (cx, cy) and returns a list of [x, y, dz] points.
   ===================================================================== */

const COIN_PATTERNS = {
  // A straight trail to follow
  line:   (cx, cy) => Array.from({ length: 7 }, (_, i) => [cx, cy, i * 18]),
  // A ring to fly through - aim for the middle!
  ring:   (cx, cy) => Array.from({ length: 8 }, (_, i) => [cx + Math.cos(i / 8 * Math.PI * 2) * 12, cy + Math.sin(i / 8 * Math.PI * 2) * 12, 0]),
  // A wave that makes you bob up and down
  wave:   (cx, cy) => Array.from({ length: 8 }, (_, i) => [cx, cy + Math.sin(i * 0.9) * 30, i * 18]),
  // A slalom from side to side
  zigzag: (cx, cy) => Array.from({ length: 8 }, (_, i) => [cx + Math.sin(i * 0.8) * 60, cy, i * 18]),
  // A corkscrew - follow it round
  spiral: (cx, cy) => Array.from({ length: 10 }, (_, i) => [cx + Math.cos(i * 0.7) * 28, cy + Math.sin(i * 0.7) * 28, i * 16]),
};

const Coins = {
  list: [],
  reset() { this.list = []; },

  add(x, y, z, gem = false) { this.list.push({ x, y, z, gem, t: Math.random() * 10 }); },

  // Place a random pattern starting at z. Returns the length of track used.
  pattern(z) {
    const name = pick(Object.keys(COIN_PATTERNS));
    const F = CONFIG.flight;
    const cx = rand(-F.maxX + 40, F.maxX - 40), cy = rand(F.minY + 35, F.maxY - 35);
    const pts = COIN_PATTERNS[name](cx, cy);
    const gemIndex = Math.random() < CONFIG.coins.gemChance ? pts.length - 1 : -1;
    pts.forEach(([x, y, dz], i) => this.add(x, y, z + dz, i === gemIndex));
    return pts[pts.length - 1][2];
  },

  update(dt) {
    const P = Player;
    const b = P.box();
    const reach = P.featherT > 0 ? 22 : 5;           // the feather also pulls coins in
    const grab = { x0: b.x0 - reach, x1: b.x1 + reach, z0: b.z0 - 4, z1: b.z1 + 4, y0: b.y0 - reach, y1: b.y1 + reach };
    for (const c of this.list) {
      c.t += dt;
      if (P.dead || c.taken) continue;
      const r = c.gem ? 7 : 5;
      if (overlap3(grab, { x0: c.x - r, x1: c.x + r, z0: c.z - r, z1: c.z + r, y0: c.y - r, y1: c.y + r })) {
        c.taken = true;
        P.happy();
        if (c.gem) {
          Game.coins += CONFIG.coins.gemValue;
          Sound.play('gem');
          Particles.text(c.x, c.y + 12, c.z, '+' + CONFIG.coins.gemValue, '#ffb43a');
          Particles.burst(c.x, c.y, c.z, 14, ['#ffe48a', '#f2a422', '#ffffff'], 110);
        } else {
          Game.coins++;
          Sound.play('coin');
          Particles.sparkle(c.x, c.y, c.z);
        }
      }
    }
    this.list = this.list.filter(c => !c.taken && c.z > Game.camZ + 10);
  },

  collect(list) {
    for (const c of this.list) list.push({ z: c.z, draw: (ctx) => this.drawOne(ctx, c) });
  },

  drawOne(ctx, c) {
    if (c.gem) {
      const p = World.sprite(ctx, World.img('gem'), c.x, c.y + Math.sin(c.t * 3) * 2, c.z, 1.3, { center: true, noClip: true });
      if (p && p.s > 0.4 && Math.floor(c.t * 2) % 3 === 0) Paint.circle(ctx, 'rgba(255,255,255,0.8)', p.sx - 2 * p.s, p.sy - 4 * p.s, 1.2 * p.s);
    } else {
      World.sprite(ctx, World.img('coin', Math.floor(c.t * 8 + c.z * 0.05)), c.x, c.y, c.z, 1.3, { center: true, noClip: true });
    }
  },
};
