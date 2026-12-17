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
const LAYER_RES = 3;      // background layers are painted at 3x for crisp edges

// ---------------------------------------------------------------------
// Painting helpers for backgrounds: smooth vector shapes
// ---------------------------------------------------------------------
const Paint = {
  rect(ctx, c, x, y, w, h) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); },
  // Draw a shape 3 times so it wraps seamlessly around the tile edge.
  wrap(fn, x) { fn(x); fn(x - LAYER_W); fn(x + LAYER_W); },
  // A volcano cone with lava streams and a glowing crater. vx = its middle; its crater is at y = 42 + dy.
  volcano(ctx, vx, colors, dy = 0) {
    ctx.save(); ctx.translate(0, dy);
    const cone = () => {
      ctx.beginPath();
      ctx.moveTo(vx - 104, 160); ctx.quadraticCurveTo(vx - 40, 112, vx - 13, 43);
      ctx.quadraticCurveTo(vx, 39.5, vx + 13, 43); ctx.quadraticCurveTo(vx + 40, 112, vx + 104, 160);
      ctx.closePath();
    };
    cone(); ctx.fillStyle = Paint.vgrad(ctx, 40, 160, colors); ctx.fill();
    // shaded left flank, and soft ridges down the slope
    ctx.save(); cone(); ctx.clip();
    ctx.fillStyle = 'rgba(40,24,44,0.35)';
    ctx.beginPath(); ctx.moveTo(vx - 110, 165); ctx.lineTo(vx - 6, 40); ctx.quadraticCurveTo(vx - 18, 110, vx - 30, 165); ctx.fill();
    ctx.strokeStyle = 'rgba(30,18,34,0.25)'; ctx.lineWidth = 1.2;
    for (const s of [-60, -30, 25, 55]) { ctx.beginPath(); ctx.moveTo(vx + s * 0.15, 50); ctx.quadraticCurveTo(vx + s * 0.5, 100, vx + s * 1.2, 165); ctx.stroke(); }
    // lava streams with a glow
    ctx.shadowColor = '#ff7a2a'; ctx.shadowBlur = 4; ctx.lineCap = 'round';
    for (const [sx, len, dir] of [[-3, 30, -1], [4, 22, 1], [-9, 14, -1]]) {
      ctx.strokeStyle = '#e2582a'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(vx + sx, 44);
      ctx.bezierCurveTo(vx + sx + dir * 2, 44 + len * 0.3, vx + sx - dir * 2, 44 + len * 0.6, vx + sx + dir * len * 0.35, 44 + len); ctx.stroke();
      ctx.strokeStyle = '#ffc25a'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    ctx.restore();
    // the glowing crater
    const g = ctx.createRadialGradient(vx, 42, 0, vx, 42, 16);
    g.addColorStop(0, 'rgba(255,200,90,0.9)'); g.addColorStop(0.4, 'rgba(255,120,40,0.45)'); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(vx, 42, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.ellipse(vx, 42.6, 12, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.ellipse(vx, 42.2, 6, 1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },
  // The same volcano as a picture of 220 x 140 units, with its crater at (110, 18)
  volcanoCanvas(colors) {
    const key = colors.join();
    if (!this.cones[key]) {
      const c = Sprites.makeCanvas(220 * LAYER_RES, 140 * LAYER_RES), x = c.getContext('2d');
      x.scale(LAYER_RES, LAYER_RES);
      this.volcano(x, 110, colors, -24);
      this.cones[key] = c;
    }
    return this.cones[key];
  },
  cones: {},
  // A tileable wavy ridge line: returns the height at column x.
  ridge(x, base, waves) {
    let y = base;
    for (const [amp, k, ph] of waves) y += amp * Math.sin((x / LAYER_W) * Math.PI * 2 * k + ph);
    return y;
  },
  ridgePath(ctx, base, waves, bottom = 180) {
    ctx.beginPath();
    ctx.moveTo(0, bottom);
    for (let x = 0; x <= LAYER_W; x += 1) ctx.lineTo(x, this.ridge(x, base, waves));
    ctx.lineTo(LAYER_W, bottom);
    ctx.closePath();
  },
  // Fill everything below a ridge line (a colour, or [top, bottom] for a gradient)
  ridgeFill(ctx, color, base, waves) {
    this.ridgePath(ctx, base, waves);
    ctx.fillStyle = Array.isArray(color) ? this.vgrad(ctx, base - 25, 180, color) : color;
    ctx.fill();
  },
  // A light rim along the top of a ridge
  ridgeRim(ctx, color, base, waves, width = 1) {
    ctx.beginPath();
    for (let x = 0; x <= LAYER_W; x += 1) { const y = this.ridge(x, base, waves) + width * 0.5; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  },
  vgrad(ctx, y0, y1, cols) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c));
    return g;
  },
  circle(ctx, c, cx, cy, r) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.3, r), 0, Math.PI * 2);
    ctx.fill();
  },
  // A palm tree: curved tapering trunk and drooping leaf-shaped fronds
  palm(ctx, x, y, h, trunk, leaf, leafDark) {
    const bend = 6, tx = x + bend + 1.5, ty = y - h;
    ctx.fillStyle = trunk;
    ctx.beginPath();
    ctx.moveTo(x - 1.6, y); ctx.quadraticCurveTo(x - 0.5, y - h * 0.55, tx - 1, ty);
    ctx.lineTo(tx + 1, ty); ctx.quadraticCurveTo(x + 2.5, y - h * 0.55, x + 1.8, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = leafDark; ctx.lineWidth = 0.6;
    for (let i = 5; i < h - 2; i += 4) {
      const k = i / h, cx = x + (tx - x) * k * k * 0.9 + 0.2;
      ctx.beginPath(); ctx.moveTo(cx - 1.4, y - i); ctx.lineTo(cx + 1.4, y - i - 0.6); ctx.stroke();
    }
    const fronds = [[Math.PI, 17, 7], [Math.PI * 1.2, 14, 3], [Math.PI * 1.5, 9, 0], [Math.PI * 1.78, 14, 3], [0, 17, 7], [Math.PI * 0.12, 14, 10], [Math.PI * 0.88, 14, 10]];
    for (const [a, len, droop] of fronds) {
      const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len + droop;
      const mx = tx + Math.cos(a) * len * 0.5, my = ty + Math.sin(a) * len * 0.5 - 3.2;
      const nx = -Math.sin(a) * 2.6, ny = Math.cos(a) * 2.6;
      ctx.fillStyle = leaf;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(mx + nx, my + ny - 1.2, ex, ey);
      ctx.quadraticCurveTo(mx - nx, my - ny + 2, tx, ty);
      ctx.fill();
      ctx.strokeStyle = leafDark; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    }
  },
  // A fern: curved leaf blades fanning out
  fern(ctx, x, y, size, c1, c2) {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.08 + i * 0.14), len = size * (i === 3 ? 1.05 : 0.85 + (i % 2) * 0.1);
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len * 0.9;
      const mx = x + Math.cos(a) * len * 0.5, my = y + Math.sin(a) * len * 0.5 - 2;
      ctx.fillStyle = i % 2 ? c1 : c2;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(mx - Math.sin(a) * 2.4, my + Math.cos(a) * 2.4, ex, ey);
      ctx.quadraticCurveTo(mx + Math.sin(a) * 2.4, my - Math.cos(a) * 2.4, x, y);
      ctx.fill();
    }
  },
  // A pine tree: three soft tiers with a shaded right side
  pine(ctx, x, y, h, c1, c2) {
    ctx.fillStyle = c2; ctx.fillRect(x - 0.8, y - 3, 1.6, 6);
    for (let t = 0; t < 3; t++) {
      const top = y - h + t * h * 0.24, bot = y - h * 0.42 + t * h * 0.24, half = h * (0.2 + t * 0.09);
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.moveTo(x, top);
      ctx.quadraticCurveTo(x - half * 0.35, (top + bot) / 2, x - half, bot);
      ctx.quadraticCurveTo(x, bot - h * 0.06, x + half, bot);
      ctx.quadraticCurveTo(x + half * 0.35, (top + bot) / 2, x, top);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.quadraticCurveTo(x + half * 0.35, (top + bot) / 2, x + half, bot); ctx.quadraticCurveTo(x + half * 0.4, bot - h * 0.04, x, bot - h * 0.03); ctx.fill();
    }
  },
  // A soft cartoon cloud made of overlapping circles
  puffCloud(ctx, x, y, s, light, shade) {
    ctx.fillStyle = shade;
    for (const [dx, dy, r] of [[-1.4, 0.4, 0.75], [0, 0, 1], [1.3, 0.3, 0.8], [0.5, 0.5, 0.85]]) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s + 1.2, r * s, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = light;
    for (const [dx, dy, r] of [[-1.4, 0.4, 0.75], [0, 0, 1], [1.3, 0.3, 0.8], [0.5, 0.5, 0.85]]) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); ctx.fill(); }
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
    // Weather (see weather.js). The first jungle of a run is calm; from the second time round it storms and the volcano erupts.
    weather: { fromLoop: 1, gloom: 0.75, rain: 1, thunder: true, eruption: true, tint: [34, 44, 58] },
    volcano: { x: [210], y: 42 },                         // where the volcano's crater is, in the far layer
    layers: [
      // FAR: misty hills and the smoking volcano
      (ctx, rng) => {
        Paint.ridgeFill(ctx, ['#7e9eac', '#6a8a9a'], 112, [[10, 2, 0.4], [6, 5, 1.2], [3, 11, 2]]);
        // The volcano (drawn wrapped so the tile is seamless). It erupts in later loops: see weather.js
        Paint.wrap((vx) => Paint.volcano(ctx, vx, ['#7a5a72', '#5e4658', '#4a3a50']), 210);
        Paint.ridgeFill(ctx, ['#628698', '#55788a'], 128, [[6, 3, 2.2], [4, 7, 0.3], [2, 17, 1]]);
      },
      // MID: jungle canopy and palm silhouettes
      (ctx, rng) => {
        Paint.ridgeFill(ctx, ['#3a7a56', '#2f6a4a'], 118, [[8, 4, 0.1], [5, 9, 2.1], [3, 19, 0.7]]);
        Paint.ridgeRim(ctx, 'rgba(140,210,150,0.35)', 118, [[8, 4, 0.1], [5, 9, 2.1], [3, 19, 0.7]], 1.2);
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(rng() * LAYER_W);
          Paint.wrap((px) => Paint.palm(ctx, px, 125, 40 + Math.floor(rng() * 20), '#3a4a2a', '#2f6a4a', '#24523a'), x);
        }
        Paint.ridgeFill(ctx, ['#2e6a48', '#225236'], 138, [[5, 5, 1.1], [3, 13, 0.2]]);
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
          const x = ((i * 97 + 30 - off) % 400 + 400) % 400 - 40;
          const len = 30 + (i * 37) % 40;
          const sway = Math.sin(t * 1.5 + i) * 4;
          ctx.strokeStyle = '#2e6a2c'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x, -2); ctx.quadraticCurveTo(x + sway * 0.2, len * 0.5, x + sway, len); ctx.stroke();
          for (let y = 6; y < len; y += 7) {
            const k = y / len, lx = x + sway * k * k;
            ctx.fillStyle = (y / 7) % 2 < 1 ? '#5aae46' : '#3e8a34';
            ctx.beginPath(); ctx.ellipse(lx + ((y / 7) % 2 < 1 ? 2 : -2), y, 2.4, 1.1, (y / 7) % 2 < 1 ? 0.5 : -0.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    },
    // ---- Flying view ----
    // The land far below: two stripe colours, and a river winding through it (path) with its banks (rumble)
    ground: { side: ['#4e9a32', '#438a2c'], path: ['#3a8ab8', '#347eaa'], rumble: ['#c8b070', '#b8a060'], lane: '#8ac8e8', chasm: '#140c0a' },
    river: true,
    // Things on the land below: [sprite, weight, min distance, max distance from the river, size]
    decor: [['palm', 4, 10, 420, 1.8], ['fern', 3, 4, 300, 1.6], ['bush', 3, 6, 360, 1.6]],
    decorDensity: 0.7,
    animals: [['bronto', 3], ['stego', 2], ['trike', 1], ['raptor', 1]],   // walking around down there
    pillar: 'tree',
    // ---- The look of the land from the air ----
    haze: '#a9d0b2',                                     // far-away land fades into this colour
    sun: { x: 0.2, y: 30, r: 9, core: '#fff8d2', glow: '255,238,160' },
    // Groups of scenery scattered over the whole land: each is a list of [sprite, how many, size]
    clumps: [[['palm', 5, 1], ['fern', 5, 1], ['bush', 3, 1]], [['palm', 2, 1.1], ['bush', 6, 1]], [['palm', 8, 0.95], ['fern', 3, 1]]],
    clumpDensity: 0.5,
    // Flat patches of colour on the ground: [colour, weight, rim colour (ponds)]
    patches: [['#3f8c2c', 4], ['#66b43c', 3], ['#7cc44c', 2], ['#3a8ab8', 1, '#c8b070']],                                                         // what the tall columns look like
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
    weather: { gloom: 0.8, snow: 1, thunder: true, tint: [44, 52, 78] },          // a snowstorm with lightning
    layers: [
      (ctx, rng) => {
        // Far snowy peaks: a smooth ridge with snow caps that drip down the slopes
        const W = [[18, 3, 0.5], [12, 7, 2.0], [6, 13, 1.3]];
        const peaks = (x) => Paint.ridge(x, 70, W);
        Paint.ridgeFill(ctx, ['#9aaccc', '#8a9cc0', '#7a8cb2'], 70, W);
        ctx.beginPath();
        for (let x = 0; x <= LAYER_W; x++) ctx.lineTo(x, peaks(x));
        for (let x = LAYER_W; x >= 0; x--) {
          const y = peaks(x), d = Math.max(1.5, 14 - (y - 50) * 0.3) + Math.sin(x * 0.35) * 1.8 + Math.sin(x * 0.11) * 2;
          ctx.lineTo(x, y + Math.max(1, d));
        }
        ctx.closePath(); ctx.fillStyle = Paint.vgrad(ctx, 40, 90, ['#ffffff', '#e2ecf8']); ctx.fill();
      },
      (ctx, rng) => {
        // Mid rocky cliffs with soft strata
        const W = [[14, 4, 1.0], [8, 9, 0.2], [4, 23, 2.4]];
        Paint.ridgeFill(ctx, ['#7a7a92', '#6a6a80', '#5a5a70'], 105, W);
        ctx.save(); Paint.ridgePath(ctx, 105, W); ctx.clip();
        ctx.strokeStyle = 'rgba(60,60,84,0.45)'; ctx.lineWidth = 0.8;
        for (let sy = 92; sy < 180; sy += 9) {
          ctx.beginPath();
          for (let x = 0; x <= LAYER_W; x += 4) { const y = sy + Math.sin(x * 0.03 + sy) * 2.5; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          ctx.stroke();
        }
        ctx.restore();
        Paint.ridgeRim(ctx, '#9a9ab4', 105, W, 1.4);
        // snow on the highest points
        ctx.strokeStyle = '#eef4fa'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); let on = false;
        for (let x = 0; x <= LAYER_W; x++) {
          const y = Paint.ridge(x, 105, W) + 0.8;
          if (y < 95) { on ? ctx.lineTo(x, y) : ctx.moveTo(x, y); on = true; } else on = false;
        }
        ctx.stroke();
      },
      (ctx, rng) => {
        // Near conifers and rock
        Paint.ridgeFill(ctx, ['#4a586e', '#3e4a5e'], 142, [[5, 5, 0.6], [3, 11, 1.9]]);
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
    haze: '#c8d6ea',
    sun: { x: 0.78, y: 24, r: 7, core: '#ffffff', glow: '255,255,255' },
    clumps: [[['pine', 7, 1]], [['pine', 3, 1.1], ['snowRock', 3, 1]], [['snowRock', 5, 1.1]], [['pine', 10, 0.9]]],
    clumpDensity: 0.45,
    patches: [['#d0dcec', 4], ['#f8fbff', 3], ['#b4c2d6', 2], ['#9cc6e6', 1, '#f4f8fc']],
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
    weather: { gloom: 0.85, rain: 1, thunder: true, tint: [24, 36, 62] },         // a thunderstorm at sea
    layers: [
      (ctx, rng) => {
        // clouds + horizon sea + far islands
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(rng() * LAYER_W), y = 18 + Math.floor(rng() * 40), s = 6 + Math.floor(rng() * 6);
          Paint.wrap((px) => Paint.puffCloud(ctx, px, y, s, '#ffffff', '#cfe2f2'), x);
        }
        ctx.fillStyle = Paint.vgrad(ctx, 112, 180, ['#3a7ab8', '#2a6aa8', '#1e5a98']); ctx.fillRect(0, 112, LAYER_W, 68);
        for (let i = 0; i < 4; i++) {
          const x = Math.floor(rng() * LAYER_W), w = 30 + Math.floor(rng() * 40);
          Paint.wrap((px) => {
            ctx.fillStyle = '#4a7a8a';
            ctx.beginPath(); ctx.moveTo(px, 112.5); ctx.bezierCurveTo(px + w * 0.25, 100, px + w * 0.7, 101, px + w, 112.5); ctx.fill();
            ctx.fillStyle = 'rgba(120,180,150,0.5)';
            ctx.beginPath(); ctx.moveTo(px + w * 0.2, 106); ctx.bezierCurveTo(px + w * 0.35, 101, px + w * 0.6, 101.5, px + w * 0.7, 105); ctx.quadraticCurveTo(px + w * 0.45, 104, px + w * 0.2, 106); ctx.fill();
          }, x);
        }
        ctx.fillStyle = 'rgba(220,240,255,0.5)'; ctx.fillRect(0, 111.5, LAYER_W, 1);
      },
      (ctx, rng) => {
        // wave streaks on the open sea
        ctx.fillStyle = Paint.vgrad(ctx, 124, 180, ['#2e6aa8', '#225a98']); ctx.fillRect(0, 124, LAYER_W, 56);
        ctx.lineCap = 'round';
        for (let i = 0; i < 120; i++) {
          const x = Math.floor(rng() * LAYER_W), y = 118 + Math.floor(rng() * 56), w = 3 + rng() * 6;
          ctx.strokeStyle = y < 140 ? 'rgba(140,195,240,0.7)' : 'rgba(110,170,225,0.6)'; ctx.lineWidth = y < 140 ? 0.8 : 1.1;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 1, x + w, y); ctx.stroke();
        }
      },
      (ctx, rng) => {
        // sea stacks: rounded rock towers with grassy tops and foam at the base
        for (let i = 0; i < 5; i++) {
          const x = Math.floor(rng() * LAYER_W), w = 14 + Math.floor(rng() * 16), h = 30 + Math.floor(rng() * 40);
          Paint.wrap((px) => {
            const top = 160 - h;
            ctx.fillStyle = (() => { const g = ctx.createLinearGradient(px, 0, px + w, 0); g.addColorStop(0, '#7a8a8a'); g.addColorStop(0.35, '#566668'); g.addColorStop(1, '#3a4648'); return g; })();
            ctx.beginPath(); ctx.moveTo(px - 2, 181); ctx.quadraticCurveTo(px - 1, top + 10, px + 2, top + 2); ctx.quadraticCurveTo(px + w / 2, top - 2, px + w - 2, top + 2);
            ctx.quadraticCurveTo(px + w + 1, top + 10, px + w + 2, 181); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(40,50,52,0.4)'; ctx.lineWidth = 0.7;
            for (let y = top + 12; y < 175; y += 11) { ctx.beginPath(); ctx.moveTo(px + 1, y); ctx.quadraticCurveTo(px + w / 2, y + 2, px + w - 1, y); ctx.stroke(); }
            ctx.fillStyle = '#5aa05a'; ctx.beginPath(); ctx.ellipse(px + w / 2, top + 1.5, w / 2 + 1, 3, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#7cc262'; ctx.beginPath(); ctx.ellipse(px + w / 2 - 1.5, top + 0.6, w / 3, 1.4, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(240,250,255,0.85)'; ctx.beginPath(); ctx.ellipse(px + w / 2, 160, w / 2 + 5, 2, 0, 0, Math.PI * 2); ctx.fill();
          }, x);
        }
      },
    ],
    live(ctx, camX, t, layer, dy) {
      if (layer !== 1) return;
      // The plesiosaur (a picture, see images.js): every 14 seconds it rises out of the sea,
      // looks around, opens its mouth for a moment, and sinks again.
      const cycle = (t % 14) / 14;
      if (cycle > 0.55) return;
      const k = cycle / 0.55;                                    // 0 -> 1 through its visit
      const rise = clamp(Math.sin(k * Math.PI) * 1.7, 0, 1);     // up quickly, stays a while, down again
      const tall = IMAGE_ART.plesiosaur.width * IMAGE_ART.plesiosaur.cell[1] / IMAGE_ART.plesiosaur.cell[0];
      const baseX = CONFIG.width * 0.68 + k * 22, baseY = dy ? 106 : 140;   // sits on the horizon in the running view
      ctx.save();
      ctx.beginPath(); ctx.rect(baseX - 60, baseY - tall - 20, 120, tall + 20); ctx.clip();   // only the part above the water shows
      ctx.translate(baseX, baseY + 2 + (1 - rise) * tall);
      ctx.rotate(Math.sin(t * 1.7) * 0.035 * rise);              // it sways a little
      ImageArt.draw(ctx, 'plesiosaur', k > 0.42 && k < 0.6 ? 1 : 0);
      ctx.restore();
      // ripples around the neck
      ctx.strokeStyle = 'rgba(200,232,250,0.85)'; ctx.lineWidth = 0.8;
      for (const r of [12, 19]) { ctx.beginPath(); ctx.ellipse(baseX - 2 + Math.sin(t * 3) * 1.5, baseY, r + Math.sin(t * 2 + r) * 1.2, 1.5, 0, 0, Math.PI * 2); ctx.stroke(); }
    },
    ground: { side: ['#2a6aa8', '#2664a2'], path: ['#2a6aa8', '#2664a2'], rumble: ['#2a6aa8', '#2664a2'], lane: '#2a6aa8', chasm: '#2a6aa8' },
    sea: true,
    decor: [['seaRock', 3, 0, 420, 2.2]],
    decorDensity: 0.25,
    animals: [],
    pillar: 'stack',
    haze: '#9ed2ee',
    sun: { x: 0.3, y: 20, r: 9, core: '#fffce6', glow: '255,250,210' },
    clumps: [[['island', 1, 2.2]], [['seaRock', 3, 1.2]], [['island', 1, 1.6], ['seaRock', 1, 1]]],
    clumpDensity: 0.1,
    patches: [['#3f8ec6', 4], ['#58aad6', 2], ['#20609c', 3], ['#7cc6e0', 1]],
    hills: 0.2,
    spawns: [['pillar', 2], ['bridge', 2], ['rope', 1], ['ptero', 2], ['birds', 3], ['redClaw', 1]],
  },
  // -------------------------------------------------------------- 4
  {
    key: 'bridges', name: 'ROPE BRIDGES', seconds: 45,
    sky: ['#2a2048', '#3e2a58', '#5a3462', '#7e4064', '#a85462', '#d0705e', '#ec9a62'],
    tiles: { 1: '#d08a52', 2: '#a0603c', 3: '#7a4434', 4: '#5a3028', 5: '#ecac74', 6: '#40221c', 7: '#9a5e48' },
    ambient: 'embers', dark: 0, water: false,
    weather: { gloom: 0.55, clouds: 0.45, eruption: true, tint: [72, 26, 22] },   // the volcano erupts: ash, lava, a red sky
    // A volcano behind the far canyon wall. roams = it is drawn on its own (not painted into the far layer)
    // and comes round again as soon as it has slid off the screen, so it is always in view.
    volcano: { roams: true, y: 58, colors: ['#5c3a62', '#4c2e56', '#3c2448'] },
    layers: [
      (ctx, rng) => {
        // far canyon wall with arches
        const W = [[10, 3, 0.2], [6, 8, 1.5], [3, 21, 0.9]];
        Paint.ridgeFill(ctx, ['#6e4a7c', '#5a3a6a', '#4a2e5a'], 70, W);
        Paint.ridgeRim(ctx, 'rgba(255,170,140,0.35)', 70, W, 1.2);
        for (let i = 0; i < 5; i++) {
          const x = Math.floor(rng() * LAYER_W);
          Paint.wrap((px) => {
            ctx.fillStyle = Paint.vgrad(ctx, 137, 160, ['#94587e', '#7e4a6e']);
            ctx.beginPath(); ctx.moveTo(px - 15, 161); ctx.bezierCurveTo(px - 15, 128, px + 15, 128, px + 15, 161); ctx.fill();
            ctx.fillStyle = 'rgba(40,20,44,0.35)';
            ctx.beginPath(); ctx.moveTo(px + 4, 161); ctx.bezierCurveTo(px + 8, 140, px + 13, 136, px + 15, 161); ctx.fill();
          }, x);
        }
      },
      (ctx, rng) => {
        // mid rock pillars rising out of the chasm
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(rng() * LAYER_W), w = 18 + Math.floor(rng() * 22), top = 80 + Math.floor(rng() * 40);
          Paint.wrap((px) => {
            const g = ctx.createLinearGradient(px, 0, px + w, 0);
            g.addColorStop(0, '#9a5a50'); g.addColorStop(0.3, '#7a4446'); g.addColorStop(1, '#4e2a34');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.moveTo(px + 1, 181); ctx.lineTo(px, top + 3); ctx.quadraticCurveTo(px + w / 2, top - 1.5, px + w, top + 3); ctx.lineTo(px + w - 1, 181); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#b06a52'; ctx.beginPath(); ctx.ellipse(px + w / 2, top + 2, w / 2 + 2, 2.4, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(60,30,40,0.45)'; ctx.lineWidth = 0.8;
            for (let y = top + 10; y < 180; y += 12) { ctx.beginPath(); ctx.moveTo(px + 3, y); ctx.quadraticCurveTo(px + w / 2, y + 1.6, px + w - 3, y); ctx.stroke(); }
          }, x);
        }
      },
      (ctx, rng) => {
        // near: the dark chasm and soft mist
        ctx.fillStyle = Paint.vgrad(ctx, 140, 180, ['rgba(42,24,40,0)', '#2a1828', '#1e101e']); ctx.fillRect(0, 140, LAYER_W, 40);
        for (let i = 0; i < 70; i++) {
          const x = rng() * LAYER_W, y = 140 + rng() * 22, r = 3 + rng() * 6;
          Paint.wrap((px) => Paint.circle(ctx, 'rgba(110,70,100,0.12)', px, y, r), x);
        }
      },
    ],
    live() {},
    ground: { side: ['#8a4e3a', '#7a4434'], path: ['#2a1828', '#24142a'], rumble: ['#5a3028', '#6a3a30'], lane: '#3a2438', chasm: '#1c1020' },
    river: true,
    decor: [['rock', 3, 4, 300, 1.8], ['deadTree', 1, 10, 360, 1.8]],
    decorDensity: 0.4,
    animals: [['stego', 1], ['trike', 1]],
    pillar: 'rock',
    haze: '#dc9670',
    sun: { x: 0.64, y: 60, r: 15, core: '#ffeeb4', glow: '255,176,96' },
    clumps: [[['mesa', 1, 2.4], ['rock', 3, 1]], [['rock', 6, 1]], [['deadTree', 3, 1.2], ['rock', 2, 1]], [['mesa', 2, 1.8]]],
    clumpDensity: 0.32,
    patches: [['#9c5c42', 4], ['#70402e', 3], ['#aa6c4c', 3]],
    hills: 0.8,
    spawns: [['bridge', 5], ['rope', 3], ['vines', 2], ['pillar', 1], ['ptero', 2], ['redClaw', 2]],
  },
  // -------------------------------------------------------------- 5
  {
    key: 'caves', name: 'CRYSTAL CAVES', seconds: 55,
    sky: ['#08040e', '#0c0816', '#120c1e', '#161026', '#1a142c', '#1e1832', '#221c38'],
    tiles: { 1: '#5ac8d0', 2: '#3a7a90', 3: '#3a3050', 4: '#2a2038', 5: '#8af0f0', 6: '#1a1428', 7: '#4a4068' },
    ambient: 'dust', dark: 0.64, water: false, ceiling: true,
    weather: { tremor: true },                                                    // the cave shakes and dust falls
    layers: [
      (ctx, rng) => {
        ctx.fillStyle = Paint.vgrad(ctx, 0, 180, ['#151030', '#2c1e58', '#1c143c']); ctx.fillRect(0, 0, LAYER_W, 180);
        // Big soft glows from crystal veins deep in the rock
        for (let i = 0; i < 12; i++) {
          const x = rng() * LAYER_W, y = 20 + rng() * 120, r = 30 + rng() * 45, col = rng() < 0.6 ? '70,200,235' : '205,90,225';
          Paint.wrap((px) => {
            const g = ctx.createRadialGradient(px, y, 0, px, y, r); g.addColorStop(0, 'rgba(' + col + ',0.2)'); g.addColorStop(1, 'rgba(' + col + ',0)');
            ctx.fillStyle = g; ctx.fillRect(px - r, y - r, r * 2, r * 2);
          }, x);
        }
        for (let i = 0; i < 260; i++) Paint.circle(ctx, rng() < 0.5 ? 'rgba(50,36,80,0.5)' : 'rgba(6,4,12,0.5)', rng() * LAYER_W, rng() * 180, 0.6 + rng() * 1.6);
        for (let i = 0; i < 18; i++) {
          const x = rng() * LAYER_W, y = 30 + rng() * 110;
          const g = ctx.createRadialGradient(x, y, 0, x, y, 4); g.addColorStop(0, 'rgba(120,230,255,0.8)'); g.addColorStop(1, 'rgba(120,230,255,0)');
          ctx.fillStyle = g; ctx.fillRect(x - 4, y - 4, 8, 8);
        }
      },
      (ctx, rng) => {
        // stalactites & stalagmites silhouettes
        for (let i = 0; i < 30; i++) {
          const x = Math.floor(rng() * LAYER_W), w = 4 + Math.floor(rng() * 8), h = 14 + Math.floor(rng() * 40);
          const top = rng() < 0.5;
          Paint.wrap((px) => {
            const y0 = top ? -1 : 181, tip = top ? h : 180 - h;
            ctx.fillStyle = '#251c3a';
            ctx.beginPath(); ctx.moveTo(px, y0); ctx.quadraticCurveTo(px + w * 0.3, (y0 + tip) / 2, px + w / 2, tip); ctx.quadraticCurveTo(px + w * 0.7, (y0 + tip) / 2, px + w, y0); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(80,66,120,0.4)';
            ctx.beginPath(); ctx.moveTo(px, y0); ctx.quadraticCurveTo(px + w * 0.3, (y0 + tip) / 2, px + w / 2, tip); ctx.quadraticCurveTo(px + w * 0.38, (y0 + tip) / 2, px + w * 0.3, y0); ctx.closePath(); ctx.fill();
          }, x);
        }
      },
      (ctx, rng) => {
        // near: glowing crystal clusters
        for (let i = 0; i < 10; i++) {
          const x = Math.floor(rng() * LAYER_W);
          const hs = Array.from({ length: 4 }, () => 6 + Math.floor(rng() * 12));
          Paint.wrap((px) => {
            const g = ctx.createRadialGradient(px, 152, 0, px, 152, 18); g.addColorStop(0, 'rgba(90,216,234,0.35)'); g.addColorStop(1, 'rgba(90,216,234,0)');
            ctx.fillStyle = g; ctx.fillRect(px - 18, 134, 36, 36);
            hs.forEach((h, c) => {
              const cx = px + c * 4 - 6, a = (c - 1.5) * 0.15;
              ctx.save(); ctx.translate(cx + 1.5, 158); ctx.rotate(a);
              const gg = ctx.createLinearGradient(-1.6, 0, 1.6, 0); gg.addColorStop(0, '#c8ffff'); gg.addColorStop(0.5, c % 2 ? '#2a8aa8' : '#3ab0c8'); gg.addColorStop(1, '#1a5a78');
              ctx.fillStyle = gg;
              ctx.beginPath(); ctx.moveTo(-1.6, 0); ctx.lineTo(-1.6, -h + 1.6); ctx.lineTo(0, -h); ctx.lineTo(1.6, -h + 1.6); ctx.lineTo(1.6, 0); ctx.closePath(); ctx.fill();
              ctx.restore();
            });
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
    haze: '#1c1638',
    sun: null,
    clumps: [[['crystal', 5, 1.2], ['mushroom', 2, 1]], [['mushroom', 6, 1.1]], [['stalagmite', 6, 1.3], ['crystal', 2, 1]]],
    clumpDensity: 0.36, clumpLight: true,
    patches: [['#342a4a', 4], ['#1f1830', 3], ['#2a7c96', 1, '#5ad8e0']],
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

// ---------------------------------------------------------------------
// Smooth random "noise": nearby points get similar values, so scenery
// forms forests and clearings instead of an even sprinkle.
// ---------------------------------------------------------------------
function hash2(ix, iz) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}

// ---------------------------------------------------------------------
// CLUMPS: a group of scenery sprites (a stand of palms, a ring of pines)
// painted once onto one picture. The land is covered with these, so it
// looks full without drawing thousands of separate trees every frame.
// ---------------------------------------------------------------------
const CLUMP_W = 120, CLUMP_RES = 5;
const Clumps = {
  cache: {},
  get(biome, i) {
    const key = biome.key + i;
    return this.cache[key] || (this.cache[key] = this.build(biome.clumps[i], makeRng(1000 + biome.key.length * 77 + i * 131)));
  },
  build(spec, rng) {
    const items = [];
    let H = 16;
    for (const [name, count, scale] of spec) {
      const img = Sprites.sheets[name].frames[0];
      for (let n = 0; n < count; n++) {
        const depth = rng(), k = scale * (1 - depth * 0.3) * (0.85 + rng() * 0.3);   // the ones at the back are a little smaller
        items.push({ img, x: count === 1 ? CLUMP_W / 2 : 12 + rng() * (CLUMP_W - 24), depth, w: img.lw * k, h: img.lh * k });
        H = Math.max(H, img.lh * k + 12);
      }
    }
    items.sort((a, b) => b.depth - a.depth);
    const c = Sprites.makeCanvas(CLUMP_W * CLUMP_RES, Math.ceil(H * CLUMP_RES)), x = c.getContext('2d');
    x.scale(CLUMP_RES, CLUMP_RES);
    for (const it of items) {
      const base = H - 1.5 - it.depth * 9;
      x.fillStyle = 'rgba(8,14,20,0.2)';                                             // a soft shadow on the ground
      x.beginPath(); x.ellipse(it.x + it.w * 0.1, base - 0.4, it.w * 0.42, Math.max(0.7, it.w * 0.07), 0, 0, Math.PI * 2); x.fill();
      x.drawImage(it.img, it.x - it.w / 2, base - it.h, it.w, it.h);
    }
    c.lw = CLUMP_W; c.lh = H;
    return c;
  },
};

/* =====================================================================
   WORLD - generates, updates and draws the land and the sky
   ===================================================================== */
const World = {
  segs: [], first: 0,          // land segments currently kept, and the index of segs[0]
  obstacles: [], decor: [], patches: [], boundaries: [], bossZones: [],
  layers: {}, gen: null, bgX: 0, frame: 0, lightList: [],
  view: { camZ: 0, camX: 0, camY: 0 },
  fogRgb: [0, 0, 0],

  reset() {
    Object.assign(this, { segs: [], first: 0, obstacles: [], decor: [], patches: [], boundaries: [], bossZones: [], bgX: 0 });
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
    this.patches = this.patches.filter(d => d.z + d.rz > camZ);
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
    const offRiver = (x, margin) => s.sea || !s.river || Math.abs(x - s.rx) > T.riverHalf + margin;
    // Single trees and rocks along the river banks
    if (biome.decor && !s.sea && Math.random() < biome.decorDensity) {
      const [sprite, , min, max, k] = weighted(biome.decor.map(e => [e, e[1]]));
      const side = Math.random() < 0.5 ? -1 : 1;
      this.decor.push({ sprite, k: k * 1.5, z: z(), x: s.rx + side * (T.riverHalf + rand(min, max)), light: sprite === 'crystal' || sprite === 'mushroom' });
    }
    // Groups of scenery across the whole land. The noise makes forests and clearings.
    if (biome.clumps) {
      for (let i = 0; i < 3; i++) {
        const x = rand(-2400, 2400), zz = z();
        if (!offRiver(x, 190)) continue;
        if (noise2(x / 520 + s.biome * 31, zz / 520) > biome.clumpDensity) continue;
        const v = randInt(0, biome.clumps.length - 1);
        this.decor.push({ clump: v, biome, k: 2.7 * rand(0.85, 1.15), z: zz, x, light: !!biome.clumpLight });
      }
    }
    // Flat patches of colour on the ground: meadows, ponds, reefs, bare rock
    if (biome.patches && Math.random() < 0.55) {
      const [col, , rim] = weighted(biome.patches.map(e => [e, e[1]]));
      const r = rim ? rand(40, 90) : rand(70, 230), x = rand(-2400, 2400);
      if (offRiver(x, r + 30)) this.patches.push({ x, z: z(), r, rz: r * rand(0.55, 1), ox: rand(-0.7, 0.7), oy: rand(-0.5, 0.5), col: Color.rgb(col), rim: rim ? Color.rgb(rim) : null, light: !!(rim && biome.clumpLight) });
    }
    // A small herd of animals wandering across the land
    if (biome.animals.length && Math.random() < 0.05) {
      const sprite = weighted(biome.animals);
      const dir = Math.random() < 0.5 ? -1 : 1, x0 = rand(-800, 800), z0 = z();
      for (let i = 0, n = randInt(1, 3); i < n; i++) {
        this.decor.push({ sprite, animal: true, k: ANIMAL_SIZE[sprite] || 2, x: x0 + i * rand(25, 45) * -dir, z: z0 + rand(-20, 20), vx: dir * rand(12, 24), t: Math.random() * 3 });
      }
    }
    // Soft clouds: lots far below you, a few up at your height
    if (Math.random() < (biome.key === 'caves' ? 0 : 0.07)) {
      const high = Math.random() < 0.3;
      this.decor.push({ cloud: true, x: rand(-700, 700), y: high ? rand(330, 440) : rand(-120, 90), z: z(), k: rand(2, 4) });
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
        const c = Sprites.makeCanvas(LAYER_W * LAYER_RES, 180 * LAYER_RES);   // painted at high resolution for crisp edges
        const ctx = c.getContext('2d');
        ctx.scale(LAYER_RES, LAYER_RES);
        ctx.lineJoin = 'round';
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
    Paint.rect(ctx, biome.sky[biome.sky.length - 1], 0, skyH - 1, CONFIG.width, CONFIG.height - skyH + 1);
    const g = ctx.createLinearGradient(0, 0, 0, skyH);
    biome.sky.forEach((c, i) => g.addColorStop(i / (biome.sky.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CONFIG.width, skyH);
    this.drawSun(ctx, biome, scrollX, skyH);
    const layers = this.layerCanvases(biome);
    ctx.save();
    ctx.translate(0, dy);
    if (biome.volcano && biome.volcano.roams) {               // a volcano behind the far layer
      const cone = Paint.volcanoCanvas(biome.volcano.colors);
      for (const x of this.volcanoSpots(biome, scrollX)) ctx.drawImage(cone, x - 110, biome.volcano.y - 18, 220, 140);
    }
    for (let i = 0; i < layerCount; i++) {
      // ((a % n) + n) % n keeps the offset positive even when the scroll is negative
      const off = -((((scrollX * PARALLAX[i]) % LAYER_W) + LAYER_W) % LAYER_W);
      ctx.drawImage(layers[i], off, 0, LAYER_W, 180);
      if (off + LAYER_W < CONFIG.width) ctx.drawImage(layers[i], off + LAYER_W, 0, LAYER_W, 180);   // the repeat, when its edge is in view
      biome.live(ctx, scrollX, t, i, dy);
    }
    ctx.restore();
  },

  // Where a zone's volcano craters are on the screen right now (their x positions)
  volcanoSpots(biome, scrollX) {
    const v = biome.volcano, W = CONFIG.width;
    if (v.roams) {
      const span = W + 70;
      return [(((W * 0.7 - scrollX * PARALLAX[0]) % span) + span) % span - 35];
    }
    const off = (((scrollX * PARALLAX[0]) % LAYER_W) + LAYER_W) % LAYER_W, list = [];
    for (const vx of v.x) for (const x of [vx - off, vx - off + LAYER_W]) if (x > -130 && x < W + 130) list.push(x);
    return list;
  },

  // The sun: a bright disc with a wide soft glow, low in the sky behind the hills
  drawSun(ctx, biome, scrollX, skyH) {
    const s = biome.sun;
    if (!s) return;
    const W = CONFIG.width, span = W + 120;
    const x = (((W * s.x - scrollX * 0.03) % span) + span) % span - 60, y = s.y * skyH / 84;
    for (const [r, a] of [[s.r * 7, 0.3], [s.r * 2.6, 0.55]]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + s.glow + ',' + a + ')'); g.addColorStop(1, 'rgba(' + s.glow + ',0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    Paint.circle(ctx, s.core, x, y, s.r);
  },

  drawBackground(ctx, t) {
    const b = this.blendAt(this.view.camZ + CONFIG.track.camBehind);
    // Fly higher and the distant skyline sinks a little
    const dy = CONFIG.track.horizon - 104 + (this.view.camY - 260) * 0.08;
    const scroll = this.bgX + this.view.camX * 0.4;
    this.sky = { dy, scroll };                                // (the weather draws on top of this: see weather.js)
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
    const fog = (i) => Color.rgb(BIOMES[i].haze || BIOMES[i].sky[BIOMES[i].sky.length - 1]);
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
    let maxY = H, farY = null;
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
        this.drawSegmentRows(ctx, s, sy1, sy2, sx1, sx2, sc1, sc2, maxY, this.hazeAt(z1), t);
        maxY = Math.min(maxY, sy2);
      }
      farY = sy2;
    }
    // The far edge of the land (unless a hill hides it): the haze band is drawn there
    this.farY = farY !== null && farY <= maxY + 0.5 ? farY : null;
  },

  // How hazy things are at a distance from the camera: 0 = clear, 1 = lost in the haze
  hazeAt(zr) {
    const T = CONFIG.track, f = clamp((zr - T.fogStart) / (T.drawDistance - T.fogStart), 0, 1);
    return 0.1 + 0.9 * Math.pow(f, 1.4) * T.fogMax;
  },

  // Flat patches of colour on the ground (meadows, ponds, reefs...), squashed by the perspective
  drawPatches(ctx) {
    const T = CONFIG.track, W = CONFIG.width, v = this.view;
    for (const d of this.patches) {
      const gy = this.groundY(d.z), p = this.project(d.x, gy, d.z);
      if (!p || p.sy > p.clip) continue;
      const rx = d.r * p.s, ry = Math.max(0.25, d.rz * T.focal * (v.camY - gy) / (p.zr * p.zr));
      if (p.sx + rx < 0 || p.sx - rx > W || p.sy - ry > CONFIG.height) continue;
      const haze = this.hazeAt(p.zr);
      // Ponds are solid; meadows and shallows are see-through, so they tint the land instead of sitting on it
      ctx.globalAlpha = this.fade(p) * (d.rim ? 0.9 : 0.5);
      if (d.rim) {
        ctx.fillStyle = Color.css(Color.mix(d.rim, this.fogRgb, haze));
        ctx.beginPath(); ctx.ellipse(p.sx, p.sy, rx * 1.12, ry * 1.14, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = Color.css(Color.mix(d.col, this.fogRgb, haze));
      ctx.beginPath(); ctx.ellipse(p.sx, p.sy, rx, ry, 0, 0, Math.PI * 2);
      if (!d.rim) {                                                 // a second lobe gives an uneven, natural outline
        const x2 = p.sx + rx * d.ox, y2 = p.sy + ry * d.oy;
        ctx.moveTo(x2 + rx * 0.72, y2); ctx.ellipse(x2, y2, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      if (d.rim) {                                                  // ponds: a pale glint
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.ellipse(p.sx - rx * 0.25, p.sy - ry * 0.3, rx * 0.4, ry * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        if (d.light) this.lightList.push([p.sx, p.sy, Math.max(rx, ry) * 1.6]);
      }
    }
    ctx.globalAlpha = 1;
  },

  // A band of haze where the land meets the far background, so there is no hard edge
  drawHaze(ctx) {
    if (this.farY === null || this.farY === undefined) return;
    const y = this.farY, c = (this.fogRgb[0] | 0) + ',' + (this.fogRgb[1] | 0) + ',' + (this.fogRgb[2] | 0), h = 30;
    const g = ctx.createLinearGradient(0, y - h, 0, y + 0.6);
    g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(0.55, 'rgba(' + c + ',0.5)'); g.addColorStop(1, 'rgba(' + c + ',1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - h, CONFIG.width, h + 0.6);
  },

  drawSegmentRows(ctx, s, sy1, sy2, sx1, sx2, sc1, sc2, maxY, haze, t) {
    const T = CONFIG.track, W = CONFIG.width, step = 1 / CONFIG.renderScale;
    // Soft patches of colour (like fields) instead of hard stripes
    const f = clamp(0.5 + 0.32 * Math.sin(s.i * 0.11) + 0.18 * Math.sin(s.i * 0.37 + 1.3), 0, 1);
    // Slopes facing the camera catch more light, slopes facing away are darker
    const light = clamp(1 + (s.y1 - s.y2) * 0.07, 0.84, 1.14);
    const lit = (c) => [c[0] * light, c[1] * light, c[2] * light];
    // (haze: a little is always mixed in, because the land is far below us)
    const fogged = (c) => Color.css(Color.mix(c, this.fogRgb, haze));
    const wave = 0.5 + 0.5 * Math.sin(s.i * 0.5 - t * 4);
    const side = fogged(s.sea ? Color.mix(Color.rgb('#2e70ae'), Color.rgb('#24609e'), wave) : lit(Color.mix(s.col.side[0], s.col.side[1], f)));
    const path = fogged(Color.mix(s.col.path[0], s.col.path[1], wave)), bank = fogged(lit(Color.mix(s.col.rumble[0], s.col.rumble[1], f)));
    // The strip of screen this segment covers, snapped to whole pixels so strips meet without gaps
    const y0 = Math.floor(Math.max(sy2, 0) / step) * step, y1 = Math.ceil(Math.min(sy1, maxY) / step) * step;
    if (y1 <= y0) return;
    ctx.fillStyle = side;
    ctx.fillRect(0, y0, W, y1 - y0);
    // Where the river's centre is on screen row y, and how big things are there
    const at = (y) => {
      const k = (sy1 - y) / (sy1 - sy2);                       // 0 = near edge, 1 = far edge
      const sc = sc1 + (sc2 - sc1) * k;
      return [sx1 + (sx2 - sx1) * k + s.rx * sc, sc];
    };
    if (s.river) {
      const [ca, sa] = at(y1), [cb, sb] = at(y0);
      const band = (half, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(ca - half * sa, y1); ctx.lineTo(ca + half * sa, y1);
        ctx.lineTo(cb + half * sb, y0); ctx.lineTo(cb - half * sb, y0);
        ctx.fill();
      };
      band(T.riverHalf + 10, bank);
      band(T.riverHalf, path);
    }
    // Sparkles on water
    if (s.sea || s.river) {
      ctx.fillStyle = 'rgba(230,245,255,0.7)';
      const tick = Math.floor(t * 6);
      for (let n = Math.ceil(y0 * 3); n < y1 * 3; n++) {
        if ((s.i * 7 + n + tick) % 23 !== 0) continue;
        const y = n / 3, [rc, sc] = at(y);
        const wx = s.sea ? ((s.i * 97 + y * 53 + t * 20) % W) : rc + Math.sin(s.i + y) * T.riverHalf * sc * 0.8;
        ctx.fillRect(wx, y, Math.max(0.6, 5 * sc), Math.max(step, 0.3));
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
  // opts: { rot (turned about its middle, in radians), squash, noClip, alpha, center (anchor at its middle),
  //         solid (no fading when close to the camera) }
  sprite(ctx, img, x, y, z, k = 1, opts = {}) {
    const p = img && this.project(x, y, z);
    if (!p) return null;
    const sc = this.zoom(p) * k;
    const lw = img.lw || img.width, lh = img.lh || img.height;
    const w = lw * sc, hh = lh * sc * (opts.squash || 1);
    const dx = p.sx - w / 2, dy = opts.center ? p.sy - hh / 2 : p.sy - hh;
    const clip = opts.noClip ? CONFIG.height : p.clip;
    if (dy >= clip || dx > CONFIG.width || dx + w < 0 || w < 0.3) return p;
    const vis = Math.min(hh, clip - dy);
    if (vis <= 0) return p;
    // Things about to fly past the camera fade out instead of filling the screen
    const near = opts.solid ? 1 : clamp((p.zr - CONFIG.track.nearClip) / 45, 0, 1);
    ctx.globalAlpha = this.fade(p) * near * (opts.alpha === undefined ? 1 : opts.alpha);
    img = Sprites.mip(img, w * CONFIG.renderScale);
    if (opts.rot) {
      ctx.save();
      ctx.translate(dx + w / 2, dy + hh / 2);
      ctx.rotate(opts.rot);
      ctx.drawImage(img, -w / 2, -hh / 2, w, hh);
      ctx.restore();
    } else {
      ctx.drawImage(img, 0, 0, img.width, img.height * (vis / hh), dx, dy, w, vis);
    }
    ctx.globalAlpha = 1;
    return p;
  },

  // One picture of a sprite sheet (nothing, if that sheet's picture has not loaded)
  img(name, frame = 0, flipped = false) {
    const s = Sprites.sheets[name];
    if (!s) return null;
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
      ctx.globalAlpha = this.fade(p) * clamp((p.zr - 160) / 200, 0, 1) * (d.y > this.view.camY ? 0.7 : 0.72);
      ctx.drawImage(Sprites.mip(Sprites.cloud, w * CONFIG.renderScale), p.sx - w / 2, p.sy - h / 2, w, h);
      ctx.globalAlpha = 1;
      return;
    }
    // Things on the land: far-away ones are faint, as if seen through the haze
    const gy = this.groundY(d.z);
    const alpha = 1 - 0.7 * this.hazeAt(d.z - this.view.camZ);
    if (d.animal) {
      const frame = Math.floor(d.t * 4) % 2;
      this.sprite(ctx, this.img(d.sprite, frame, d.vx < 0), d.x, gy, d.z, d.k, { alpha });
      return;
    }
    if (d.clump !== undefined) {
      const p = this.sprite(ctx, Clumps.get(d.biome, d.clump), d.x, gy, d.z, d.k, { alpha });
      if (p && d.light) this.lightList.push([p.sx, p.sy - 14 * p.s, 150 * p.s]);
      return;
    }
    const p = this.sprite(ctx, this.img(d.sprite), d.x, gy, d.z, d.k, { alpha });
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
        ctx.drawImage(Sprites.mip(img, sz * CONFIG.renderScale), -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
        if (o.type === 'rock') {   // a tuft of grass on top: these are bits of floating land
          ctx.globalAlpha = this.fade(p);
          const gx = p.sx, gy = p.sy - sz * 0.4;
          ctx.fillStyle = '#3f8a34';
          ctx.beginPath(); ctx.ellipse(gx, gy, sz * 0.3, sz * 0.11, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#6cc04a';
          ctx.beginPath(); ctx.ellipse(gx - sz * 0.04, gy - sz * 0.035, sz * 0.23, sz * 0.065, 0, 0, Math.PI * 2); ctx.fill();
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
    // Body: a smooth gradient from the lit left side to the shaded right side, with a dark outline
    const shading = ctx.createLinearGradient(tl.sx, 0, tr.sx, 0);
    shading.addColorStop(0, c.light); shading.addColorStop(0.35, c.body); shading.addColorStop(1, c.dark);
    this.poly(ctx, [[bl.sx, bl.sy], [br.sx, br.sy], [tr.sx, tr.sy], [tl.sx, tl.sy]], shading, clip);
    ctx.save();
    if (clip < CONFIG.height) { ctx.beginPath(); ctx.rect(0, 0, CONFIG.width, clip); ctx.clip(); }
    ctx.strokeStyle = 'rgba(20,10,8,0.55)'; ctx.lineWidth = Math.max(0.4, 1.2 * bl.s);
    ctx.beginPath(); ctx.moveTo(bl.sx, bl.sy); ctx.lineTo(tl.sx, tl.sy); ctx.moveTo(br.sx, br.sy); ctx.lineTo(tr.sx, tr.sy); ctx.stroke();
    ctx.restore();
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
      // A leafy canopy: an outlined cluster, then lighter puffs on top
      const puffs = [[-0.7, 0.1, 0.8], [0.7, 0.15, 0.75], [0, -0.35, 0.95]];
      ctx.fillStyle = '#1e4a1e';
      for (const [ox, oy, rr] of puffs) Paint.circle(ctx, '#1e4a1e', top.sx + ox * r * 1.3, top.sy + oy * r, rr * r * 1.1 + Math.max(0.4, r * 0.06));
      for (const [ox, oy, rr] of puffs) Paint.circle(ctx, c.top, top.sx + ox * r * 1.3, top.sy + oy * r, rr * r * 1.1);
      for (const [ox, oy, rr] of [[-0.25, -0.2, 0.55], [0.35, -0.5, 0.4], [-0.8, 0, 0.35]]) Paint.circle(ctx, c.top2, top.sx + ox * r * 1.3, top.sy + oy * r, rr * r * 1.1);
      ctx.globalAlpha *= 0.5;
      Paint.circle(ctx, '#c8f0a0', top.sx - r * 0.45, top.sy - r * 0.55, r * 0.22);
      ctx.globalAlpha = this.fade(bl);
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
