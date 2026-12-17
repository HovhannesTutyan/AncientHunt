/* =====================================================================
   vector.js  -  the things drawn in code: items, scenery, clouds, the logo
   ---------------------------------------------------------------------
   Every sprite here is drawn with curves and gradients at high resolution
   (V.S pixels per game unit), so it stays sharp on any screen.
   Each one is stored in Sprites.sheets under its name with its "logical"
   size in game units (.lw / .lh); the rest of the game draws it by name.
   (All the characters - the hero, his pterosaur, the enemies, the boss and
   the animals - are pictures instead: see images.js.)

   HOW TO CHANGE A SPRITE: find its function in ART below. Coordinates are
   in game units (the same numbers as the canvas size, e.g. 16 x 11 for the
   meat). V.part() fills a shape with a gradient and gives it an outline.
   ===================================================================== */

const INK = '#22131c';   // the outline colour used by most sprites

const V = {
  S: 10,   // pixels per game unit (sprites are drawn at up to ~6 units on a 1080p screen, so this is plenty)

  // A canvas of lw x lh game units, drawn by draw(ctx) in game units
  make(lw, lh, draw, S = this.S) {
    const c = Sprites.makeCanvas(Math.ceil(lw * S), Math.ceil(lh * S));
    const x = c.getContext('2d');
    x.scale(S, S);
    x.lineJoin = 'round'; x.lineCap = 'round';
    draw(x);
    c.lw = lw; c.lh = lh;
    return c;
  },
  flip(c) { const m = Sprites.flip(c); m.lw = c.lw; m.lh = c.lh; return m; },
  // Put a set of frames into Sprites.sheets under a name
  sheet(name, frames, flip) {
    Sprites.sheets[name] = { frames, flipped: flip ? frames.map(f => this.flip(f)) : frames, w: frames[0].lw, h: frames[0].lh };
  },

  // Gradients: lg(x, x0, y0, x1, y1, colours...) and rg(x, cx, cy, r, colours...)
  lg(x, x0, y0, x1, y1, ...cols) {
    const g = x.createLinearGradient(x0, y0, x1, y1);
    cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c));
    return g;
  },
  rg(x, cx, cy, r, ...cols) {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c));
    return g;
  },
  // Fill a path (built by fn) and outline it
  part(x, fn, fill, line = INK, w = 0.7) {
    x.beginPath(); fn(x);
    if (fill) { x.fillStyle = fill; x.fill(); }
    if (line) { x.strokeStyle = line; x.lineWidth = w; x.stroke(); }
  },
  fill(x, fn, fill) { x.beginPath(); fn(x); x.fillStyle = fill; x.fill(); },
  ell(cx, cy, rx, ry, rot = 0) { return (x) => x.ellipse(cx, cy, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, Math.PI * 2); },
  circle(cx, cy, r) { return this.ell(cx, cy, r, r); },
  // A thick rounded line from a to b, with an outline (a trunk, a bone)
  limb(x, ax, ay, bx, by, w, color, line = INK, lw = 0.6) {
    x.lineCap = 'round';
    if (line) { x.strokeStyle = line; x.lineWidth = w + lw * 2; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); }
    x.strokeStyle = color; x.lineWidth = w; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke();
  },
  // A soft white shine
  shine(x, cx, cy, rx, ry, a = 0.5, rot = 0) {
    x.save(); x.globalAlpha = a; x.fillStyle = '#ffffff';
    x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); x.fill(); x.restore();
  },
  // Clip to a shape and paint a darker shadow on its lower-right side (cel shading)
  shade(x, fn, color, dx = 1, dy = 1.2) {
    x.save(); x.beginPath(); fn(x); x.clip();
    x.translate(dx, dy); x.globalCompositeOperation = 'source-atop';
    x.fillStyle = color; x.fillRect(-100, -100, 400, 400);
    x.restore();
  },
  // A polygon path from a list of points
  poly(pts) { return (x) => { pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); }; },
  // A lumpy blob (rocks, bushes): r varies around the centre
  blob(cx, cy, rx, ry, seed, bumps = 9, amt = 0.12) {
    return (x) => {
      const n = 48;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const k = 1 + amt * Math.sin(a * bumps + seed) + amt * 0.5 * Math.sin(a * (bumps + 4) + seed * 2);
        const px = cx + Math.cos(a) * rx * k, py = cy + Math.sin(a) * ry * k;
        i ? x.lineTo(px, py) : x.moveTo(px, py);
      }
      x.closePath();
    };
  },
};

// =====================================================================
//  ART - one function per sprite
// =====================================================================
const ART = {
  // ---------------- Coin (spins) ----------------
  coin(f) {
    return V.make(10, 10, (x) => {
      const k = [1, 0.62, 0.16, 0.62][f], cx = 5, cy = 5, r = 4.2;
      const ink = '#6a3c04';
      if (k < 1) V.part(x, V.ell(cx + 0.55, cy, r * k + 0.25, r), '#b8780e', ink, 0.55);   // the rim, seen at an angle
      V.part(x, V.ell(cx, cy, r * k, r), V.rg(x, cx - 1.4 * k, cy - 1.6, r * 1.6, '#fff6b0', '#ffd23a', '#e09a14', '#b8760c'), ink, 0.55);
      x.strokeStyle = 'rgba(160,96,8,0.75)'; x.lineWidth = 0.45;
      x.beginPath(); x.ellipse(cx, cy, Math.max(0.05, r * k * 0.7), r * 0.7, 0, 0, Math.PI * 2); x.stroke();
      if (k > 0.3) {   // a raised star in the middle
        x.save(); x.translate(cx, cy); x.scale(k, 1);
        x.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.8 : 1.9; i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        x.closePath(); x.fillStyle = '#ffe680'; x.fill(); x.strokeStyle = 'rgba(160,96,8,0.8)'; x.lineWidth = 0.3; x.stroke();
        x.restore();
      }
      V.shine(x, cx - 1.4 * k, cy - 2, 1.3 * k, 0.6, 0.7, -0.5);
    }, 16);
  },

  gem() {
    return V.make(13, 15, (x) => {
      const ink = '#4a1e04';
      const pts = [[6.5, 0.8], [12, 4.6], [10.6, 11.6], [6.5, 14.2], [2.4, 11.6], [1, 4.6]];
      V.part(x, V.poly(pts), V.lg(x, 2, 1, 11, 14, '#ffe8a0', '#ffb030', '#d8700e', '#a04808'), ink, 0.6);
      const c = [6.5, 6.4];
      const shades = ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0.15)', 'rgba(120,40,0,0.2)', 'rgba(120,40,0,0.35)', 'rgba(120,40,0,0.1)', 'rgba(255,255,255,0.3)'];
      for (let i = 0; i < 6; i++) {
        const a = pts[i], b = pts[(i + 1) % 6];
        V.fill(x, V.poly([c, a, b]), shades[i]);
      }
      x.strokeStyle = 'rgba(255,240,200,0.6)'; x.lineWidth = 0.25;
      for (const p of pts) { x.beginPath(); x.moveTo(...c); x.lineTo(...p); x.stroke(); }
      V.shine(x, 4.4, 4, 1.2, 0.6, 0.85, -0.6);
    }, 14);
  },

  egg() {
    return V.make(12, 14, (x) => {
      const egg = (c) => { c.moveTo(6, 0.8); c.bezierCurveTo(9.6, 0.8, 11.4, 6.6, 11.2, 9); c.bezierCurveTo(11, 12.2, 8.6, 13.4, 6, 13.4); c.bezierCurveTo(3.4, 13.4, 1, 12.2, 0.8, 9); c.bezierCurveTo(0.6, 6.6, 2.4, 0.8, 6, 0.8); c.closePath(); };
      V.part(x, egg, V.rg(x, 4.4, 4.4, 10, '#ffffff', '#f6eedc', '#d8c8a2'), '#3a2a14', 0.6);
      x.save(); x.beginPath(); egg(x); x.clip();
      for (const [sx, sy, r] of [[4, 5, 1.3], [8, 7.4, 1.6], [4.6, 10.4, 1.1], [8.6, 3.4, 0.8], [2.2, 8.2, 0.7]]) V.fill(x, V.ell(sx, sy, r, r * 0.85), '#6abf54');
      x.restore();
      V.shine(x, 4, 3.6, 1.3, 2, 0.6, 0.3);
    }, 14);
  },

  torch(f) {
    return V.make(10, 16, (x) => {
      const ink = '#2a1206', lean = f ? -0.7 : 0.6;
      V.fill(x, V.circle(5.3, 5, 4.4), V.rg(x, 5.3, 5, 4.4, 'rgba(255,190,80,0.55)', 'rgba(255,140,40,0.18)', 'rgba(255,120,30,0)'));
      V.limb(x, 4, 15.4, 5.4, 7.4, 1.9, '#9a6030', ink, 0.5);
      x.strokeStyle = '#5a3414'; x.lineWidth = 0.5;
      for (const y of [9.6, 11.2]) { x.beginPath(); x.moveTo(3.9 + (15.4 - y) * -0.18, y); x.lineTo(5.8 + (15.4 - y) * -0.18, y - 0.4); x.stroke(); }
      const flame = (s, ox, oy) => (c) => {
        c.moveTo(5.5 + lean * s + ox, 0.4 + oy + (1 - s) * 2.6);
        c.quadraticCurveTo(5.5 + 3.6 * s + ox, 3.8 + oy, 5.5 + 2.6 * s + ox, 6 + oy);
        c.quadraticCurveTo(5.5 + ox, 9 * s + (1 - s) * 7 + oy, 5.5 - 2.6 * s + ox, 6 + oy);
        c.quadraticCurveTo(5.5 - 3.4 * s + ox, 3.8 + oy, 5.5 + lean * s + ox, 0.4 + oy + (1 - s) * 2.6);
        c.closePath();
      };
      V.part(x, flame(1, 0, 0), '#ff5a22', ink, 0.45);
      V.fill(x, flame(0.68, 0, 0.6), '#ffa630');
      V.fill(x, flame(0.38, 0, 1.2), '#fff2a0');
    }, 14);
  },

  feather() {
    return V.make(11, 14, (x) => {
      const vane = (c) => { c.moveTo(2.4, 12.6); c.bezierCurveTo(0.2, 7, 4, 1.4, 9.4, 0.7); c.bezierCurveTo(10.6, 5, 7.6, 10.6, 2.4, 12.6); c.closePath(); };
      V.part(x, vane, V.lg(x, 2, 12, 10, 1, '#8ab8ec', '#d6ecff', '#ffffff'), '#1e3a5a', 0.55);
      x.save(); x.beginPath(); vane(x); x.clip();
      x.strokeStyle = 'rgba(40,80,130,0.35)'; x.lineWidth = 0.3;
      for (let i = 0; i < 7; i++) { const t = 0.2 + i * 0.11, px = 2 + 7.4 * t, py = 12.8 - 12 * t; x.beginPath(); x.moveTo(px, py); x.lineTo(px - 2.6, py - 1.2); x.moveTo(px, py); x.lineTo(px + 1.6, py + 1.8); x.stroke(); }
      x.restore();
      x.strokeStyle = '#5a7ab0'; x.lineWidth = 0.55; x.beginPath(); x.moveTo(1.2, 13.6); x.quadraticCurveTo(4.6, 6.4, 9.4, 0.8); x.stroke();
      V.shine(x, 6.6, 4, 0.8, 2, 0.5, 0.6);
    }, 14);
  },

  meat() {
    return V.make(16, 11, (x) => {
      const ink = '#3a1206';
      V.limb(x, 9.4, 6.4, 13.4, 8.2, 1.7, '#f8eedc', ink, 0.5);
      V.part(x, V.circle(13.4, 7.1, 1.15), '#f8eedc', ink, 0.45);
      V.part(x, V.circle(14, 8.9, 1.15), '#f8eedc', ink, 0.45);
      V.fill(x, V.circle(13.4, 7.1, 0.75), '#f8eedc'); V.fill(x, V.circle(14, 8.9, 0.75), '#f8eedc');
      const meat = V.blob(6.2, 5.4, 5.4, 4.4, 1.3, 5, 0.06);
      V.part(x, meat, V.rg(x, 4.6, 3.6, 7, '#f29a64', '#d2603a', '#963420'), ink, 0.6);
      x.strokeStyle = 'rgba(90,24,8,0.5)'; x.lineWidth = 0.5;
      for (const [a, b, c2, d] of [[3.4, 6.6, 5, 5.6], [6.4, 7.6, 8.2, 6.6], [5.4, 3.4, 7, 2.6]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.stroke(); }
      V.shine(x, 4.2, 3, 1.6, 0.8, 0.45, -0.4);
    }, 14);
  },

  heart(f) {
    return V.make(9, 8, (x) => {
      const h = (c) => { c.moveTo(4.5, 7.4); c.bezierCurveTo(0.2, 4.6, 0.3, 0.7, 2.5, 0.7); c.bezierCurveTo(3.6, 0.7, 4.3, 1.5, 4.5, 2.3); c.bezierCurveTo(4.7, 1.5, 5.4, 0.7, 6.5, 0.7); c.bezierCurveTo(8.7, 0.7, 8.8, 4.6, 4.5, 7.4); c.closePath(); };
      if (f === 0) {
        V.part(x, h, V.rg(x, 3, 2.4, 6, '#ff9aa8', '#f2384a', '#b8122a'), '#3a0612', 0.6);
        V.shine(x, 2.7, 2.4, 1, 0.6, 0.75, -0.6);
      } else {
        V.part(x, h, 'rgba(30,16,26,0.55)', 'rgba(255,255,255,0.55)', 0.55);
      }
    }, 16);
  },

  fireball(f) {
    return V.make(10, 7, (x) => {
      V.fill(x, V.circle(5.5, 3.5, 3.5), V.rg(x, 5.5, 3.5, 3.5, 'rgba(255,240,170,0.9)', 'rgba(255,150,40,0.6)', 'rgba(255,80,20,0)'));
      const pts = f ? [[2.6, 1.2], [1, 3.5], [2.8, 5.8]] : [[2.2, 1.8], [0.4, 3.3], [2.2, 5.2]];
      V.part(x, (c) => { c.moveTo(5.5, 0.9); c.quadraticCurveTo(pts[0][0], pts[0][1], pts[1][0], pts[1][1]); c.quadraticCurveTo(pts[2][0], pts[2][1], 5.5, 6.1); c.arc(5.5, 3.5, 2.6, Math.PI / 2, -Math.PI / 2, true); c.closePath(); }, '#ff6a22', '#6a1a06', 0.4);
      V.fill(x, V.circle(5.8, 3.5, 1.9), '#ffb43a');
      V.fill(x, V.circle(6.1, 3.3, 1.1), '#fff6c0');
    }, 14);
  },

  boulder() {
    return V.make(18, 18, (x) => {
      const rock = V.blob(9, 9.4, 8, 7.6, 2.2, 6, 0.08);
      V.part(x, rock, V.rg(x, 6.4, 6.2, 11, '#d2c4ae', '#9a8a76', '#5c5046'), '#2a221e', 0.7);
      V.shade(x, rock, 'rgba(40,28,20,0.25)', 1.6, 1.8);
      x.strokeStyle = 'rgba(42,34,30,0.6)'; x.lineWidth = 0.45;
      x.beginPath(); x.moveTo(10, 4); x.lineTo(9, 7.6); x.lineTo(11.4, 9.6); x.moveTo(5, 11); x.lineTo(7.4, 12.6); x.stroke();
      V.shine(x, 6, 5.6, 2.2, 1.2, 0.3, -0.5);
    }, 12);
  },

  // ---------------- Scenery on the land below ----------------
  palm() {
    return V.make(26, 39, (x) => {
      const ink = '#10200c';
      // curved trunk
      const trunk = (c) => { c.moveTo(11.4, 39); c.quadraticCurveTo(10.6, 24, 13.6, 12.6); c.lineTo(15.6, 12.8); c.quadraticCurveTo(13.4, 24, 14.6, 39); c.closePath(); };
      V.part(x, trunk, V.lg(x, 11, 0, 15, 0, '#b07a44', '#8a5a2e', '#5e3a1a'), ink, 0.6);
      x.strokeStyle = 'rgba(60,34,14,0.6)'; x.lineWidth = 0.4;
      for (let y = 15; y < 38; y += 2.6) { const t = (y - 12.6) / 26.4; const xm = 14.6 - t * 2.4 + t * t * 1.0; x.beginPath(); x.moveTo(xm - 1.3, y); x.quadraticCurveTo(xm, y + 0.7, xm + 1.4, y - 0.1); x.stroke(); }
      // fronds
      const leaf = (ang, len, droop) => (c) => {
        const ox = 14.6, oy = 12.2;
        const ex = ox + Math.cos(ang) * len, ey = oy + Math.sin(ang) * len + droop;
        const mx = ox + Math.cos(ang) * len * 0.5, my = oy + Math.sin(ang) * len * 0.5 - 2.2;
        const nx = -Math.sin(ang) * 2.2, ny = Math.cos(ang) * 2.2;
        c.moveTo(ox, oy);
        c.quadraticCurveTo(mx + nx, my + ny - 1, ex, ey);
        c.quadraticCurveTo(mx - nx, my - ny + 1.5, ox, oy);
        c.closePath();
      };
      const leaves = [[Math.PI, 12.4, 6], [Math.PI * 1.18, 10.6, 3.4], [Math.PI * 1.45, 8, 1], [Math.PI * 1.7, 9.6, 2], [Math.PI * 1.92, 11, 4.6], [Math.PI * 0.05, 10.4, 7.2], [Math.PI * 0.85, 9.4, 7.6]];
      for (const [a, l, d] of leaves) {
        V.part(x, leaf(a, l, d), V.lg(x, 14.6 + Math.cos(a) * 2, 10, 14.6 + Math.cos(a) * l, 12 + d, '#7ad65a', '#3e9e3a', '#256a28'), ink, 0.5);
        x.strokeStyle = 'rgba(20,60,20,0.6)'; x.lineWidth = 0.3;
        x.beginPath(); x.moveTo(14.6, 12.2); x.quadraticCurveTo(14.6 + Math.cos(a) * l * 0.5, 12.2 + Math.sin(a) * l * 0.5 - 1.6, 14.6 + Math.cos(a) * l, 12.2 + Math.sin(a) * l + d); x.stroke();
      }
      for (const [cx, cy] of [[13.6, 13.6], [15.6, 13.8], [14.6, 15]]) V.part(x, V.circle(cx, cy, 1.1), V.rg(x, cx - 0.4, cy - 0.4, 1.4, '#a2683a', '#5a3214'), ink, 0.35);
    }, 10);
  },
  fern() {
    return V.make(18, 8, (x) => {
      const ink = '#10200c';
      for (const [a, l, c] of [[-2.6, 8.4, '#2e7a2e'], [-0.55, 8.4, '#2e7a2e'], [-2.1, 7.6, '#4aa83e'], [-1.05, 7.6, '#4aa83e'], [-1.58, 6.8, '#62c04a']]) {
        const ex = 9 + Math.cos(a) * l, ey = 8 + Math.sin(a) * l * 0.85;
        V.part(x, (cc) => { cc.moveTo(9, 8); cc.quadraticCurveTo(9 + Math.cos(a) * l * 0.5 - 1.2, 8 + Math.sin(a) * l * 0.5 - 0.6, ex, ey); cc.quadraticCurveTo(9 + Math.cos(a) * l * 0.5 + 1.2, 8 + Math.sin(a) * l * 0.5 + 1, 9, 8); }, c, ink, 0.4);
      }
    }, 12);
  },
  pine() {
    return V.make(16, 20, (x) => {
      const ink = '#0c1a18';
      V.part(x, (c) => c.rect(7, 16, 2, 4), '#6a4422', ink, 0.45);
      const tiers = [[8, 7.8, 17.2, 7.6], [8, 4.2, 12.8, 6.2], [8, 0.4, 8.2, 4.6]];
      for (const [cx, top, bot, half] of tiers) {
        const t = (c) => { c.moveTo(cx, top); c.quadraticCurveTo(cx - half * 0.4, (top + bot) / 2, cx - half, bot); c.quadraticCurveTo(cx, bot - 1.4, cx + half, bot); c.quadraticCurveTo(cx + half * 0.4, (top + bot) / 2, cx, top); c.closePath(); };
        V.part(x, t, V.lg(x, cx - half, 0, cx + half, 0, '#4a9a72', '#2e6e52', '#1a4436'), ink, 0.45);
        x.save(); x.beginPath(); t(x); x.clip();
        V.fill(x, (c) => { c.moveTo(cx, top); c.lineTo(cx - half, bot); c.lineTo(cx - half * 0.55, bot); c.closePath(); }, 'rgba(230,245,255,0.25)');
        x.restore();
      }
    }, 10);
  },
  snowRock() {
    return V.make(18, 8, (x) => {
      const rock = (c) => { c.moveTo(0.8, 7.6); c.quadraticCurveTo(2, 2.2, 7.6, 1.2); c.quadraticCurveTo(14, 0.6, 17.2, 7.6); c.closePath(); };
      V.part(x, rock, V.lg(x, 0, 1, 0, 8, '#9a98aa', '#6e6c80', '#4c4a5c'), '#1a1a24', 0.5);
      V.part(x, (c) => { c.moveTo(3, 3.6); c.quadraticCurveTo(7, 0.4, 13.6, 1.8); c.quadraticCurveTo(15.6, 3, 14.6, 3.8); c.quadraticCurveTo(12, 3, 10.4, 4.2); c.quadraticCurveTo(8, 3.2, 6, 4.4); c.quadraticCurveTo(4, 3.8, 3, 3.6); c.closePath(); }, '#f4f8ff', 'rgba(26,26,36,0.6)', 0.35);
    }, 10);
  },
  seaRock() {
    return V.make(14, 13, (x) => {
      const ink = '#0a1a1e';
      V.part(x, (c) => { c.moveTo(1.2, 12); c.quadraticCurveTo(0.6, 4, 3, 2); c.quadraticCurveTo(7, 0.6, 11, 2); c.quadraticCurveTo(13.4, 4, 12.8, 12); c.closePath(); }, V.lg(x, 1, 0, 13, 0, '#8a9a9a', '#5e6e6e', '#3e4a4a'), ink, 0.5);
      V.part(x, V.ell(7, 2.2, 4.4, 1.4), V.lg(x, 0, 1, 0, 3.6, '#8ad46a', '#4a9a4a'), ink, 0.4);
      V.part(x, V.ell(7, 12, 6.6, 1.1), 'rgba(235,248,255,0.9)', null);
    }, 10);
  },
  rock() {
    return V.make(16, 13, (x) => {
      const r = V.blob(8, 7.4, 7, 5.4, 4, 5, 0.08);
      V.part(x, r, V.rg(x, 5.6, 4.6, 9, '#d09a6a', '#a0603c', '#62341e'), '#2a120a', 0.55);
      V.shine(x, 5.6, 4.6, 2, 1, 0.25, -0.3);
    }, 10);
  },
  // A round jungle bush with a few flowers
  bush() {
    return V.make(18, 11, (x) => {
      const ink = '#10200c';
      const puffs = [[5, 7, 4.2], [13, 7.2, 4], [9, 5, 4.8]];
      x.fillStyle = ink; for (const [cx, cy, r] of puffs) { x.beginPath(); x.arc(cx, cy, r + 0.5, 0, Math.PI * 2); x.fill(); }
      for (const [cx, cy, r] of puffs) V.fill(x, V.circle(cx, cy, r), V.rg(x, cx - r * 0.4, cy - r * 0.5, r * 1.5, '#8ee062', '#4aa83e', '#236a2a'));
      x.globalCompositeOperation = 'source-atop';                       // shade only the bush itself, near the ground
      x.fillStyle = 'rgba(16,60,20,0.3)'; x.fillRect(0, 9.6, 18, 1.4);
      x.globalCompositeOperation = 'source-over';
      for (const [fx, fy, c] of [[4.4, 5.4, '#ff6a7a'], [11.6, 4.2, '#ffd84a'], [14.2, 7.4, '#ff6a7a'], [7.6, 8, '#fff2f0']]) {
        V.part(x, V.circle(fx, fy, 0.95), c, 'rgba(60,20,20,0.6)', 0.25);
        V.fill(x, V.circle(fx, fy, 0.35), '#ffb400');
      }
    }, 10);
  },
  // A bare, sun-bleached tree for the canyon
  deadTree() {
    return V.make(16, 20, (x) => {
      const ink = '#2a120a';
      x.lineCap = 'round'; x.lineJoin = 'round';
      const branches = [[[8, 20], [7.6, 11], [8.6, 3.4]], [[7.8, 13], [4, 9.4], [2.2, 5]], [[8, 10.6], [11.6, 7.4], [13.8, 3.6]], [[4.6, 10], [2.6, 10.2], [1, 8.6]], [[11, 8], [13.6, 8.4], [15, 7.2]], [[8.3, 6.4], [6.4, 4], [5.8, 1.6]]];
      const run = (w, c) => { for (const [i, b] of branches.entries()) { x.strokeStyle = c; x.lineWidth = Math.max(0.5, w * (i === 0 ? 1 : i < 3 ? 0.62 : 0.4)); x.beginPath(); x.moveTo(b[0][0], b[0][1]); x.quadraticCurveTo(b[1][0], b[1][1], b[2][0], b[2][1]); x.stroke(); } };
      run(3.4, ink); run(2.2, '#b08a6a');
      x.strokeStyle = 'rgba(255,240,220,0.4)'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(7.5, 19); x.quadraticCurveTo(7.1, 12, 7.9, 5); x.stroke();
    }, 10);
  },
  // A flat-topped rock tower (a mesa) for the canyon
  mesa() {
    return V.make(34, 26, (x) => {
      const ink = '#2a120a';
      const body = (c) => { c.moveTo(1, 25.6); c.quadraticCurveTo(4.4, 20, 6, 6.4); c.quadraticCurveTo(6.4, 3.4, 9, 3); c.lineTo(25.4, 2.4); c.quadraticCurveTo(28, 2.8, 28.4, 6); c.quadraticCurveTo(29.6, 20, 33, 25.6); c.closePath(); };
      V.part(x, body, V.lg(x, 4, 0, 30, 0, '#e09a68', '#b8664a', '#7a3c30'), ink, 0.6);
      x.save(); x.beginPath(); body(x); x.clip();
      x.strokeStyle = 'rgba(90,40,30,0.5)'; x.lineWidth = 0.6;
      for (let y = 7; y < 25; y += 3.6) { x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(10, y + 1.4, 22, y - 1.2, 34, y + 0.6); x.stroke(); }
      x.fillStyle = 'rgba(60,24,30,0.3)'; x.beginPath(); x.moveTo(21, 0); x.lineTo(34, 0); x.lineTo(34, 26); x.lineTo(24, 26); x.quadraticCurveTo(20, 14, 21, 0); x.fill();
      x.fillStyle = 'rgba(255,220,170,0.28)'; x.beginPath(); x.moveTo(6, 4); x.lineTo(10, 3); x.quadraticCurveTo(8.4, 14, 5.4, 25); x.lineTo(1, 25.6); x.quadraticCurveTo(5, 16, 6, 4); x.fill();
      x.restore();
      V.part(x, V.ell(17.2, 3.2, 10.6, 1.7), V.lg(x, 0, 1.4, 0, 5, '#f4bc84', '#cc8458'), ink, 0.5);
      for (const [rx, ry, r] of [[4.6, 24.6, 1.7], [29.4, 24.8, 1.5], [9, 25, 1.1]]) V.part(x, V.blob(rx, ry, r * 1.2, r, rx, 5, 0.1), '#a05c40', ink, 0.4);
    }, 8);
  },
  // A sandy island with palms, ringed with foam
  island() {
    return V.make(44, 30, (x) => {
      const ink = '#0a1a1e';
      V.fill(x, V.ell(22, 26.6, 21, 3), 'rgba(240,250,255,0.85)');
      V.fill(x, V.ell(22, 26.2, 18.6, 2.3), '#7fd0e8');
      V.part(x, (c) => { c.moveTo(4.6, 26.6); c.quadraticCurveTo(9, 20.2, 22, 19.8); c.quadraticCurveTo(35, 20.2, 39.4, 26.6); c.quadraticCurveTo(22, 28.6, 4.6, 26.6); c.closePath(); }, V.lg(x, 0, 19.6, 0, 28, '#fff0b8', '#e8c47a', '#c49a56'), ink, 0.5);
      V.fill(x, V.ell(20, 22.4, 9, 1.6), 'rgba(110,190,90,0.75)');
      const palm = ART.palm();
      x.drawImage(palm, 4.6, 2.4, 13.4, 20);
      x.drawImage(palm, 18, -1.6, 16.6, 24.9);
      V.part(x, V.blob(31.6, 23.4, 2.2, 1.6, 2, 5, 0.1), '#8a8f92', ink, 0.4);
    }, 8);
  },
  crystal() {
    return V.make(12, 10, (x) => {
      x.translate(1, 0);
      V.fill(x, V.circle(5, 6, 5), V.rg(x, 5, 6, 5, 'rgba(120,240,255,0.45)', 'rgba(120,240,255,0)'));
      for (const [cx, h, w, a] of [[3, 6, 1.4, -0.35], [7, 6.4, 1.4, 0.35], [5, 8.6, 1.8, 0]]) {
        x.save(); x.translate(cx, 9.6); x.rotate(a);
        V.part(x, V.poly([[-w, 0], [-w, -h + w], [0, -h], [w, -h + w], [w, 0]]), V.lg(x, -w, 0, w, 0, '#d8ffff', '#5ad8ea', '#2a8aa8'), '#0a2a3a', 0.4);
        x.restore();
      }
    }, 12);
  },
  mushroom() {
    return V.make(10, 9, (x) => {
      V.fill(x, V.circle(5, 4, 4.8), V.rg(x, 5, 4, 4.8, 'rgba(255,140,230,0.4)', 'rgba(255,140,230,0)'));
      V.part(x, (c) => c.roundRect(4, 4, 2, 4.6, 0.8), '#f4e8f8', '#2a0a2a', 0.4);
      V.part(x, (c) => { c.moveTo(0.8, 5); c.quadraticCurveTo(1, 0.6, 5, 0.6); c.quadraticCurveTo(9, 0.6, 9.2, 5); c.closePath(); }, V.lg(x, 0, 0.6, 0, 5, '#ff8ae8', '#c83ab0'), '#2a0a2a', 0.45);
      for (const [dx, dy, r] of [[3, 2.6, 0.7], [6.4, 2, 0.6], [5, 3.8, 0.5]]) V.fill(x, V.circle(dx, dy, r), '#ffe8fc');
    }, 12);
  },
  stalagmite() {
    return V.make(10, 10, (x) => {
      V.part(x, (c) => { c.moveTo(1, 10); c.quadraticCurveTo(4, 6, 5, 0.4); c.quadraticCurveTo(6, 6, 9, 10); c.closePath(); }, V.lg(x, 1, 0, 9, 0, '#7a6a98', '#4a3e66', '#2a2240'), '#0a0814', 0.45);
    }, 10);
  },

  // ---------------- A crisp cartoon cloud ----------------
  cloud() {
    return V.make(64, 32, (x) => {
      const puffs = [[14, 20, 9], [26, 14, 11], [39, 16, 10], [50, 21, 8], [31, 19, 10]];   // kept inside the 64 x 32 canvas
      x.fillStyle = '#c4d6ec';
      for (const [px, py, r] of puffs) { x.beginPath(); x.arc(px + 1, py + 2.2, r, 0, Math.PI * 2); x.fill(); }
      const g = V.lg(x, 0, 2, 0, 31, '#ffffff', '#f4f8fd', '#dde8f5');
      x.fillStyle = g;
      for (const [px, py, r] of puffs) { x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill(); }
      V.shine(x, 24, 8, 6, 2.4, 0.6, -0.2);
    }, 8);
  },

  // ---------------- The title logo ----------------
  logo() {
    return V.make(224, 62, (x) => {
      const F = GameFont.family;
      const line = (text, cy, size, fillFn, seed) => {
        x.font = '700 ' + size + 'px "' + F + '", "Trebuchet MS", sans-serif';
        x.textBaseline = 'middle'; x.textAlign = 'center';
        const widths = [...text].map(ch => x.measureText(ch).width * 0.96);
        const total = widths.reduce((a, b) => a + b, 0);
        let px = 112 - total / 2;
        const glyphs = [...text].map((ch, i) => {
          const g = { ch, x: px + widths[i] / 2, y: cy + Math.sin(i * 1.7 + seed) * 1.4, r: Math.sin(i * 2.3 + seed) * 0.06 };
          px += widths[i];
          return g;
        });
        const each = (fn) => glyphs.forEach(g => { if (g.ch === ' ') return; x.save(); x.translate(g.x, g.y); x.rotate(g.r); fn(g); x.restore(); });
        each(g => { x.fillStyle = 'rgba(20,8,4,0.45)'; x.fillText(g.ch, 1.6, 2.6); });           // drop shadow
        each(g => { x.lineWidth = size * 0.22; x.strokeStyle = '#2a1408'; x.strokeText(g.ch, 0, 0); });   // thick outline
        each(g => { x.lineWidth = size * 0.09; x.strokeStyle = 'rgba(80,36,12,0.9)'; x.strokeText(g.ch, 0, 0); });     // inner rim
        each(g => { x.fillStyle = fillFn(size); x.fillText(g.ch, 0, 0); });
      };
      line('STONE AGE', 17, 27, (s) => V.lg(x, 0, -s * 0.45, 0, s * 0.45, '#fff0cc', '#e2b47a', '#a8723e'), 0.4);
      line('DASH', 45, 32, (s) => V.lg(x, 0, -s * 0.45, 0, s * 0.45, '#fff2a0', '#ffb43a', '#e2541e'), 2.1);
    }, 6);
  },
};

// =====================================================================
//  Paint every sprite and store it in Sprites.sheets. Called once from startGame.
// =====================================================================
const VectorArt = {
  init() {
    const frames = (fn, n) => Array.from({ length: n }, (_, i) => fn(i));
    V.sheet('coin', frames(ART.coin, 4));
    V.sheet('heart', frames(ART.heart, 2));
    V.sheet('torch', frames(ART.torch, 2));
    V.sheet('fireball', frames(ART.fireball, 2));
    for (const name of ['gem', 'egg', 'feather', 'meat', 'boulder', 'palm', 'fern', 'bush', 'pine', 'snowRock', 'seaRock', 'island', 'rock', 'mesa', 'deadTree', 'crystal', 'mushroom', 'stalagmite']) {
      V.sheet(name, [ART[name]()]);
    }
    Sprites.cloud = ART.cloud();
    Sprites.logo = ART.logo();
  },
};
