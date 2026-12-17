/* =====================================================================
   images.js  -  the character pictures: hero, his pterosaur, the baby
   buddy, enemies, the boss, the animals on the land and the plesiosaur
   ---------------------------------------------------------------------
   Each character is one PNG in art/: a row of poses, all the same size,
   on a transparent background. tools/cut_art.py makes these files from
   the big sheets in art/source/ and prints the numbers for this table.

   HOW TO CHANGE A CHARACTER
   1. Replace its sheet in art/source/ (same poses, in the same order).
   2. Run:  python tools/cut_art.py
   3. Copy the cell / anchor (and club) numbers it prints into this table.
   ===================================================================== */

const IMAGE_ART = {
  // file    - the picture in art/
  // frames  - how many poses are in the row
  // cell    - size of one pose in the file, in pixels
  // anchor  - a fixed point on the body, in pixels inside one pose (the middle of the feet, the eyes, the beak...)
  // width   - how wide one pose is in the game, in game units
  // sheet   - also put it in Sprites.sheets under this name (for things the world draws by name: enemies, animals)
  // flip    - the sheet also gets a mirrored copy (it can face both ways)

  // The hero, seen from behind. Poses: 0 ready, 1 club pulled back, 2 mid-swing, 3 end of swing, 4 hurt.
  // club = the middle of the stone club head in each pose (the torch flame is drawn there)
  hero:      { file: 'hero.png', frames: 5, cell: [297, 284], anchor: [134.5, 280], width: 44,
               club: [[233, 112], [189, 56], [270, 74], [27, 120], null] },
  // The hero from the front, for the title screen. Poses: 0 relaxed, 1 the same with his eyes closed (a blink), 2 cheering.
  herofront: { file: 'herofront.png', frames: 3, cell: [336, 498], anchor: [164, 494], width: 31 },
  // His pterosaur, seen from behind. Poses: wings up, level, down.
  mount:     { file: 'mount.png', frames: 3, cell: [336, 215], anchor: [168, 211], width: 67 },
  // The baby buddy (egg power-up), seen from behind. Poses: wings up, level, down.
  baby:      { file: 'baby.png', frames: 3, cell: [544, 343], anchor: [271.4, 339], width: 26, sheet: 'baby' },

  // Enemies. Poses: pterodactyl = wings up, level, down;  redclaw = hands open, hands closing;  the others = wings up, down
  ptero:     { file: 'ptero.png',     frames: 3, cell: [426, 272], anchor: [213, 268],     width: 36,   sheet: 'pteroF' },
  redclaw:   { file: 'redclaw.png',   frames: 2, cell: [433, 286], anchor: [205.5, 282],   width: 31,   sheet: 'redClaw' },
  dragonfly: { file: 'dragonfly.png', frames: 2, cell: [347, 267], anchor: [343, 167.9],   width: 19,   sheet: 'dragonfly', flip: true },
  bird:      { file: 'bird.png',      frames: 2, cell: [320, 326], anchor: [316, 163.5],   width: 13.5, sheet: 'bird', flip: true },
  bat:       { file: 'bat.png',       frames: 2, cell: [384, 235], anchor: [192.5, 98.4],  width: 14.5, sheet: 'bat' },
  // The same enemies knocked out (one pose each, dizzy, with stars), shown while they fall out of the sky
  pteroOut:     { file: 'ptero-out.png',     frames: 1, cell: [385, 305], anchor: [192, 152],   width: 32.5, sheet: 'pteroOut' },
  redclawOut:   { file: 'redclaw-out.png',   frames: 1, cell: [410, 295], anchor: [204.5, 147], width: 29.5, sheet: 'redClawOut' },
  dragonflyOut: { file: 'dragonfly-out.png', frames: 1, cell: [334, 283], anchor: [166.5, 141], width: 16,   sheet: 'dragonflyOut', flip: true },
  birdOut:      { file: 'bird-out.png',      frames: 1, cell: [321, 303], anchor: [160, 151],   width: 12.5, sheet: 'birdOut', flip: true },
  batOut:       { file: 'bat-out.png',       frames: 1, cell: [369, 289], anchor: [184, 144],   width: 14,   sheet: 'batOut' },
  // The boss. Poses: flying, roaring, grabbing.
  tyrant:    { file: 'tyrant.png',    frames: 3, cell: [546, 364], anchor: [272.5, 360],   width: 36,   sheet: 'tyrant' },

  // Animals walking on the land far below (side view, facing right). Poses: two walking steps.
  // (how big each one looks in the world is ANIMAL_SIZE in biomes.js)
  bronto:    { file: 'bronto.png',    frames: 2, cell: [380, 282], anchor: [213.6, 278],   width: 40,   sheet: 'bronto', flip: true },
  stego:     { file: 'stego.png',     frames: 2, cell: [378, 221], anchor: [191, 217],     width: 32,   sheet: 'stego', flip: true },
  trike:     { file: 'trike.png',     frames: 2, cell: [368, 221], anchor: [205, 217],     width: 36,   sheet: 'trike', flip: true },
  mammoth:   { file: 'mammoth.png',   frames: 2, cell: [474, 330], anchor: [230.7, 326],   width: 28,   sheet: 'mammoth', flip: true },
  raptor:    { file: 'raptor.png',    frames: 2, cell: [450, 266], anchor: [259.5, 262],   width: 28,   sheet: 'raptor', flip: true },
  // The plesiosaur that rises out of the sea in the ocean zone (side view). Poses: mouth closed, mouth open.
  plesiosaur: { file: 'plesiosaur.png', frames: 2, cell: [489, 520], anchor: [181, 516],   width: 44 },
};

const ImageArt = {
  frames: {},        // name -> the list of poses (small canvases), once that picture has loaded
  loading: null,

  has(name) { return !!this.frames[name]; },

  // Start loading every picture. The promise always finishes, even when a file is
  // missing or the connection hangs: the game then starts without that character,
  // and it appears as soon as its picture does arrive.
  start() {
    const one = (name, tries = 2) => new Promise((done) => {
      const def = IMAGE_ART[name], img = new Image();
      img.onload = () => {
        this.frames[name] = this.slice(img, def);
        if (def.sheet) V.sheet(def.sheet, this.frames[name], def.flip);
        done();
      };
      img.onerror = () => (tries > 1 ? setTimeout(() => one(name, tries - 1).then(done), 800) : done());   // try once more
      img.src = 'art/' + def.file;
    });
    const all = Promise.all(Object.keys(IMAGE_ART).map(name => one(name)));
    this.loading = Promise.race([all, new Promise(done => setTimeout(done, 15000))]);
    return this.loading;
  },

  // Cut the row of poses into one small canvas per pose
  slice(img, def) {
    const [cw, ch] = def.cell, list = [];
    for (let i = 0; i < def.frames; i++) {
      const c = Sprites.makeCanvas(cw, ch);
      c.getContext('2d').drawImage(img, -i * cw, 0);
      c.lw = def.width; c.lh = def.width * ch / cw;
      list.push(c);
    }
    return list;
  },

  // Draw one pose with its anchor point at (x, y), in game units. size = extra scale.
  draw(ctx, name, frame, x = 0, y = 0, size = 1) {
    if (!this.frames[name]) return;                              // (not loaded yet)
    const def = IMAGE_ART[name], img = this.frames[name][frame];
    const u = def.width / def.cell[0] * size;                    // game units per picture pixel
    const m = ctx.getTransform(), w = def.cell[0] * u;
    // (Sprites.mip picks a copy close to the size on screen: faster, and smooth when small)
    ctx.drawImage(Sprites.mip(img, w * Math.hypot(m.a, m.b)), x - def.anchor[0] * u, y - def.anchor[1] * u, w, def.cell[1] * u);
  },

  // Where a point of a pose (in picture pixels) ends up, in game units from the anchor
  point(name, px, py, size = 1) {
    const def = IMAGE_ART[name], u = def.width / def.cell[0] * size;
    return [(px - def.anchor[0]) * u, (py - def.anchor[1]) * u];
  },
};
ImageArt.start();
