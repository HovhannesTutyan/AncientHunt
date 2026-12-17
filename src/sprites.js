/* =====================================================================
   sprites.js  -  shared drawing helpers: sprite sheets, canvases, text
   ---------------------------------------------------------------------
   The art itself lives elsewhere:
     src/vector.js  - items, scenery, clouds, logo (drawn in code)
     src/images.js  - every character: hero, pterosaur, enemies, boss, animals (pictures in art/)
   Both put their pictures into Sprites.sheets under a name, and the rest
   of the game draws them by that name.

   Every picture remembers its size in game units in .lw / .lh (its
   "logical" width and height), whatever its size in pixels.
   ===================================================================== */
const Sprites = {
  sheets: {},   // name -> { frames: [canvas], flipped: [canvas], w, h }
  cloud: null,  // the soft cloud and the title logo (made in vector.js)
  logo: null,

  // Make a blank canvas of a given size.
  makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  },

  // A copy of a picture close to the size it will be drawn at (pxW real pixels
  // wide). Each copy is half the size of the one before and is made the first
  // time it is needed. Far-away things are drawn from the small copies: that is
  // much faster than shrinking the big picture every frame, and it does not shimmer.
  mip(img, pxW) {
    let m = img;
    while (m.width > pxW * 2 && m.width > 24 && m.height > 24) {
      if (!m.half) {
        const c = this.makeCanvas(Math.ceil(m.width / 2), Math.ceil(m.height / 2)), x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(m, 0, 0, c.width, c.height);
        m.half = c;
      }
      m = m.half;
    }
    return m;
  },

  // Mirror a canvas horizontally.
  flip(src) {
    const c = this.makeCanvas(src.width, src.height);
    const ctx = c.getContext('2d');
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    return c;
  },

  // Draw a picture at its logical size (or a given size)
  blit(ctx, img, x, y, w, h) { ctx.drawImage(img, x, y, w === undefined ? img.lw : w, h === undefined ? img.lh : h); },

  // Draw a frame of a sheet centred horizontally at x, with its bottom at y.
  draw(ctx, name, frame, x, y, flipped) {
    const s = this.sheets[name];
    const list = flipped ? s.flipped : s.frames;
    const img = list[((frame % list.length) + list.length) % list.length];
    ctx.drawImage(img, x - img.lw / 2, y - img.lh, img.lw, img.lh);
  },

  // ---------------- TEXT ----------------
  // The rounded Fredoka font (src/font.js), falling back to system fonts. opts: { scale, shadow, outline, align }
  font(scale) { return '600 ' + (7 * scale) + 'px "Fredoka", "Trebuchet MS", "Segoe UI", Verdana, sans-serif'; },
  textWidth(str, scale = 1, ctx) {
    const c = ctx || (this._measure || (this._measure = this.makeCanvas(1, 1).getContext('2d')));
    c.font = this.font(scale);
    return c.measureText(String(str).toUpperCase()).width;
  },
  text(ctx, str, x, y, color = '#fff', opts = {}) {
    const scale = opts.scale || 1;
    str = String(str).toUpperCase();
    ctx.font = this.font(scale);
    ctx.textBaseline = 'top';
    ctx.textAlign = opts.align || 'left';
    y -= scale;
    if (opts.outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 1.6 * scale;
      ctx.strokeStyle = opts.outline;
      ctx.strokeText(str, x, y);
    } else if (opts.shadow) {
      ctx.fillStyle = opts.shadow;
      ctx.fillText(str, x + 0.7 * scale, y + 0.7 * scale);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.textAlign = 'left';
  },
};
