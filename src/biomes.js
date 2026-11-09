/* =====================================================================
   biomes.js  -  the world: biome definitions, terrain, backgrounds
   ---------------------------------------------------------------------
   The world is a long strip of "chunks" laid out left to right:
     { kind: 'ground' | 'gap' | 'bridge', x, w, y, biome, loop }
   x/w are in WORLD pixels (the camera scrolls along them). y is the
   top of the floor. Gaps have no floor - fall in and you lose a heart.

   HOW TO ADD A NEW BIOME
   Add an object to the BIOMES list below. It needs a name, sky colours,
   tile colours, three background painters (far/mid/near), a terrain()
   function that returns the next piece of ground, and a spawn table.
   ===================================================================== */

// Small seeded random generator so backgrounds look the same every time.
function makeRng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Pick from [[item, weight], ...]
function weighted(table) {
  let total = 0;
  for (const [, w] of table) total += w;
  let r = Math.random() * total;
  for (const [item, w] of table) { r -= w; if (r <= 0) return item; }
  return table[0][0];
}

// Background layers are pre-painted onto canvases this wide, then tiled.
const LAYER_W = 640;

// ---------------------------------------------------------------------
// Painting helpers for backgrounds (pixel-friendly: whole pixels only)
// ---------------------------------------------------------------------
const Paint = {
  rect(ctx, c, x, y, w, h) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); },
  // Draw a shape 3 times so it wraps seamlessly around the tile edge.
  wrap(fn, x) { fn(x); fn(x - LAYER_W); fn(x + LAYER_W); },
  // A tileable wavy ridge line: returns the height at column x.
  ridge(x, base, waves) {
    let y = base;
    for (const [amp, k, ph] of waves) y += amp * Math.sin((x / LAYER_W) * Math.PI * 2 * k + ph);
    return y;
  },
  // Fill everything below a ridge line.
  ridgeFill(ctx, color, base, waves) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 180);
    for (let x = 0; x <= LAYER_W; x += 2) ctx.lineTo(x, this.ridge(x, base, waves));
    ctx.lineTo(LAYER_W, 180);
    ctx.fill();
  },
  circle(ctx, c, cx, cy, r) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.5, r), 0, Math.PI * 2);
    ctx.fill();
  },
  palm(ctx, x, y, h, trunk, leaf, leafDark) {
    // Curvy trunk
    for (let i = 0; i < h; i++) {
      const bend = Math.round(Math.sin(i / h * 1.6) * 6);
      this.rect(ctx, i % 4 === 0 ? leafDark : trunk, x + bend, y - i, 3, 1);
    }
    const tx = x + Math.round(Math.sin(1.6) * 6) + 1, ty = y - h;
    // Fronds: drooping arcs in 5 directions
    for (const dir of [-1.0, -0.5, 0.15, 0.6, 1.1]) {
      for (let i = 0; i < 16; i++) {
        const fx = tx + Math.cos(dir * 1.4 - 1.57 + 1.57) * i * (dir < 0 ? -1 : 1) * 0.9;
        const fy = ty - 3 + i * i * 0.04 + Math.abs(dir) * i * 0.35 - (i < 5 ? 2 : 0);
        this.rect(ctx, i % 3 ? leaf : leafDark, fx, fy, 2, 2);
        if (i % 2 === 0) this.rect(ctx, leafDark, fx, fy + 2, 1, 2);
      }
    }
  },
  fern(ctx, x, y, size, c1, c2) {
    for (const side of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        const len = size - f * 3;
        for (let i = 0; i < len; i++) {
          const fx = x + side * i;
          const fy = y - f * 5 - Math.round(Math.sin(i / len * 2.5) * (size * 0.5));
          this.rect(ctx, (i + f) % 2 ? c1 : c2, fx, fy, 1, 3);
        }
      }
    }
  },
  pine(ctx, x, y, h, c1, c2) {
    for (let i = 0; i < h; i++) {
      const w = Math.floor((i / h) * h * 0.45) + 1;
      const notch = (i % 6) < 2 ? -1 : 0;
      this.rect(ctx, i % 6 < 3 ? c1 : c2, x - w - notch, y - h + i, w * 2 + 1 + notch * 2, 1);
    }
    this.rect(ctx, c2, x - 1, y, 3, 4);
  },
};

// =====================================================================
//  BIOME LIST  (the track plays these in order, then loops faster)
// =====================================================================
const BIOMES = [
  // -------------------------------------------------------------- 1
  {
    key: 'jungle', name: 'JUNGLE', seconds: 50,
    sky: ['#2c6a8a', '#3a7c98', '#4e8ea4', '#68a2ac', '#8cb6aa', '#b8c69a', '#e2c88a'],
    tiles: { 1: '#7ccc3a', 2: '#4a9a2a', 3: '#7a4a2a', 4: '#5a321a', 5: '#b0e85a', 6: '#4a2a14', 7: '#9a6a3e' },
    ambient: 'fireflies', dark: 0, water: false, decorDensity: 0.45,
    layers: [
      // FAR: misty hills and the smoking volcano
      (ctx, rng) => {
        Paint.ridgeFill(ctx, '#6a8a9a', 112, [[10, 2, 0.4], [6, 5, 1.2], [3, 11, 2]]);
        // The volcano (drawn wrapped so the tile is seamless)
        Paint.wrap((vx) => {
          for (let dx = -95; dx <= 95; dx++) {
            const top = 42 + Math.abs(dx) * 0.95 + (Math.abs(dx) < 10 ? 2 : 0) + ((dx * 7) % 3 === 0 ? 1 : 0);
            Paint.rect(ctx, dx < -8 ? '#4c3a4e' : '#5e4658', vx + dx, top, 1, 160 - top);
          }
          // lava streams + glowing crater
          for (const [sx, len] of [[-3, 26], [4, 18], [-10, 12]]) {
            for (let i = 0; i < len; i++) Paint.rect(ctx, i % 5 === 0 ? '#ffb24a' : '#e2582a', vx + sx + Math.round(Math.sin(i * 0.4) * 2) + (sx < 0 ? -i * 0.4 : i * 0.4), 44 + i, 2, 1);
          }
          Paint.rect(ctx, '#ff8a3a', vx - 8, 42, 17, 2);
          Paint.rect(ctx, '#ffd06a', vx - 4, 41, 9, 1);
        }, 210);
        Paint.ridgeFill(ctx, '#55788a', 128, [[6, 3, 2.2], [4, 7, 0.3], [2, 17, 1]]);
      },
      // MID: jungle canopy and palm silhouettes
      (ctx, rng) => {
        Paint.ridgeFill(ctx, '#2f6a4a', 118, [[8, 4, 0.1], [5, 9, 2.1], [3, 19, 0.7]]);
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(rng() * LAYER_W);
          Paint.wrap((px) => Paint.palm(ctx, px, 125, 40 + Math.floor(rng() * 20), '#3a4a2a', '#2f6a4a', '#24523a'), x);
        }
        Paint.ridgeFill(ctx, '#265a3e', 138, [[5, 5, 1.1], [3, 13, 0.2]]);
      },
      // NEAR: giant ferns and tall palms
      (ctx, rng) => {
        for (let i = 0; i < 6; i++) {
          const x = Math.floor(rng() * LAYER_W);
          const h = 60 + Math.floor(rng() * 30);
          Paint.wrap((px) => Paint.palm(ctx, px, 160, h, '#6a4a2a', '#3e8a3a', '#2a6a2e'), x);
        }
        for (let i = 0; i < 22; i++) {
          const x = Math.floor(rng() * LAYER_W);
          const s = 12 + Math.floor(rng() * 10);
          Paint.wrap((px) => Paint.fern(ctx, px, 160, s, '#3a8a34', '#2a6a2a'), x);
        }
      },
    ],
    // Animated extras drawn after a given layer (0=far, 1=mid, 2=near)
    live(ctx, camX, t, layer, dy) {
      if (layer === 0) {
        // Volcano smoke puffs (deterministic, no state needed)
        const vx = 210 - ((((camX * PARALLAX[0]) % LAYER_W) + LAYER_W) % LAYER_W);
        for (const ox of [vx, vx + LAYER_W]) {
          if (ox < -60 || ox > 380) continue;
          for (let i = 0; i < 9; i++) {
            const age = (t * 0.12 + i / 9) % 1;
            const x = ox + age * 34 + Math.sin(age * 6 + i) * 3;
            const y = 38 - age * 46;
            const r = Math.round(2 + age * 7);
            Paint.circle(ctx, age < 0.5 ? '#8a7a80' : '#a0949a', x, y, r);
            Paint.circle(ctx, '#b4aab0', x - 1, y - 1, Math.max(1, r - 3));
          }
        }
      }
      if (layer === 2) {
        // Hanging vines that sway (in the near layer's parallax)
        const off = camX * PARALLAX[2];
        for (let i = 0; i < 7; i++) {
          let x = ((i * 97 + 30 - off) % 400 + 400) % 400 - 40;
          const len = 30 + (i * 37) % 40;
          for (let y = 0; y < len; y++) {
            const sway = Math.round(Math.sin(t * 1.5 + i + y * 0.08) * (y / len) * 4);
            Paint.rect(ctx, y % 7 < 2 ? '#5aa040' : '#2e6a2c', x + sway, y, 2, 1);
            if (y % 8 === 4) Paint.rect(ctx, '#6ac04a', x + sway + 2, y, 2, 2);
          }
        }
      }
    },
    // ---- Flying view ----
    // The land far below: two stripe colours, and a river winding through it (path) with its banks (rumble)
    ground: { side: ['#4e9a32', '#438a2c'], path: ['#3a8ab8', '#347eaa'], rumble: ['#c8b070', '#b8a060'], lane: '#8ac8e8', chasm: '#140c0a' },
    river: true,
    // Things on the land below: [sprite, weight, min distance, max distance from the river, size]
    decor: [['palm', 4, 10, 420, 1.8], ['fern', 3, 4, 300, 1.6]],
    decorDensity: 0.7,
    animals: [['bronto', 3], ['stego', 2], ['trike', 1], ['raptor', 1]],   // walking around down there
    pillar: 'tree',                                                         // what the tall columns look like
    hills: 0.6,
    // What appears in the sky: [name, weight] (HAZARDS in this file, or ENEMY_TYPES in enemies.js)
    spawns: [['pillar', 3], ['bridge', 2], ['vines', 2], ['rope', 1], ['ptero', 1], ['dragonfly', 2], ['redClaw', 1], ['birds', 2]],
  },
  // -------------------------------------------------------------- 2
  {
    key: 'mountains', name: 'MOUNTAINS', seconds: 50,
    sky: ['#4a6aa8', '#5a7cb4', '#6c8ec0', '#82a2ca', '#9ab6d4', '#b4c8dc', '#cedae6'],
    tiles: { 1: '#eef4fa', 2: '#a8b8c8', 3: '#6e6c78', 4: '#4c4a58', 5: '#ffffff', 6: '#3a3846', 7: '#8a8896' },
    ambient: 'snow', dark: 0, water: false, wind: true,
    layers: [
      (ctx, rng) => {
        // Far snowy peaks
        ctx.fillStyle = '#8a9cc0';
        const peaks = (x) => Paint.ridge(x, 70, [[18, 3, 0.5], [12, 7, 2.0], [6, 13, 1.3]]);
        for (let x = 0; x < LAYER_W; x++) {
          const y = Math.round(peaks(x));
          Paint.rect(ctx, '#8a9cc0', x, y, 1, 180 - y);
          Paint.rect(ctx, '#eef4fa', x, y, 1, Math.max(2, Math.round(14 - (y - 50) * 0.3)));
          if (x % 3 === 0) Paint.rect(ctx, '#c8d6ea', x, y + 6, 1, 3);
        }
      },
      (ctx, rng) => {
        // Mid rocky cliffs with strata
        for (let x = 0; x < LAYER_W; x++) {
          const y = Math.round(Paint.ridge(x, 105, [[14, 4, 1.0], [8, 9, 0.2], [4, 23, 2.4]]));
          Paint.rect(ctx, '#6a6a80', x, y, 1, 180 - y);
          Paint.rect(ctx, '#8a8aa0', x, y, 1, 2);
          for (let sy = y + 8; sy < 180; sy += 9) if ((x + sy) % 17 < 12) Paint.rect(ctx, '#5a5a70', x, sy, 1, 1);
          if (y < 95) Paint.rect(ctx, '#e6eef6', x, y, 1, 2);
        }
      },
      (ctx, rng) => {
        // Near conifers and rock
        Paint.ridgeFill(ctx, '#3e4a5e', 142, [[5, 5, 0.6], [3, 11, 1.9]]);
        for (let i = 0; i < 26; i++) {
          const x = Math.floor(rng() * LAYER_W), h = 20 + Math.floor(rng() * 26);
          Paint.wrap((px) => Paint.pine(ctx, px, 150, h, '#2e4a4a', '#22383a'), x);
        }
      },
    ],
    live() {},
    ground: { side: ['#e6eef6', '#ccd8e6'], path: ['#9aa8bc', '#8e9cb0'], rumble: ['#7a8898', '#6e7c8c'], lane: '#b8c4d4', chasm: '#141a28' },
    decor: [['pine', 5, 6, 420, 2], ['snowRock', 3, 4, 300, 1.8]],
    decorDensity: 0.6,
    animals: [['mammoth', 4]],
    pillar: 'snow',
    hills: 1.8,
    spawns: [['pillar', 3], ['bridge', 2], ['rope', 2], ['rocks', 2], ['ptero', 2], ['redClaw', 2], ['birds', 1]],
  },
  // -------------------------------------------------------------- 3
  {
    key: 'ocean', name: 'OCEAN COAST', seconds: 55,
    sky: ['#2a7ac8', '#3a8ad0', '#4e9cd8', '#66aede', '#82c0e4', '#a2d2ea', '#c6e6f0'],
    tiles: { 1: '#f6e2a2', 2: '#dcc07a', 3: '#c8a262', 4: '#a27c46', 5: '#fff6ce', 6: '#8a6438', 7: '#e2c486' },
    tilesRock: { 1: '#8ab88a', 2: '#5a8a6a', 3: '#5e6a6a', 4: '#46504e', 5: '#b2dca2', 6: '#38403e', 7: '#7a8886' },
    ambient: 'spray', dark: 0, water: true,
    layers: [
      (ctx, rng) => {
        // clouds + horizon sea + far islands
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(rng() * LAYER_W), y = 18 + Math.floor(rng() * 40), s = 6 + Math.floor(rng() * 6);
          Paint.wrap((px) => {
            Paint.circle(ctx, '#e8f4fa', px, y, s); Paint.circle(ctx, '#e8f4fa', px + s, y + 2, s - 1);
            Paint.circle(ctx, '#ffffff', px - s, y + 2, s - 2); Paint.rect(ctx, '#d0e4f0', px - s * 2, y + s - 1, s * 4, 2);
          }, x);
        }
        Paint.rect(ctx, '#2a6aa8', 0, 112, LAYER_W, 68);
        for (let i = 0; i < 4; i++) {
          const x = Math.floor(rng() * LAYER_W), w = 30 + Math.floor(rng() * 40);
          Paint.wrap((px) => { for (let dx = 0; dx < w; dx++) { const hh = Math.round(Math.sin(dx / w * Math.PI) * 10); Paint.rect(ctx, '#4a7a8a', px + dx, 112 - hh, 1, hh); } }, x);
        }
      },
      (ctx, rng) => {
        // wave streaks on the open sea
        Paint.rect(ctx, '#2a62a0', 0, 124, LAYER_W, 56);
        for (let i = 0; i < 120; i++) {
          const x = Math.floor(rng() * LAYER_W), y = 118 + Math.floor(rng() * 56);
          Paint.rect(ctx, y < 140 ? '#5a92c8' : '#4a82b8', x, y, 3 + Math.floor(rng() * 6), 1);
        }
      },
      (ctx, rng) => {
        // sea stacks
        for (let i = 0; i < 5; i++) {
          const x = Math.floor(rng() * LAYER_W), w = 14 + Math.floor(rng() * 16), h = 30 + Math.floor(rng() * 40);
          Paint.wrap((px) => {
            Paint.rect(ctx, '#4a5a5e', px, 160 - h, w, h + 20);
            Paint.rect(ctx, '#6a7a7a', px, 160 - h, 3, h + 20);
            Paint.rect(ctx, '#5aa05a', px - 1, 160 - h - 2, w + 2, 3);
          }, x);
        }
      },
    ],
    live(ctx, camX, t, layer, dy) {
      if (layer !== 1) return;
      // The plesiosaur: rises from the sea every 14 seconds, then sinks again.
      const cycle = (t % 14) / 14;
      if (cycle > 0.55) return;
      const rise = Math.sin((cycle / 0.55) * Math.PI);         // 0 -> 1 -> 0
      const baseX = 250 - cycle * 60, baseY = dy ? 106 : 140;   // sits on the horizon in the running view
      for (let i = 0; i < 16; i++) {                        // the neck: a column of circles
        const f = i / 15;
        const x = baseX + Math.sin(f * 2.4 + t * 0.8) * 8 * f - f * 6;
        const y = baseY - f * 46 * rise;
        if (y > baseY - 1) continue;
        Paint.circle(ctx, '#3a6a6a', x, y, 3);
        Paint.rect(ctx, '#5a8a7a', x - 1, y - 2, 2, 1);
      }
      if (rise > 0.3) {
        const hx = baseX + Math.sin(2.4 + t * 0.8) * 8 - 6, hy = baseY - 46 * rise;
        Paint.rect(ctx, '#3a6a6a', hx - 2, hy - 4, 10, 5);
        Paint.rect(ctx, '#5a8a7a', hx - 1, hy - 4, 7, 1);
        Paint.rect(ctx, '#ffffff', hx + 4, hy - 3, 1, 1);
        Paint.rect(ctx, '#1a2a2a', hx + 5, hy - 1, 3, 1);
      }
      // ripples around the neck
      Paint.rect(ctx, '#a2d2ea', baseX - 8 + Math.round(Math.sin(t * 3) * 2), baseY, 16, 1);
    },
    ground: { side: ['#2a6aa8', '#2664a2'], path: ['#2a6aa8', '#2664a2'], rumble: ['#2a6aa8', '#2664a2'], lane: '#2a6aa8', chasm: '#2a6aa8' },
    sea: true,
    decor: [['seaRock', 3, 0, 420, 2.2]],
    decorDensity: 0.25,
    animals: [],
    pillar: 'stack',
    hills: 0.2,
    spawns: [['pillar', 2], ['bridge', 2], ['rope', 1], ['ptero', 2], ['birds', 3], ['redClaw', 1]],
  },
  // -------------------------------------------------------------- 4
  {
    key: 'bridges', name: 'ROPE BRIDGES', seconds: 45,
    sky: ['#2a2048', '#3e2a58', '#5a3462', '#7e4064', '#a85462', '#d0705e', '#ec9a62'],
    tiles: { 1: '#d08a52', 2: '#a0603c', 3: '#7a4434', 4: '#5a3028', 5: '#ecac74', 6: '#40221c', 7: '#9a5e48' },
    ambient: 'embers', dark: 0, water: false,
    layers: [
      (ctx, rng) => {
        // far canyon wall with arches
        Paint.ridgeFill(ctx, '#5a3a6a', 70, [[10, 3, 0.2], [6, 8, 1.5], [3, 21, 0.9]]);
        for (let i = 0; i < 5; i++) {
          const x = Math.floor(rng() * LAYER_W);
          Paint.wrap((px) => { for (let dx = -14; dx <= 14; dx++) { const h = Math.round(Math.sqrt(196 - dx * dx) * 1.6); Paint.rect(ctx, '#7e4a6e', px + dx, 160 - h, 1, h); } }, x);
        }
      },
      (ctx, rng) => {
        // mid rock pillars rising out of the chasm
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(rng() * LAYER_W), w = 18 + Math.floor(rng() * 22), top = 80 + Math.floor(rng() * 40);
          Paint.wrap((px) => {
            Paint.rect(ctx, '#6a3a3e', px, top, w, 180 - top);
            Paint.rect(ctx, '#8a4e48', px, top, 3, 180 - top);
            Paint.rect(ctx, '#a0604e', px - 2, top, w + 4, 3);
            for (let y = top + 10; y < 180; y += 12) Paint.rect(ctx, '#56303a', px + 4, y, w - 6, 1);
          }, x);
        }
      },
      (ctx, rng) => {
        // near: the dark chasm and mist
        Paint.rect(ctx, '#2a1828', 0, 150, LAYER_W, 30);
        for (let y = 140; y < 160; y += 3) for (let x = 0; x < LAYER_W; x += 2) if (rng() < 0.3) Paint.rect(ctx, '#4a2e44', x, y, 2, 1);
      },
    ],
    live() {},
    ground: { side: ['#8a4e3a', '#7a4434'], path: ['#2a1828', '#24142a'], rumble: ['#5a3028', '#6a3a30'], lane: '#3a2438', chasm: '#1c1020' },
    river: true,
    decor: [['rock', 3, 4, 300, 1.8]],
    decorDensity: 0.4,
    animals: [['stego', 1], ['trike', 1]],
    pillar: 'rock',
    hills: 0.8,
    spawns: [['bridge', 5], ['rope', 3], ['vines', 2], ['pillar', 1], ['ptero', 2], ['redClaw', 2]],
  },
  // -------------------------------------------------------------- 5
  {
    key: 'caves', name: 'CRYSTAL CAVES', seconds: 55,
    sky: ['#08040e', '#0c0816', '#120c1e', '#161026', '#1a142c', '#1e1832', '#221c38'],
    tiles: { 1: '#5ac8d0', 2: '#3a7a90', 3: '#3a3050', 4: '#2a2038', 5: '#8af0f0', 6: '#1a1428', 7: '#4a4068' },
    ambient: 'dust', dark: 0.86, water: false, ceiling: true,
    layers: [
      (ctx, rng) => {
        Paint.rect(ctx, '#140e22', 0, 0, LAYER_W, 180);
        for (let i = 0; i < 500; i++) Paint.rect(ctx, rng() < 0.5 ? '#1c1430' : '#100a1a', Math.floor(rng() * LAYER_W), Math.floor(rng() * 180), 2, 1);
        for (let i = 0; i < 14; i++) Paint.rect(ctx, '#2a5a6a', Math.floor(rng() * LAYER_W), 30 + Math.floor(rng() * 110), 1, 2);
      },
      (ctx, rng) => {
        // stalactites & stalagmites silhouettes
        for (let i = 0; i < 30; i++) {
          const x = Math.floor(rng() * LAYER_W), w = 4 + Math.floor(rng() * 8), h = 14 + Math.floor(rng() * 40);
          const top = rng() < 0.5;
          Paint.wrap((px) => {
            for (let yy = 0; yy < h; yy++) {
              const ww = Math.max(1, Math.round(w * (1 - yy / h)));
              Paint.rect(ctx, '#251c3a', px + (w - ww) / 2, top ? yy : 180 - yy, ww, 1);
            }
          }, x);
        }
      },
      (ctx, rng) => {
        // near: glowing crystal clusters
        for (let i = 0; i < 10; i++) {
          const x = Math.floor(rng() * LAYER_W);
          Paint.wrap((px) => {
            for (let c = 0; c < 4; c++) {
              const h = 6 + Math.floor(rng() * 12), cx = px + c * 4 - 6;
              for (let yy = 0; yy < h; yy++) Paint.rect(ctx, yy < 2 ? '#c8ffff' : (c % 2 ? '#2a8aa8' : '#3ab0c8'), cx, 158 - h + yy, 3, 1);
            }
          }, x);
        }
      },
    ],
    live() {},
    ground: { side: ['#2a2238', '#251e33'], path: ['#14101e', '#120e1a'], rumble: ['#3a9ab0', '#5ad8e0'], lane: '#4a4068', chasm: '#05030a' },
    river: true,
    decor: [['crystal', 3, 4, 300, 2], ['mushroom', 3, 4, 240, 2], ['stalagmite', 4, 10, 300, 2.4]],
    decorDensity: 0.6,
    animals: [],
    pillar: 'cave',
    hills: 0.8,
    spawns: [['stalactite', 3], ['pillar', 3], ['bats', 3], ['rocks', 1], ['redClaw', 1], ['rope', 1]],
  },
];



// How fast each background layer scrolls sideways (far layers move less)
const PARALLAX = [0.08, 0.25, 0.5];

/* =====================================================================
   THE SKY TRACK (flying view)
   ---------------------------------------------------------------------
   The hero flies forward through the sky. Far below him, the land is a
   long strip made of short SEGMENTS (each with its biome, a gentle curve,
   hills, and a winding river). Things in the sky - columns, rope
   bridges, ropes, vines, rocks, enemies, coins - have a position:
     x - sideways (0 = centre)
     y - height above the ground (the hero flies at about 150..300)
     z - distance along the track
   DRAWING ("pseudo-3D", like early-90s scaling games):
     scale   = focal / distanceFromCamera
     screenX = centre + (x - cameraX) * scale
     screenY = horizon + (cameraY - y) * scale
   The land is painted row by row, then everything else is sorted
   far -> near and drawn as scaled sprites so near things cover far ones.
   ===================================================================== */

// ---------------------------------------------------------------------
// Colour helpers (used to blend biomes and to fade things into the haze)
// ---------------------------------------------------------------------
const Color = {
  cache: {},
  rgb(hex) {
    let c = this.cache[hex];
    if (!c) { const n = parseInt(hex.slice(1), 16); c = this.cache[hex] = [n >> 16, (n >> 8) & 255, n & 255]; }
    return c;
  },
  mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },
  css(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; },
};

// Do two 3D boxes {x0,x1,z0,z1,y0,y1} touch?
function overlap3(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0 && a.y0 < b.y1 && a.y1 > b.y0;
}
// The box of an obstacle
function obBox(o) { return { x0: o.x - o.w / 2, x1: o.x + o.w / 2, z0: o.z, z1: o.z + o.d, y0: o.y0, y1: o.y1 }; }

/* =====================================================================
   HAZARDS - things in the sky, placed by the generator.
   place(z, biome) returns a list of obstacles:
     { type, x, w (width), z, d (depth), y0..y1 (bottom..top height) }
   danger = the stretch of track (relative to z) that counts as "busy",
   so the next danger is kept a fair distance away. Every hazard leaves
   a way through: around a column, over or under a bridge or rope,
   between vines.
   To add a hazard: add it here, draw it in World.drawObstacle, and put
   its name in a biome's spawns list.
   ===================================================================== */
const HAZARDS = {
  // Tall columns rising from the land (trees, rock spires, sea stacks): fly AROUND them
  pillar: { danger: [-20, 40], place(z, biome) {
    const xs = Math.random() < 0.35 ? (() => { const a = rand(-125, -45); return [a, a + rand(115, 150)]; })() : [rand(-110, 110)];
    return xs.map(x => ({ type: 'pillar', style: biome.pillar, x, w: rand(26, 38), z: z + rand(-10, 10), d: 26, y0: 0, y1: rand(330, 390), hurts: true, seed: Math.random() * 100 }));
  } },
  // A rope bridge strung between two columns: fly OVER or UNDER it
  bridge: { danger: [-20, 50], place(z, biome) {
    const hb = rand(180, 245);
    return [
      { type: 'bridge', x: 0, w: 380, z, d: 14, y0: hb, y1: hb + 22, hurts: true, seed: Math.random() * 100 },
      { type: 'pillar', style: biome.pillar, x: -205, w: 40, z: z - 13, d: 40, y0: 0, y1: hb + 50, hurts: true, seed: 1 },
      { type: 'pillar', style: biome.pillar, x: 205, w: 40, z: z - 13, d: 40, y0: 0, y1: hb + 50, hurts: true, seed: 2 },
    ];
  } },
  // One or two ropes stretched across the sky: fly over, under or between
  rope: { danger: [-10, 30], place(z) {
    const hs = Math.random() < 0.4 ? [rand(165, 200), rand(245, 285)] : [rand(170, 280)];
    return hs.map(h => ({ type: 'rope', x: 0, w: 380, z, d: 6, y0: h - 3, y1: h + 3, hurts: true, seed: Math.random() * 100 }));
  } },
  // A high bridge with vines hanging down: weave BETWEEN the vines (or dive under them)
  vines: { danger: [-20, 50], place(z, biome) {
    const hb = rand(285, 305);
    const list = [{ type: 'bridge', x: 0, w: 380, z, d: 14, y0: hb, y1: hb + 22, hurts: true, seed: Math.random() * 100 }];
    for (let x = -150 + rand(0, 20); x < 160; x += rand(58, 72)) {
      list.push({ type: 'vine', x, w: 8, z: z + 4, d: 8, y0: hb - rand(55, 120), y1: hb, hurts: true, seed: Math.random() * 100 });
    }
    return list;
  } },
  // Floating boulders: dodge them or smash them with the club
  rocks: { danger: [-10, 60], place(z) {
    return Array.from({ length: randInt(2, 4) }, (_, i) => {
      const h = rand(165, 285);
      return { type: 'rock', x: rand(-110, 110), w: 24, z: z + i * 14, d: 20, y0: h - 12, y1: h + 12, hurts: true, breakable: true, seed: Math.random() * 100 };
    });
  } },
  // Cave stalactites hanging from the ceiling: fly under or around them
  stalactite: { danger: [-20, 40], place(z) {
    const xs = Math.random() < 0.4 ? [rand(-120, -20), rand(30, 120)] : [rand(-110, 110)];
    return xs.map(x => ({ type: 'stalactite', x, w: 32, z, d: 22, y0: rand(185, 250), y1: 460, hurts: true }));
  } },
};

/* =====================================================================
   WORLD - generates, updates and draws the land and the sky
   ===================================================================== */
const World = {
  segs: [], first: 0,          // land segments currently kept, and the index of segs[0]
  obstacles: [], decor: [], boundaries: [], bossZones: [],
  layers: {}, gen: null, bgX: 0, frame: 0, lightList: [],
  view: { camZ: 0, camX: 0, camY: 0 },
  fogRgb: [0, 0, 0],

  reset() {
    Object.assign(this, { segs: [], first: 0, obstacles: [], decor: [], boundaries: [], bossZones: [], bgX: 0 });
    this.gen = {
      z: 0, biome: 0, loop: 0, biomeStart: 0, biomeEnd: 0, lastDanger: -1e9,
      nextPowerupZ: CONFIG.powerups.firstAt, speed: CONFIG.startSpeed,
      curve: 0, curveTarget: 0, curveLeft: 0, elev: 0, slope: 0, slopeTarget: 0, slopeLeft: 0, riverPhase: rand(0, 6),
    };
    this.gen.biomeEnd = this.biomeLength(0);
    this.addPiece(1200, true);       // a calm start
  },

  biomeLength(i) { return BIOMES[i].seconds * CONFIG.biomeTimeScale * this.gen.speed; },
  segAt(z) { return this.segs[Math.floor(z / CONFIG.track.segLength) - this.first] || null; },
  elevationAt(z) {
    const s = this.segAt(z);
    if (!s) return 0;
    const k = (z - s.z) / CONFIG.track.segLength;
    return s.y1 + (s.y2 - s.y1) * k;
  },

  // ---------------- Generation ----------------
  ensure(camZ, speed) {
    const g = this.gen, T = CONFIG.track;
    g.speed = speed;
    // Enemies spawn far ahead (they fly toward you), so build well past the view
    while (g.z < camZ + T.drawDistance + 900) {
      if (g.z >= g.biomeEnd) {
        const from = g.biome;
        g.biome = (g.biome + 1) % BIOMES.length;
        if (g.biome === 0) g.loop++;
        g.biomeStart = g.z;
        g.biomeEnd = g.z + this.biomeLength(g.biome);
        this.boundaries.push({ z: g.z, from, to: g.biome, loop: g.loop });
        // Segments just before the boundary start blending into the new biome
        for (const s of this.segs) if (s.z >= g.z - T.transitionLength / 2) this.paintSegment(s);
        // Schedule the boss chase once per loop
        if (g.biome === CONFIG.boss.biome) {
          const start = g.z + (g.biomeEnd - g.z) * CONFIG.boss.atFraction;
          this.bossZones.push({ start, end: start + CONFIG.boss.seconds * speed * 1.15 + 400, done: false });
        }
      }
      const calm = this.bossZones.some(zn => g.z >= zn.start - 300 && g.z < zn.end);
      this.addPiece(randInt(300, 500), false, calm);
    }
    // Forget what is behind the camera
    const SEG = T.segLength;
    while (this.segs.length && (this.first + 1) * SEG < camZ - 40) { this.segs.shift(); this.first++; }
    this.obstacles = this.obstacles.filter(o => o.z + o.d > camZ - 20 && !o.gone && o.y1 > -20);
    this.decor = this.decor.filter(d => d.z > camZ);
    while (this.boundaries.length > 1 && this.boundaries[1].z < camZ - 2000) this.boundaries.shift();
  },

  addPiece(len, noPopulate, calm) {
    const g = this.gen, SEG = CONFIG.track.segLength;
    const n = Math.max(1, Math.round(len / SEG));
    const z0 = g.z;
    for (let k = 0; k < n; k++) this.pushSegment(calm);
    if (!noPopulate) this.populate(z0, g.z, calm);
  },

  pushSegment(calm) {
    const g = this.gen, SEG = CONFIG.track.segLength, biome = BIOMES[g.biome];
    // Curves and hills ease toward a target that changes every so often
    if (--g.curveLeft <= 0) { g.curveLeft = randInt(30, 90); g.curveTarget = calm ? 0 : pick([0, 0, 0.08, -0.08, 0.15, -0.15]); }
    if (--g.slopeLeft <= 0) { g.slopeLeft = randInt(20, 60); g.slopeTarget = rand(-1, 1) * (biome.hills || 0.5); }
    if (g.elev > 70) g.slopeTarget = -Math.abs(g.slopeTarget) - 0.3;
    if (g.elev < -40) g.slopeTarget = Math.abs(g.slopeTarget) + 0.3;
    g.curve += (g.curveTarget - g.curve) * 0.05;
    g.slope += (g.slopeTarget - g.slope) * 0.05;
    g.riverPhase += 0.012;
    const s = {
      i: Math.round(g.z / SEG), z: g.z, biome: g.biome, loop: g.loop,
      y1: g.elev, y2: g.elev + g.slope, curve: g.curve,
      rx: Math.sin(g.riverPhase) * 110 + Math.sin(g.riverPhase * 0.37 + 1) * 70,   // river centre
    };
    g.elev += g.slope;
    this.paintSegment(s);
    this.segs.push(s);
    this.addDecor(s);
    g.z += SEG;
  },

  // Work out a segment's colours (blending two biomes near a boundary)
  paintSegment(s) {
    const L = CONFIG.track.transitionLength;
    let from = s.biome, to = null, p = 0;
    for (const b of this.boundaries) if (Math.abs(s.z - b.z) < L / 2) { from = b.from; to = b.to; p = (s.z - (b.z - L / 2)) / L; }
    s.blend = { from, to, p };
    const A = BIOMES[from].ground, B = to !== null ? BIOMES[to].ground : null;
    const c = (key, i) => {
      const a = Color.rgb(i === undefined ? A[key] : A[key][i]);
      return B ? Color.mix(a, Color.rgb(i === undefined ? B[key] : B[key][i]), p) : a;
    };
    s.col = { side: [c('side', 0), c('side', 1)], path: [c('path', 0), c('path', 1)], rumble: [c('rumble', 0), c('rumble', 1)] };
    const flag = (prop) => { const v = (i) => (BIOMES[i][prop] ? 1 : 0); return (to === null ? v(from) : v(from) * (1 - p) + v(to) * p) > 0.5; };
    s.sea = flag('sea');
    s.river = flag('river');
  },

  // Scenery on the land below, animals, and clouds for one segment
  addDecor(s) {
    const biome = BIOMES[s.biome], T = CONFIG.track;
    const z = () => s.z + rand(0, T.segLength);
    if (biome.decor && Math.random() < biome.decorDensity) {
      const [sprite, , min, max, k] = weighted(biome.decor.map(e => [e, e[1]]));
      const side = Math.random() < 0.5 ? -1 : 1;
      // Along the river banks - or scattered anywhere over the open sea
      const x = s.sea ? rand(-700, 700) : s.rx + side * (T.riverHalf + rand(min, max));
      this.decor.push({ sprite, k: k * 1.5, z: z(), x, light: sprite === 'crystal' || sprite === 'mushroom' });
    }
    // A small herd of animals wandering across the land
    if (biome.animals.length && Math.random() < 0.035) {
      const sprite = weighted(biome.animals);
      const dir = Math.random() < 0.5 ? -1 : 1, x0 = rand(-350, 350), z0 = z();
      for (let i = 0, n = randInt(1, 3); i < n; i++) {
        this.decor.push({ sprite, animal: true, k: ANIMAL_SIZE[sprite] || 2, x: x0 + i * rand(25, 45) * -dir, z: z0 + rand(-20, 20), vx: dir * rand(12, 24), t: Math.random() * 3 });
      }
    }
    // Soft clouds: lots far below you, a few up at your height
    if (Math.random() < (biome.key === 'caves' ? 0 : 0.07)) {
      const high = Math.random() < 0.3;
      this.decor.push({ cloud: true, x: rand(-600, 600), y: high ? rand(330, 440) : rand(-120, 90), z: z(), k: rand(2, 4) });
    }
  },

  // Place enemies, sky hazards, coins and power-ups along a stretch of track,
  // keeping a minimum distance between dangers so every bit is passable.
  populate(z0, z1, calm) {
    const g = this.gen, biome = BIOMES[g.biome];
    if (typeof Tutorial !== 'undefined' && Tutorial.active) calm = true;
    const minGap = g.speed * Game.minHazardGap();
    let z = Math.max(z0 + 40, g.lastDanger + minGap * 0.8);
    while (z < z1) {
      if (z > g.nextPowerupZ) {
        Powerups.spawn(Powerups.choose(), rand(-90, 90), rand(170, 270), z);
        g.nextPowerupZ = z + rand(CONFIG.powerups.spacing[0], CONFIG.powerups.spacing[1]) * g.speed;
        z += 80;
        continue;
      }
      if (!calm && Math.random() < Game.density()) {
        const what = weighted(biome.spawns);
        const danger = this.placeThing(what, z, biome);
        if (danger) {
          g.lastDanger = danger[1];
          z = danger[1] + minGap * rand(1, 1.4);
          continue;
        }
      }
      if (Math.random() < CONFIG.coins.patternChance) z += Coins.pattern(z) + 40;
      else z += rand(50, 110);
    }
  },

  // Put one enemy or hazard at z. Returns its danger zone [z0, z1].
  placeThing(what, z, biome) {
    if (HAZARDS[what]) {
      const hz = HAZARDS[what];
      this.obstacles.push(...hz.place(z, biome));
      return [z + hz.danger[0], z + hz.danger[1]];
    }
    if (!ENEMY_TYPES[what]) return null;
    return Enemies.place(what, z, this.gen.speed);
  },

  // Which biome is at track position z (with blending across a boundary)
  blendAt(z) {
    const L = CONFIG.track.transitionLength;
    let last = null;
    for (const b of this.boundaries) {
      if (z >= b.z - L / 2 && z < b.z + L / 2) return { from: b.from, to: b.to, p: (z - (b.z - L / 2)) / L };
      if (b.z <= z) last = b;
    }
    return { from: last ? last.to : 0, to: null, p: 0 };
  },
  amountOf(prop, b) {
    const v = (i) => (typeof BIOMES[i][prop] === 'number' ? BIOMES[i][prop] : BIOMES[i][prop] ? 1 : 0);
    if (b.to === null) return v(b.from);
    return v(b.from) * (1 - b.p) + v(b.to) * b.p;
  },

  // ---------------- Update ----------------
  update(dt) {
    for (const d of this.decor) if (d.animal) { d.x += d.vx * dt; d.t += dt; }
    // Rocks knocked loose by the boss fall through the sky
    for (const o of this.obstacles) {
      if (o.type !== 'debris') continue;
      o.vy += 300 * dt;
      o.y0 -= o.vy * dt; o.y1 -= o.vy * dt;
      o.rot = (o.rot || 0) + dt * 4;
    }
  },

  // =================== DRAWING ===================
  layerCanvases(biome) {
    if (!this.layers[biome.key]) {
      const rng = makeRng(biome.key.length * 1013 + 7);
      this.layers[biome.key] = biome.layers.map((paint) => {
        const c = Sprites.makeCanvas(LAYER_W * 2, 360);   // painted at 2x for smoother edges
        const ctx = c.getContext('2d');
        ctx.scale(2, 2);
        paint(ctx, rng);
        return c;
      });
    }
    return this.layers[biome.key];
  },

  // Sky bands + parallax layers. dy shifts the layers so their skyline
  // meets the horizon; layerCount 2 skips the near layer (title uses all 3).
  drawBiomeBackground(ctx, bi, scrollX, t, dy = 0, layerCount = 3) {
    const biome = BIOMES[bi];
    const skyH = dy ? CONFIG.track.horizon + 4 : 150;
    // A smooth sky gradient through the biome's sky colours
    const g = ctx.createLinearGradient(0, 0, 0, skyH);
    biome.sky.forEach((c, i) => g.addColorStop(i / (biome.sky.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CONFIG.width, skyH);
    Paint.rect(ctx, biome.sky[biome.sky.length - 1], 0, skyH, CONFIG.width, CONFIG.height - skyH);
    const layers = this.layerCanvases(biome);
    ctx.save();
    ctx.translate(0, dy);
    for (let i = 0; i < layerCount; i++) {
      // ((a % n) + n) % n keeps the offset positive even when the scroll is negative
      const off = -((((scrollX * PARALLAX[i]) % LAYER_W) + LAYER_W) % LAYER_W);
      ctx.drawImage(layers[i], off, 0, LAYER_W, 180);
      ctx.drawImage(layers[i], off + LAYER_W, 0, LAYER_W, 180);
      biome.live(ctx, scrollX, t, i, dy);
    }
    ctx.restore();
  },

  drawBackground(ctx, t) {
    const b = this.blendAt(this.view.camZ + CONFIG.track.camBehind);
    // Fly higher and the distant skyline sinks a little
    const dy = CONFIG.track.horizon - 104 + (this.view.camY - 260) * 0.08;
    const scroll = this.bgX + this.view.camX * 0.4;
    this.drawBiomeBackground(ctx, b.from, scroll, t, dy, 2);
    if (b.to !== null && b.p > 0) {
      ctx.globalAlpha = b.p;
      this.drawBiomeBackground(ctx, b.to, scroll, t, dy, 2);
      ctx.globalAlpha = 1;
    }
  },

  // Set up the camera for this frame
  beginFrame(camZ, camX, camY) {
    const T = CONFIG.track;
    Object.assign(this.view, { camZ, camX, camY });
    this.lightList = [];
    // Far-away things fade into the colour of the sky at the horizon
    const b = this.blendAt(camZ + T.camBehind);
    const fog = (i) => Color.rgb(BIOMES[i].sky[BIOMES[i].sky.length - 1]);
    this.fogRgb = b.to === null ? fog(b.from) : Color.mix(fog(b.from), fog(b.to), b.p);
  },

  // Paint the land far below, near to far, one thin screen row at a time.
  drawRoad(ctx, t) {
    const T = CONFIG.track, SEG = T.segLength, H = CONFIG.height, v = this.view;
    this.frame++;
    const i0 = Math.floor(v.camZ / SEG) - this.first;
    const base = this.segs[i0];
    if (!base) return;
    let x = 0, dx = -base.curve * ((v.camZ - base.z) / SEG);
    let maxY = H;
    const n = Math.ceil(T.drawDistance / SEG);
    for (let k = 0; k < n; k++) {
      const s = this.segs[i0 + k];
      if (!s) break;
      s.px1 = x; s.px2 = x + dx; x += dx; dx += s.curve;
      s.frame = this.frame;
      s.clip = maxY;
      const z1 = s.z - v.camZ, z2 = z1 + SEG;
      if (z2 <= T.nearClip) continue;
      const za = Math.max(T.nearClip, z1), ka = (za - z1) / SEG;
      const sc1 = T.focal / za, sc2 = T.focal / z2;
      const ya = s.y1 + (s.y2 - s.y1) * ka, xa = s.px1 + (s.px2 - s.px1) * ka;
      // The land lies groundDepth below the flying height, so it looks far away
      const sy1 = T.horizon + (v.camY - ya + T.groundDepth) * sc1, sy2 = T.horizon + (v.camY - s.y2 + T.groundDepth) * sc2;
      if (sy2 < maxY && sy1 > sy2) {
        const sx1 = CONFIG.width / 2 + (xa - v.camX) * sc1, sx2 = CONFIG.width / 2 + (s.px2 - v.camX) * sc2;
        const fog = clamp((z1 - T.fogStart) / (T.drawDistance - T.fogStart), 0, 1) * T.fogMax;
        this.drawSegmentRows(ctx, s, sy1, sy2, sx1, sx2, sc1, sc2, maxY, fog, t);
        maxY = Math.min(maxY, sy2);
      }
    }
  },

  drawSegmentRows(ctx, s, sy1, sy2, sx1, sx2, sc1, sc2, maxY, fog, t) {
    const T = CONFIG.track, W = CONFIG.width, step = 1 / CONFIG.renderScale;
    const stripe = Math.floor(s.i / 4) % 2;
    // A little haze is always mixed in: the land is far below us
    const haze = 0.25 + fog * 0.75;
    const fogged = (c) => Color.css(Color.mix(c, this.fogRgb, haze));
    const water = (s.i + Math.floor(t * 4)) % 4 < 2;
    const side = fogged(s.sea ? Color.rgb(water ? '#2a6aa8' : '#2664a2') : s.col.side[stripe]);
    const path = fogged(s.col.path[water ? 0 : 1]), bank = fogged(s.col.rumble[stripe]);
    const yTop = Math.max(sy2, 0), yBot = Math.min(sy1, maxY);
    for (let y = Math.floor(yTop / step) * step; y < yBot; y += step) {
      const k = (sy1 - y) / (sy1 - sy2);                       // 0 = near edge, 1 = far edge
      const sc = sc1 + (sc2 - sc1) * k, cx = sx1 + (sx2 - sx1) * k;
      ctx.fillStyle = side;
      ctx.fillRect(0, y, W, step + 0.05);
      if (s.river) {
        const rc = cx + s.rx * sc, rw = T.riverHalf * sc, bw = (T.riverHalf + 10) * sc;
        ctx.fillStyle = bank; ctx.fillRect(rc - bw, y, bw * 2, step + 0.05);
        ctx.fillStyle = path; ctx.fillRect(rc - rw, y, rw * 2, step + 0.05);
      }
      // Sparkles on water
      if ((s.sea || s.river) && ((s.i * 7 + Math.floor(y * 3) + Math.floor(t * 6)) % 23 === 0)) {
        ctx.fillStyle = 'rgba(230,245,255,0.7)';
        const wx = s.sea ? ((s.i * 97 + y * 53 + t * 20) % W) : cx + s.rx * sc + Math.sin(s.i + y) * T.riverHalf * sc * 0.8;
        ctx.fillRect(wx, y, Math.max(0.6, 5 * sc), step);
      }
    }
  },

  // Project a point (x sideways, y height, z along the track) to the screen
  project(x, y, z) {
    const v = this.view, T = CONFIG.track;
    const zr = z - v.camZ;
    if (zr < T.nearClip || zr > T.drawDistance) return null;
    const s = this.segAt(z);
    let ox = 0, clip = CONFIG.height;
    if (s && s.frame === this.frame) {
      ox = s.px1 + (s.px2 - s.px1) * ((z - s.z) / T.segLength);
      clip = s.clip;
    }
    const sc = T.focal / zr;
    return { sx: CONFIG.width / 2 + (ox + x - v.camX) * sc, sy: T.horizon + (v.camY - y) * sc, s: sc, clip, zr };
  },
  // Things that sit on the land use the land's height there
  groundY(z) { return this.elevationAt(z) - CONFIG.track.groundDepth; },

  // How big a sprite looks at a projection (1 = its natural size at the hero's distance)
  zoom(p) { return p.s * CONFIG.track.camBehind / CONFIG.track.focal; },
  // Far-away things fade in gently instead of popping into view
  fade(p) { return clamp((CONFIG.track.drawDistance - p.zr) / 250, 0, 1); },

  // Draw a sprite with its bottom-centre at (x, y, z). k = extra size.
  // opts: { flipY, squash, noClip, alpha, center (anchor at its middle) }
  sprite(ctx, img, x, y, z, k = 1, opts = {}) {
    const p = this.project(x, y, z);
    if (!p) return null;
    const sc = this.zoom(p) * k;
    const lw = img.lw || img.width, lh = img.lh || img.height;
    const w = lw * sc, hh = lh * sc * (opts.squash || 1);
    const dx = p.sx - w / 2, dy = opts.center ? p.sy - hh / 2 : p.sy - hh;
    const clip = opts.noClip ? CONFIG.height : p.clip;
    if (dy >= clip || dx > CONFIG.width || dx + w < 0 || w < 0.3) return p;
    const vis = Math.min(hh, clip - dy);
    if (vis <= 0) return p;
    ctx.globalAlpha = this.fade(p) * (opts.alpha === undefined ? 1 : opts.alpha);
    if (opts.flipY) {
      ctx.save();
      ctx.translate(dx, dy + hh);
      ctx.scale(1, -1);
      ctx.drawImage(img, 0, 0, w, hh);
      ctx.restore();
    } else {
      ctx.drawImage(img, 0, 0, img.width, img.height * (vis / hh), dx, dy, w, vis);
    }
    ctx.globalAlpha = 1;
    return p;
  },

  img(name, frame = 0, flipped = false) {
    const s = Sprites.sheets[name];
    const list = flipped ? s.flipped : s.frames;
    return list[((frame % list.length) + list.length) % list.length];
  },

  // Add the world's drawable things to the list
  collect(list) {
    for (const d of this.decor) list.push({ z: d.z, draw: (ctx, t) => this.drawDecor(ctx, d, t) });
    for (const o of this.obstacles) list.push({ z: o.z + o.d / 2, draw: (ctx, t) => this.drawObstacle(ctx, o, t) });
  },

  drawDecor(ctx, d, t) {
    if (d.cloud) {
      const p = this.project(d.x, d.y, d.z);
      if (!p) return;
      const sc = this.zoom(p) * d.k, w = Sprites.cloud.lw * sc, h = Sprites.cloud.lh * sc;
      ctx.globalAlpha = this.fade(p) * clamp((p.zr - 160) / 200, 0, 1) * (d.y > this.view.camY ? 0.7 : 0.85);
      ctx.drawImage(Sprites.cloud, p.sx - w / 2, p.sy - h / 2, w, h);
      ctx.globalAlpha = 1;
      return;
    }
    const gy = this.groundY(d.z);
    if (d.animal) {
      const frame = Math.floor(d.t * 4) % 2;
      this.sprite(ctx, this.img(d.sprite, frame, d.vx < 0), d.x, gy, d.z, d.k);
      return;
    }
    const p = this.sprite(ctx, this.img(d.sprite), d.x, gy, d.z, d.k);
    if (p && d.light) this.lightList.push([p.sx, p.sy - 6 * p.s, 40 * p.s]);
  },

  // A filled shape from screen points, clipped so hills can hide its bottom
  poly(ctx, pts, color, clip) {
    ctx.save();
    if (clip < CONFIG.height) { ctx.beginPath(); ctx.rect(0, 0, CONFIG.width, clip); ctx.clip(); }
    ctx.fillStyle = color;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  drawObstacle(ctx, o, t) {
    switch (o.type) {
      case 'pillar': return this.drawPillar(ctx, o, t);
      case 'bridge': return this.drawBridge(ctx, o, t);
      case 'rope': {
        const a = this.project(-o.w / 2, (o.y0 + o.y1) / 2, o.z + 3), b = this.project(o.w / 2, (o.y0 + o.y1) / 2, o.z + 3);
        if (!a || !b) return;
        ctx.globalAlpha = this.fade(a);
        this.drawRope(ctx, a, b, Math.max(0.8, 3 * a.s), 6 * a.s, '#c8a46a', '#6a4a22');
        ctx.globalAlpha = 1;
        return;
      }
      case 'vine': {
        const top = this.project(o.x, o.y1, o.z), bot = this.project(o.x + Math.sin(t * 1.5 + o.seed) * 4, o.y0, o.z);
        if (!top || !bot) return;
        ctx.globalAlpha = this.fade(top);
        ctx.strokeStyle = '#2e6a2c'; ctx.lineWidth = Math.max(0.8, 4 * top.s); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(top.sx, top.sy); ctx.quadraticCurveTo(top.sx, (top.sy + bot.sy) / 2, bot.sx, bot.sy); ctx.stroke();
        ctx.fillStyle = '#5aae46';
        for (let i = 1; i < 6; i++) {
          const k = i / 6, lx = top.sx + (bot.sx - top.sx) * k * k, ly = top.sy + (bot.sy - top.sy) * k;
          ctx.beginPath(); ctx.ellipse(lx + (i % 2 ? 3 : -3) * top.s, ly, 4 * top.s, 2 * top.s, i % 2 ? 0.5 : -0.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
        return;
      }
      case 'rock':
      case 'debris': {
        const p = this.project(o.x, (o.y0 + o.y1) / 2, o.z + o.d / 2);
        if (!p) return;
        const img = this.img('boulder'), sz = img.lw * this.zoom(p) * 1.6;
        ctx.save();
        ctx.globalAlpha = this.fade(p);
        ctx.translate(p.sx, p.sy);
        ctx.rotate(o.rot || o.seed || 0);
        ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
        if (o.type === 'rock') {   // a tuft of grass on top: these are bits of floating land
          ctx.globalAlpha = this.fade(p);
          Paint.circle(ctx, '#5aa040', p.sx - sz * 0.1, p.sy - sz * 0.42, sz * 0.18);
          ctx.globalAlpha = 1;
        }
        return;
      }
      case 'stalactite': {
        const a = this.project(o.x - o.w / 2, o.y1, o.z), b = this.project(o.x + o.w / 2, o.y1, o.z), tip = this.project(o.x, o.y0, o.z);
        if (!a || !b || !tip) return;
        ctx.globalAlpha = this.fade(a);
        this.poly(ctx, [[a.sx, a.sy], [b.sx, b.sy], [tip.sx, tip.sy]], '#2e2440', CONFIG.height);
        this.poly(ctx, [[a.sx, a.sy], [a.sx + (b.sx - a.sx) * 0.35, a.sy], [tip.sx, tip.sy]], '#463a5e', CONFIG.height);
        Paint.circle(ctx, '#7af0ff', tip.sx, tip.sy - 3 * tip.s, Math.max(0.8, 3 * tip.s));
        ctx.globalAlpha = 1;
        this.lightList.push([tip.sx, tip.sy, 30 * tip.s]);
        return;
      }
    }
  },

  // A rope as a sagging curve between two screen points
  drawRope(ctx, a, b, width, sag, color, dark) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = dark; ctx.lineWidth = width + 1;
    ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.quadraticCurveTo((a.sx + b.sx) / 2, (a.sy + b.sy) / 2 + sag * 2, b.sx, b.sy); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.quadraticCurveTo((a.sx + b.sx) / 2, (a.sy + b.sy) / 2 + sag * 2, b.sx, b.sy); ctx.stroke();
  },

  // Columns: tree trunks, rock spires, sea stacks, cave pillars
  PILLAR_COLORS: {
    tree:  { body: '#6a4a2a', light: '#8a6a3e', dark: '#4a3018', top: '#3e8a3a', top2: '#5aae46' },
    snow:  { body: '#7a7886', light: '#9a98a8', dark: '#55536a', top: '#eef4fa', top2: '#ffffff' },
    stack: { body: '#5e6a6a', light: '#7a8886', dark: '#3e4a4a', top: '#5aa05a', top2: '#7cc262' },
    rock:  { body: '#8a4e3a', light: '#a8684a', dark: '#5a3028', top: '#a0603c', top2: '#c07a4a' },
    cave:  { body: '#3a3050', light: '#4e4468', dark: '#241c34', top: '#3a3050', top2: '#5ad8e0' },
  },
  drawPillar(ctx, o, t) {
    const gy = this.groundY(o.z);
    const bl = this.project(o.x - o.w / 2, gy, o.z), br = this.project(o.x + o.w / 2, gy, o.z);
    const tl = this.project(o.x - o.w * 0.38, o.y1, o.z), tr = this.project(o.x + o.w * 0.38, o.y1, o.z);
    if (!bl || !br || !tl || !tr) return;
    const c = this.PILLAR_COLORS[o.style] || this.PILLAR_COLORS.rock;
    ctx.globalAlpha = this.fade(bl);
    const clip = bl.clip;
    // Body with a lit left side and a shaded right side
    this.poly(ctx, [[bl.sx, bl.sy], [br.sx, br.sy], [tr.sx, tr.sy], [tl.sx, tl.sy]], c.body, clip);
    const lx = (k, p, q) => p.sx + (q.sx - p.sx) * k;
    this.poly(ctx, [[bl.sx, bl.sy], [lx(0.28, bl, br), bl.sy], [lx(0.28, tl, tr), tl.sy], [tl.sx, tl.sy]], c.light, clip);
    this.poly(ctx, [[lx(0.75, bl, br), br.sy], [br.sx, br.sy], [tr.sx, tr.sy], [lx(0.75, tl, tr), tr.sy]], c.dark, clip);
    // Bands of texture up the column
    ctx.save();
    if (clip < CONFIG.height) { ctx.beginPath(); ctx.rect(0, 0, CONFIG.width, clip); ctx.clip(); }
    ctx.strokeStyle = c.dark; ctx.lineWidth = Math.max(0.5, 1.5 * bl.s);
    for (let h = 30 + (o.seed % 20); h < o.y1 - 10; h += 34) {
      const p = this.project(o.x - o.w * 0.44, h, o.z), q = this.project(o.x + o.w * 0.2, h + 6, o.z);
      if (p && q) { ctx.beginPath(); ctx.moveTo(p.sx, p.sy); ctx.lineTo(q.sx, q.sy); ctx.stroke(); }
    }
    ctx.restore();
    // The top: a leafy canopy, a snow cap, grass, or a glowing crystal
    const top = this.project(o.x, o.y1, o.z), r = (tr.sx - tl.sx);
    if (o.style === 'tree') {
      for (const [ox, oy, rr, col] of [[-0.7, 0.1, 0.8, c.top], [0.7, 0.15, 0.75, c.top], [0, -0.35, 0.95, c.top], [-0.2, -0.1, 0.55, c.top2], [0.35, -0.5, 0.4, c.top2]]) {
        Paint.circle(ctx, col, top.sx + ox * r * 1.3, top.sy + oy * r, rr * r * 1.1);
      }
    } else if (o.style === 'cave') {
      this.poly(ctx, [[tl.sx, tl.sy], [tr.sx, tr.sy], [top.sx, top.sy - r * 1.2]], c.body, CONFIG.height);
      Paint.circle(ctx, '#7af0ff', top.sx + r * 0.3, top.sy + r * 0.8, Math.max(0.8, r * 0.18));
      this.lightList.push([top.sx, top.sy + r * 0.8, r * 2.2]);
    } else {
      ctx.fillStyle = c.top;
      ctx.beginPath(); ctx.ellipse(top.sx, top.sy, r * 0.62, Math.max(0.8, r * 0.22), 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.top2;
      ctx.beginPath(); ctx.ellipse(top.sx - r * 0.12, top.sy - r * 0.05, r * 0.32, Math.max(0.5, r * 0.1), 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  },

  // A rope bridge: wooden deck, hand ropes and the little ropes holding it up
  drawBridge(ctx, o, t) {
    const L = -o.w / 2 + 25, R = o.w / 2 - 25, yd = o.y0, yr = o.y0 + 20;
    const nl = this.project(L, yd, o.z), nr = this.project(R, yd, o.z);
    const fl = this.project(L, yd, o.z + o.d), fr = this.project(R, yd, o.z + o.d);
    if (!nl || !nr || !fl || !fr) return;
    ctx.globalAlpha = this.fade(nl);
    const sag = 10 * nl.s;
    const mid = (p, q, k) => [p.sx + (q.sx - p.sx) * k, p.sy + (q.sy - p.sy) * k + Math.sin(k * Math.PI) * sag];
    // Deck: we see its top or its underside depending on whether we're above it
    const thick = 5 * nl.s;
    const nearEdge = [], farEdge = [];
    for (let i = 0; i <= 12; i++) { nearEdge.push(mid(nl, nr, i / 12)); farEdge.push(mid(fl, fr, i / 12)); }
    const above = this.view.camY > yd;
    this.poly(ctx, nearEdge.concat(farEdge.slice().reverse()), above ? '#a07848' : '#5a3a1c', CONFIG.height);
    this.poly(ctx, nearEdge.concat(nearEdge.slice().reverse().map(([x, y]) => [x, y + thick])), '#6a4422', CONFIG.height);
    // Plank lines
    ctx.strokeStyle = '#4a3018'; ctx.lineWidth = Math.max(0.4, 1 * nl.s);
    for (let i = 0; i <= 24; i++) {
      const a = mid(nl, nr, i / 24), b = mid(fl, fr, i / 24);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(above ? b[0] : a[0], above ? b[1] : a[1] + thick); ctx.stroke();
    }
    // Hand ropes and the hangers between them and the deck
    const rl = this.project(L, yr, o.z), rr = this.project(R, yr, o.z);
    if (rl && rr) {
      ctx.strokeStyle = '#a0824e'; ctx.lineWidth = Math.max(0.4, 1 * nl.s);
      for (let i = 1; i < 12; i++) {
        const a = mid(rl, rr, i / 12), b = nearEdge[i];
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      this.drawRope(ctx, rl, rr, Math.max(0.8, 2.4 * nl.s), sag / 2, '#c8a46a', '#6a4a22');
    }
    ctx.globalAlpha = 1;
  },
};

// How big each kind of animal on the land looks
const ANIMAL_SIZE = { bronto: 5, mammoth: 3.8, stego: 3.6, trike: 3.2, raptor: 2.8 };
