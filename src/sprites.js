/* =====================================================================
   sprites.js  -  ALL pixel art for Stone Age Dash
   ---------------------------------------------------------------------
   HOW THE PIXEL ART FORMAT WORKS
   Every sprite is a list of strings. Each character is ONE pixel.
     '.'  = transparent (nothing drawn)
     any other letter = a colour looked up in the sprite's palette.
   Example:  ".rr."  ->  transparent, red, red, transparent

   Sprites marked  outline: true  get a 1-pixel dark outline added
   automatically around their silhouette, so characters stay readable
   on busy backgrounds. That means you only draw the "inside" colours.

   Sprites are drawn facing RIGHT. Enemies get a mirrored copy made
   automatically so they can face left (toward the hero).

   To edit a sprite: change letters below, save, reload the page.
   ===================================================================== */

// ---------------------------------------------------------------------
// PALETTES  (letter -> colour). Each group has a small, limited palette.
// ---------------------------------------------------------------------
const PAL = {
  hero: {
    k: '#1a0e0a', // outline / pupils
    h: '#5a2e16', // hair
    H: '#8e5226', // hair highlight
    d: '#3a1a0c', // hair shadow
    s: '#f2b07a', // skin
    S: '#c27646', // skin shadow
    f: '#d48a3a', // fur tunic
    F: '#9c5a22', // fur shadow
    g: '#5e3414', // fur spots
    t: '#4a2c14', // strap
    b: '#f6eed2', // bone
    B: '#c6b48a', // bone shadow
    c: '#9a9aa8', // club stone
    C: '#5e5e6c', // club stone dark
    L: '#d4d4e0', // club stone light
    w: '#8c5a2e', // club handle wood
    e: '#ffffff', // eye white
    m: '#8a1e1e', // mouth
    r: '#e46a5a', // tongue / blush
  },
  raptor: { g: '#5aa83e', G: '#2f6e24', y: '#dcd472', e: '#ffffff', k: '#140c10', w: '#f4f0e0', r: '#a8283a', c: '#e8dcb8' },
  trike:  { b: '#7c8c5a', B: '#4e5c36', l: '#bcbc86', f: '#d0783a', F: '#8a4220', h: '#f2eacc', H: '#bcae8c', e: '#ffffff', k: '#140c10' },
  ptero:  { p: '#b05e48', P: '#743628', m: '#e09a76', M: '#b46a50', y: '#ecc650', e: '#ffffff', k: '#140c10' },
  fly:    { b: '#3aa8a0', B: '#1e706c', w: '#e0f4ff', W: '#98c4e8', e: '#e8404a' },
  boulder:{ r: '#8c7c6a', R: '#5c5046', l: '#b8a892', k: '#2a221e' },
  bat:    { v: '#6a4488', V: '#3e2456', e: '#ff6a5a', w: '#ffffff' },
  plant:  { g: '#4c9e3a', G: '#2a6a28', r: '#dc4252', R: '#a2283a', w: '#fffaf0', y: '#f4e070', l: '#74c64c', m: '#4a0a18' },
  cat:    { o: '#dc9e4a', O: '#a86a28', d: '#6a3a18', w: '#ffffff', l: '#f2dcaa', e: '#ffe04a', k: '#140c10', n: '#3a1a10' },
  trex:   { t: '#6c8e3a', T: '#46602a', u: '#ccbc7c', k: '#140c10', e: '#f4d040', w: '#fffaf0', m: '#7a1a22', c: '#e8dcb8' },
  baby:   { a: '#64c4d4', A: '#3a8ca4', u: '#f2f2b4', e: '#ffffff', k: '#140c10', r: '#e46a8a' },
  coin:   { y: '#f8d23a', Y: '#c48c10', l: '#fff6a8' },
  gem:    { a: '#f2a422', A: '#c06810', l: '#ffe48a', m: '#3a2010' },
  item:   { w: '#f6eedc', S: '#c8bca6', g: '#7cc262', G: '#4a8a3a', y: '#ffe25a', o: '#ff9a2a', r: '#e8402a',
            n: '#8c5a2e', N: '#5a3a1c', l: '#bfe8ff', b: '#78b4e0', q: '#e8e0c8', m: '#c8443a', M: '#8e2a26',
            B: '#f6eed2', h: '#ff4a5a', H: '#ff9aa4', R: '#b0283a', x: '#6a6a7a', X: '#44444e' },
  prop:   { w: '#9a6a3a', W: '#6a4422', r: '#c89a5a', R: '#8a6236', l: '#e2c08a',
            s: '#7a8494', S: '#4a5262', L: '#aeb8c8', k: '#1a1418',
            c: '#62f0ff', C: '#2098c0', i: '#e6ffff', m: '#ff62d0', M: '#b0309a', p: '#ffd0f4', t: '#d8d0b8', T: '#a89c80',
            g: '#8a7c6a', G: '#5c5046', q: '#b8a892' },
  fx:     { y: '#fff27a', o: '#ffa83a', r: '#ff5a2a', w: '#ffffff' },
};

// ---------------------------------------------------------------------
// HERO PARTS
// The hero is built from parts (legs, torso, head, club...) stamped
// together into frames. Each part is outlined on its own, which gives
// the crisp "cartoon" separation between arm, club and body.
// ---------------------------------------------------------------------
const HERO_PARTS = {
  // Head facing right: spiky hair, fringe, face area (skin) on the right.
  head: [
    "..h..h...h....",
    ".hh.hhh.hhh.h.",
    ".hhhhhHhhhhhh.",
    "hhhHhhhhHhhhhh",
    "hhhhhhhHhhhhhh",
    "hhhdhhhhhhhhhh",
    "hhdhhhhhshhhh.",
    "hdhhhsssssssss",
    "hdhhssssssssSs",
    ".hhhssssssssSs",
    ".hhSssssssssS.",
    "..h.SSsssSSS..",
  ],
  // Extra hair spikes used when the hair "bounces" up while running.
  hairUp: [
    ".h...h...h..",
    "hh..hh..hh..",
  ],
  // Hair streaks blown back by the mountain wind (2 frames).
  hairWind0: [
    "hhh...",
    ".hhhh.",
    "hhh...",
    "..hh..",
  ],
  hairWind1: [
    "hh....",
    "hhhhh.",
    ".hhh..",
    "hh....",
  ],
  // A bone tied into the hair.
  bone: [
    "bb...bb",
    ".bbbbbB",
    "bB...BB",
  ],
  // Fur tunic with a strap over one shoulder.
  torso: [
    "...sss....",
    ".sssssstt.",
    "ssSssstff.",
    "sssssftfff",
    "sssfftfgff",
    "sfftffffFf",
    "fftfgffffF",
    "ftffffgfFF",
    "ffgfffffFF",
    "fFffFfffFf",
    "F.FF.FF.FF",
  ],
  // The arm behind the body (2 swing positions).
  armBack0: [
    "ss.",
    "sS.",
    "SS.",
    "SS.",
    "SS.",
  ],
  armBack1: [
    "..ss",
    ".sS.",
    "sS..",
    "S...",
  ],
  // Arm + club resting forward (normal running pose).
  clubCarry: [
    "......Lccc..",
    ".....Lccccc.",
    ".....cccccCC",
    ".....ccCcccC",
    "......cccCC.",
    "......wCCC..",
    ".....ww.....",
    ".....w......",
    "....ww......",
    "....w.......",
    "s..ww.......",
    "ss.w........",
    "sSww........",
    "ssss........",
    "ssss........",
    ".ss.........",
  ],
  // Attack frame 1: club wound up behind the head.
  clubWind: [
    ".Lccc.............",
    "Lccccc............",
    "cccCccc...........",
    "ccccccC...........",
    "cCcccCC...........",
    ".cCCCww...........",
    "......ww..........",
    ".......ww.........",
    "........ww........",
    ".........ww.......",
    "..........ww......",
    "...........ww.....",
    "............ww....",
    ".............ww...",
    "..............ww..",
    "...............ss.",
    "..............ssss",
    "..............ssss",
    "...............ss.",
  ],
  // Attack frame 2: club straight overhead.
  clubOver: [
    ".Lccc...",
    "Lccccc..",
    "cccccCc.",
    "ccCccccC",
    "cccccCCC",
    ".cCCCC..",
    "..ww....",
    "..ww....",
    "..ww....",
    "..ww....",
    "..ww....",
    "..ww....",
    ".ssss...",
    ".ssss...",
    "..ss....",
    "..sS....",
    "..sS....",
  ],
  // Attack frame 3: SMASH! Club swung forward.
  clubSmash: [
    "...............Lccc...",
    "..............Lcccccc.",
    "ss............cccccCcc",
    "sssswwwwwwwwwwcccCcccC",
    "sssswwwwwwwwwwccccccCC",
    "ss............cCcccCC.",
    "...............cCCCC..",
  ],
  // Club dragged behind while sliding.
  clubDrag: [
    "..Lccc.......",
    ".Lcccccc.....",
    "cccCcccwwwwww",
    "cCcccCCwwwwww",
    ".cCCCCC......",
  ],
  // Both arms flung up in surprise (hurt).
  armsUp: [
    "s............s",
    "ss..........ss",
    ".ss........ss.",
    "..s........s..",
  ],
  // A raised fist for the victory pose.
  fistUp: [
    "ss",
    "ss",
    ".s",
    ".S",
    ".S",
  ],
  // LEGS (16x8). 's' = near leg, 'S' = far leg (shadowed).
  legsStand: [
    "....SSS.sss.....",
    "....SSS.sss.....",
    "....SSS..sss....",
    "....SSS..sss....",
    "....SS...ss.....",
    "....SS...ss.....",
    "....SS...ss.....",
    "....SSSS.ssss...",
  ],
  legsRun0: [
    ".....SSSsss.....",
    "....SSS..sss....",
    "....SSS...sss...",
    "...SSS.....sss..",
    ".SSS.......ss...",
    "SSS.........ss..",
    "............ss..",
    "............ssss",
  ],
  legsRun1: [
    ".....SSSsss.....",
    ".....SSSsss.....",
    "....SSS..sss....",
    ".SSSSSS..sss....",
    ".........ss.....",
    ".........ss.....",
    ".........ss.....",
    ".........ssss...",
  ],
  legsRun2: [
    ".....SSSsss.....",
    "......SSsssSS...",
    ".......sssSSS...",
    ".......sss.SS...",
    ".......ss.SS....",
    ".......ss.SSS...",
    ".......ss.......",
    ".......ssss.....",
  ],
  legsRun3: [
    ".....sssSSS.....",
    "....sss..SSS....",
    "....sss...SSS...",
    "...sss.....SSS..",
    ".sss.......SS...",
    "sss.........SS..",
    "............SS..",
    "............SSSS",
  ],
  legsRun4: [
    ".....sssSSS.....",
    ".....sssSSS.....",
    "....sss..SSS....",
    ".ssssss..SSS....",
    ".........SS.....",
    ".........SS.....",
    ".........SS.....",
    ".........SSSS...",
  ],
  legsRun5: [
    ".....sssSSS.....",
    "......sssSSss...",
    ".......SSSsss...",
    ".......SSS.ss...",
    ".......SS.ss....",
    ".......SS.sss...",
    ".......SS.......",
    ".......SSSS.....",
  ],
  legsJump: [
    ".....SSSsss.....",
    ".....SSS.ssss...",
    "......SSS..ssss.",
    "......SSS..ss...",
    "....SSS....ss...",
    "...SSS....sss...",
    "................",
    "................",
  ],
  legsFall: [
    ".....SSSsss.....",
    ".....SSS.sss....",
    "....SSS..sss....",
    "....SSS...sss...",
    "....SS....ss....",
    "....SS.....ss...",
    "...SS......sss..",
    "...SSS..........",
  ],
  legsWide: [
    ".....SSSsss.....",
    "....SSS..sss....",
    "....SSS...sss...",
    "...SSS.....sss..",
    "...SS......ss...",
    "...SS......ss...",
    "..SS.......ss...",
    "..SSSS.....ssss.",
  ],
  // Legs stretched forward along the ground (slide).
  legsSlide: [
    "sssss.........ss",
    "ssssssssssss..ss",
    ".SSSSSSSSSSSssss",
    "..SSSSSSSSSSSss.",
  ],
};

// Faces are drawn ON TOP of the head every frame (no outline).
// They sit over the skin area, so '.' simply leaves the skin showing.
const HERO_FACES = {
  normal: [".ek.ek.", ".ek.ek.", ".......", "...kk.."],
  blink:  [".......", ".kk.kk.", ".......", "...kk.."],
  hurt:   [".ee.ee.", ".ek.ek.", "...kk..", "...mm.."],
  happy:  [".kk.kk.", "k..k..k", "..kmmk.", "...kk.."],
  grit:   ["kek.ek.", ".ek.ek.", "..kekk.", "......."],
};

/* HERO POSES: which parts go where.
   Each entry: [partName, x, y]. Coordinates are inside a 44x40 box
   (before outlines). Feet touch the bottom (y = 39).
   'face' marks where the face is drawn (relative to the frame).
   'bob' moves everything except the legs up/down (running bounce). */
const HERO_POSES = (() => {
  const base = (legs, bob, extra = {}) => {
    const b = bob || 0;
    const parts = [];
    if (extra.behind) parts.push(...extra.behind.map(p => [p[0], p[1], p[2] + b]));
    parts.push([extra.armBack || 'armBack0', 12, 23 + b]);
    parts.push([legs, 10, 32]);
    parts.push(['torso', 13, 21 + b]);
    if (extra.mid) parts.push(...extra.mid.map(p => [p[0], p[1], p[2] + b]));
    parts.push(['head', 11, 9 + b]);
    if (extra.hairUp) parts.push(['hairUp', 12, 7 + b]);
    parts.push(['bone', 8, 8 + b]);
    if (extra.front !== null) parts.push(...(extra.front || [['clubCarry', 20, 13]]).map(p => [p[0], p[1], p[2] + b]));
    return { parts, face: [18, 16 + b], head: [11, 9 + b] };
  };
  const bobs = [1, 0, -1, 1, 0, -1];
  const poses = {
    idle: base('legsStand', 0),
    jump: base('legsJump', -1, { armBack: 'armBack1' }),
    fall: base('legsFall', 0, { hairUp: true }),
    atk0: base('legsStand', 0, { behind: [['clubWind', 6, 2]], front: null }),
    atk1: base('legsStand', 0, { front: [['clubOver', 19, 2]] }),
    atk2: base('legsWide', 1, { front: [['clubSmash', 21, 20]] }),
    hurt: base('legsFall', 0, { mid: [['armsUp', 10, 13]], front: null }),
    victory: base('legsWide', 0, { front: [['clubOver', 19, 2]], mid: [['fistUp', 10, 15]] }),
    // Slide: head low, legs forward, club dragging behind.
    slide: {
      parts: [['clubDrag', 0, 33], ['torso', 9, 27], ['legsSlide', 18, 36], ['head', 15, 26], ['bone', 12, 25]],
      face: [22, 33], head: [15, 26],
    },
  };
  for (let i = 0; i < 6; i++) {
    poses['run' + i] = base('legsRun' + i, bobs[i], { hairUp: bobs[i] === 1, armBack: i < 3 ? 'armBack0' : 'armBack1' });
  }
  return poses;
})();

// ---------------------------------------------------------------------
// ENEMIES (drawn facing right; mirrored copies are made automatically)
// ---------------------------------------------------------------------
const RAPTOR_BODY = [
  "...............ggg....",
  "..............gggekg..",
  "..............ggggggg.",
  "..............gggggggg",
  "..............ggkwkwkw",
  "gg...........gggrrrrr.",
  ".ggg.......gggggyy....",
  "..gggggggggGgGgyycc...",
  "....ggGggGggggyy......",
  "......gggggggyyy......",
];
const TRIKE_BODY = [
  "........................ff..........",
  ".......................fFFf.........",
  "......................fFffFf...h....",
  ".........bbbbbbbb....fFfffFf..hh....",
  "......bbbbbbbbbbbbb..fffFfff.hh.....",
  "....bbbbBbbbbbBbbbbbbfFffFffhhh.....",
  "...bbbBbbbbbBbbbbbbbbbfFFfbbbbb..hh.",
  "..bbbbbbbbbbbbbbbbbbbbbfFfbbekbbhh..",
  ".bbBbbbbbBbbbbbbBbbbbbbbffbbkkbbbbhh",
  "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.",
  "bb.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb..",
  "b...bblllllllllllllllbbbbbbbbbbbbb..",
  ".....bllllllllllllllllbbbbllbbbb....",
];
const TREX_HEAD_CLOSED = [
  "..............................TTTTTTTTT.........",
  ".............................TttttttttttTT......",
  "............................Tttttttttttttttt....",
  "...........................Tttttttekttttttttt...",
  "...........................tttttttkkttttttttttt.",
  "...........................tttttttttttttttttttt",
  "...........................ttttttttttttttttttt..",
  "..........................tttttttwkwkwkwkwkwkw..",
  "..........................tttttttttttttttttt....",
  "..........................TtttttttttttttttT.....",
  "........................TTtttttuuuuuuuuuT.......",
];
const TREX_HEAD_OPEN = [
  "..............................TTTTTTTTT.........",
  ".............................TttttttttttTT......",
  "............................Tttttttttttttttt....",
  "...........................Tttttttekttttttttt...",
  "...........................tttttttkkttttttttttt.",
  "...........................tttttttttttttttttttt",
  "...........................tttttttwkwkwkwkwkwk..",
  "..........................ttttttmmmmmmmmmmmmm...",
  "..........................tttttmmmmmmmmmmm......",
  "..........................TtttmmmmmmmmmmT.......",
  "........................TTttttwkwkwkwkwuT.......",
];
const TREX_BODY = [
  ".......................Ttttttttuuuuuu...........",
  "......................Tttttttttuuuuu............",
  "..................TTTttttttttttuuuuu..cc........",
  "..............TTTtttttttTtttttuuuuuttttc........",
  "..........TTTtttttTtttttttttttuuuuuu............",
  "......TTTtttttTtttttttTtttttttuuuuuu............",
  "...TTttttttTtttttttTtttttttttuuuuuu.............",
  "TTttttttttttttttttttttttttttuuuuuu..............",
  ".TTTtttttttttttttttttttttttuuuuu................",
  "....TTTTttttttttttttttttttuuuu..................",
  "........TTTTTTtttttttttttuuu....................",
  "..............TTtttttttttTT.....................",
];
const TREX_LEGS = [
  [
    "..............TTtttttttTT.......",
    ".............TttT....TtttT......",
    "............TttT......TtttT.....",
    "...........TttT........TtttT....",
    "..........TttT..........TttT....",
    ".........TttT...........Tttt....",
    "........ccTT............TTttcc..",
  ],
  [
    "..............TTtttttttTT.......",
    "..............TttT..TtttT.......",
    "..............TttT..TtttT.......",
    "..............TttT...TttT.......",
    "..............TttT...TttT.......",
    ".............TtttT...TtttT......",
    "............cccTT....TTtccc.....",
  ],
];
const CAT_HEAD_BODY = [
  ".................oo.o.....",
  "................ooooooo...",
  "oo.............ooooekoo...",
  "..ooooooooooooooooooooonn.",
  "...oOdoOdoOdoooooooolloo..",
  "...ooooooooooooooooolw.w..",
  "....oooooooooolllll.w.w...",
];
const BABY_BODY = [
  "...............aaaa...",
  "..............aaaaeka.",
  "..............aaaaaaaa",
  "..............aaaarrr.",
  "aa..........aaaaauu...",
  ".aaa....aaaaaaaAuu....",
  "..aaaaaaaAaaAaauu.....",
  "...aaAaaAaaaaauuu.....",
  "....aaaaaaaauuu.......",
];
const PLANT_STEM = [
  "......gg......",
  ".....gG.......",
  ".....gg.......",
  "......gg......",
  "......gG......",
  ".ll...gg...ll.",
  "llll..gg..llll",
  ".llll.gG.llll.",
  "..lllggggllll.",
  "....GGGGGG....",
];

const SPRITE_DEFS = {
  raptor: { pal: 'raptor', outline: true, flip: true, frames: [
    RAPTOR_BODY.concat(["........GG..gg........", ".......GG....gg.......", "......GG......gg......", ".....GGc......ggc....."]),
    RAPTOR_BODY.concat(["........GG.gg.........", "........GG.gg.........", "........GG..gg........", ".......GGc..ggc......."]),
    RAPTOR_BODY.concat(["........gg..GG........", ".......gg....GG.......", "......gg......GG......", ".....ggc......GGc....."]),
    RAPTOR_BODY.concat(["........gg.GG.........", "........gg.GG.........", "........gg..GG........", ".......ggc..GGc......."]),
  ]},
  trike: { pal: 'trike', outline: true, flip: true, frames: [
    TRIKE_BODY.concat(["......BBBB..........BBBB....", ".....BBBB............BBBB...", "....BBBB..............BBBB..", "....hhh................hhh..."]),
    TRIKE_BODY.concat(["......BBBB..........BBBB....", "......BBBB..........BBBB....", "......BBBB..........BBBB....", "......hhhh..........hhhh...."]),
    TRIKE_BODY.concat([".......BBBB........BBBB.....", "........BBBB......BBBB......", ".........BBBB....BBBB.......", ".........hhh.....hhh........"]),
    TRIKE_BODY.concat(["......BBBB..........BBBB....", "......BBBB..........BBBB....", "......BBBB..........BBBB....", "......hhhh..........hhhh...."]),
  ]},
  ptero: { pal: 'ptero', outline: true, flip: true, frames: [
    [
      "......mM......................",
      ".......mMM....................",
      "........mmMM..................",
      ".........mmmMM................",
      "..........mmmmMM.....PP.......",
      "...........mmmmmM...PpppP.....",
      "............mmmmmMppppekppyyyy",
      "..PPpppppppppppppppppppyyyyyy.",
      "....PPPpppppppppppppP.........",
      "........ppp..pp...............",
      "..............................",
      "..............................",
      "..............................",
      "..............................",
    ],
    [
      "..............................",
      "..............................",
      "..............................",
      "..............................",
      ".....................PP.......",
      "....................PpppP.....",
      "...................ppppekppyyyy",
      "..PPpppppppppppppppppppyyyyyy.",
      "mmmmmmmmMMMpppppppppP.........",
      "..mmmmmmMMMpp..pp.............",
      "..............................",
      "..............................",
      "..............................",
      "..............................",
    ],
    [
      "..............................",
      "..............................",
      "..............................",
      "..............................",
      ".....................PP.......",
      "....................PpppP.....",
      "...................ppppekppyyyy",
      "..PPpppppppppppppppppppyyyyyy.",
      "....PPPpppppppMMMmpP..........",
      "........ppp.MMMmmmm...........",
      "...........MMmmmmm............",
      "..........MMmmmm..............",
      ".........Mmmm.................",
      "........Mm....................",
    ],
  ]},
  dragonfly: { pal: 'fly', outline: true, flip: true, frames: [
    [
      "....WW.WW.......",
      "...Wwww.wwW.....",
      "....WwwWwwW.....",
      ".........WW.....",
      "bBbBbBbBbBBBee..",
      ".........BBee...",
      "................",
      "................",
    ],
    [
      "................",
      "................",
      "................",
      ".........ww.....",
      "bBbBbBbBbBBBee..",
      "....WwwWwwW.ee..",
      "...Wwww.wwW.....",
      "....WW.WW.......",
    ],
  ]},
  boulder: { pal: 'boulder', outline: true, frames: [[
    ".....rrrrrr.....",
    "...rrllllrrrr...",
    "..rlllllrrrrrr..",
    ".rllllrrrrrRrrr.",
    ".rlllrrrrrrRrrr.",
    "rllrrrRrrrrRRrrr",
    "rlrrrrRRrrrrrrRr",
    "rrrrrrrRrrrrrrRr",
    "rrrRrrrrrrrrrRRr",
    "rrrRRrrrrrRrRRRr",
    "rrrrRRrrrrRRRRRr",
    ".rrrrrrrrRRRRRR.",
    ".rrrrrrrRRRRRRR.",
    "..rrRRRRRRRRRR..",
    "...RRRRRRRRRR...",
    ".....RRRRRR.....",
  ]]},
  bat: { pal: 'bat', outline: true, flip: true, frames: [
    ["v........v", "vv......vv", "vvv.vv.vvv", ".vvveevvv.", "..vvvvvv..", "....vv...."],
    ["..........", "....vv....", "..vveevv..", ".vvvvvvvv.", "vvv.vv.vvv", "vv......vv"],
  ]},
  plant: { pal: 'plant', outline: true, flip: true, frames: [
    [
      "....RRRR......",
      "..RrrryrrR....",
      ".RrryrrrrrR...",
      ".rrrrrrryrrR..",
      ".rrywwwwwwwww.",
      ".RrrrrrrrrrR..",
      "..RRrrryrRR...",
      "....RRRRR.....",
    ].concat(PLANT_STEM),
    [
      ".....RRRR.....",
      "...RrrryrrR...",
      "..RrryrrrrrR..",
      "..rrrrrrryrrR.",
      "..rrywwwwwwwww",
      "..RrrrrrrrrrR.",
      "...RRrrryrRR..",
      ".....RRRRR....",
    ].concat(PLANT_STEM),
    [ // SNAP! mouth wide open
      "..RRRRRR..........",
      ".RrrryrrR.........",
      "RrrrrrrrrrR.......",
      "rrywwwwwwwwww.....",
      "rrmwmwmwmwm.......",
      "rrmmmmmmmmm.......",
      "rrmwmwmwmwm.......",
      "rrywwwwwwwwww.....",
      "RrrrrrrrrrR.......",
      ".RRrrrrRR.........",
    ].concat(PLANT_STEM.slice(2).map(r => r + "....")),
  ]},
  cat: { pal: 'cat', outline: true, flip: true, frames: [
    // 0: crouched, ready to pounce
    [
      "..........................",
      "..........................",
      "...................oo.o...",
      "..................ooooooo.",
      "..o..............ooooekoo.",
      ".o.oooooooooooooooooooonn.",
      "o..oOdoOdoOdoooooooolloo..",
      "...ooooooooooooooooolw.w..",
      "....oooooooooolllll.w.w...",
      "...OOo.oo..OOo.oo.........",
    ],
    // 1: leaping, legs stretched
    CAT_HEAD_BODY.concat([".OO..........ll.oo...oo...", "OO..............oo....oo..", "..........................", ".........................."]),
    // 2/3: running
    CAT_HEAD_BODY.concat(["...OO...oo.....OO..oo.....", "..OO.....oo...OO....oo....", "..O.......o...O......o....", ".........................."]),
    CAT_HEAD_BODY.concat(["....OO.oo.......OOoo......", "....OOoo........OOo.......", "....O.o.........O.o.......", ".........................."]),
  ]},
  trex: { pal: 'trex', outline: true, frames: [
    TREX_HEAD_CLOSED.concat(TREX_BODY, TREX_LEGS[0].map(r => r.padEnd(48, '.'))),
    TREX_HEAD_CLOSED.concat(TREX_BODY, TREX_LEGS[1].map(r => r.padEnd(48, '.'))),
    TREX_HEAD_OPEN.concat(TREX_BODY, TREX_LEGS[0].map(r => r.padEnd(48, '.'))),
    TREX_HEAD_OPEN.concat(TREX_BODY, TREX_LEGS[1].map(r => r.padEnd(48, '.'))),
  ]},
  baby: { pal: 'baby', outline: true, frames: [
    BABY_BODY.concat([".....AA....aa.........", ".....AA.....aa........", "....AA.......aa......."]),
    BABY_BODY.concat([".......AAaa...........", ".......AAaa...........", "......AA..aa.........."]),
  ]},

  // -------- Collectibles & items --------
  coin: { pal: 'coin', outline: '#6a4208', frames: [
    ["..yyyy..", ".ylyyyY.", "ylyYYyYY", "ylyYyyYY", "yyyYyyYY", "yyyYYyYY", ".yyyyYY.", "..YYYY.."],
    ["..yyy...", ".ylyyY..", ".lyYyY..", ".yyYyY..", ".yyYyY..", ".yyYYY..", ".yyyYY..", "..YYY..."],
    ["...yY...", "...lY...", "...yY...", "...yY...", "...yY...", "...yY...", "...yY...", "...yY..."],
    ["...yyy..", "..Yyyly.", "..YyYyl.", "..YyYyy.", "..YyYyy.", "..YYYyy.", "..YYyyy.", "...YYY.."],
  ]},
  gem: { pal: 'gem', outline: '#4a2008', frames: [[
    "....aaa....",
    "...alaaa...",
    "..allaaaA..",
    ".alaaaaaaA.",
    ".alamaamaA.",
    "aalaammaaAA",
    "aaaaammmaAA",
    "aaaamamamAA",
    ".aaaaaaaaA.",
    ".aaaaaaaAA.",
    "..aaaaaAA..",
    "...aaaAA...",
    "....AAA....",
  ]]},
  egg: { pal: 'item', outline: true, frames: [[
    "...wwww...",
    "..wwwwww..",
    ".wwgwwwww.",
    ".wggwwwwS.",
    "wwwwwwgwwS",
    "wwwwwggwwS",
    "wwgwwwwwwS",
    "wggwwwwwSS",
    "wwwwwwgwSS",
    ".wwwwwwSS.",
    "..wwSSSS..",
    "...SSSS...",
  ]]},
  torch: { pal: 'item', outline: true, frames: [
    ["...y....", "..yoy...", ".yoroy..", ".yorry..", ".yorry.y", "..yrry..", "..nNNn..", "...nn...", "...nn...", "...nN...", "...nn...", "...nN...", "...nn...", "...NN..."],
    ["....y...", "...yoy..", "..yoroy.", "y.yrroy.", ".yorroy.", "..yrry..", "..nNNn..", "...nn...", "...nn...", "...nN...", "...nn...", "...nN...", "...nn...", "...NN..."],
  ]},
  feather: { pal: 'item', outline: true, frames: [[
    "......ll.",
    ".....lll.",
    "....lllb.",
    "...lllbb.",
    "...llbb..",
    "..lllb...",
    "..llbb...",
    ".lllb....",
    ".llb.....",
    ".lb......",
    ".q.......",
    "q........",
  ]]},
  meat: { pal: 'item', outline: true, frames: [[
    "..........BB.",
    "...mmmmm.BBBB",
    "..mmMMmmmBBB.",
    ".mmMmmmmmB...",
    "mmmmmmmmmm...",
    "mmmmmmmMmm...",
    ".BMmmmmMm....",
    "BBBmmmmm.....",
    ".BB..........",
  ]]},
  heart: { pal: 'item', outline: '#2a0a10', frames: [
    [".hh.hh.", "hHhhhhh", "hHhhhhR", ".hhhhR.", "..hRR..", "...R..."],
    [".xx.xx.", "xXxxxxx", "xxxxxxX", ".xxxxX.", "..xXX..", "...X..."],
  ]},
  fireball: { pal: 'fx', outline: '#5a1a08', frames: [
    ["...oyy..", ".ooyyyy.", "roooyyyw", ".roooyy.", "...ro..."],
    ["..ooy...", "rooyyyy.", ".roooyyw", "rooooyy.", "..rro..."],
  ]},
  star: { pal: 'fx', outline: false, frames: [["..y..", ".yyy.", "yyyyy", ".yyy.", ".y.y."]] },

  // -------- Props & hazards --------
  log: { pal: 'prop', outline: true, frames: [[
    "..wwwwwwwwwwwwwwwwwr..",
    ".wwWwwwwwwwWwwwwwwrrr.",
    "wwwwwwWwwwwwwwwWwrrlrr",
    "wWwwwwwwwwwWwwwwwrlRlr",
    "wwwwwWwwwwwwwwWwwrrlrr",
    ".wwwwwwwwwwwwwwwwwrrr.",
    "..WWWWWWWWWWWWWWWWWr..",
  ]]},
  rock: { pal: 'prop', outline: true, frames: [[
    "....ggggg.....",
    "..ggqqqgggg...",
    ".gqqggggkggg..",
    ".gqggggkgggGg.",
    "gqgggggkgggGgg",
    "gggggkkggggGGg",
    "ggggkggggggGGg",
    "ggggkggggGGGGg",
    "gggGGgggGGGGGg",
    ".gggGGGGGGGGG.",
    "..GGGGGGGGGG..",
  ]]},
  stalactite: { pal: 'prop', outline: true, frames: [[
    "LLssssSS",
    ".LssssS.",
    ".LsssSS.",
    ".LsssS..",
    "..LssS..",
    "..LsSS..",
    "..LsS...",
    "...sS...",
    "...sS...",
    "...s....",
  ]]},
  shard: { pal: 'prop', outline: true, frames: [[
    "...s....",
    "..LsS...",
    "..LsS..s",
    ".LssSSLS",
    ".LsssSSS",
    "LssssSSS",
  ]]},
  crystal: { pal: 'prop', outline: '#0a2a3a', frames: [[
    "...i....",
    "..icC...",
    "..icC.i.",
    ".iccCic.",
    ".iccCcC.",
    ".icCCcC.",
    "iccCCcC.",
    "iccCCCC.",
  ]]},
  mushroom: { pal: 'prop', outline: '#2a0a2a', frames: [[
    ".mmmmm..",
    "mmpmmmm.",
    "mpmmmMMm",
    "mmmmMMMm",
    "..ttt...",
    "..tTt...",
    ".ttttt..",
  ]]},
  plank: { pal: 'prop', outline: true, frames: [["rrrrrrr", "rlrrrRr", "RRRRRRR"]] },
};

// =====================================================================
//  BEHIND-THE-HERO VIEW (the running game)
//  The camera flies behind the hero, so he is drawn from the BACK and
//  the enemies that run at him are drawn from the FRONT.
//  sym() mirrors a left half into a full, symmetric sprite.
// =====================================================================
const sym = (rows) => rows.map(r => r + [...r].reverse().join(''));

// Hero seen from behind (smaller than the side view: about 12x20 px)
const HERO_BACK_PARTS = {
  headB: sym([".h..h", "hh.hh", "hhhHh", "hHhhh", "hhhhd", "shhhh", ".hhdh", "..hhh"]),
  // Hurt: he turns his head and looks back over his shoulder in surprise
  headHurtB: [
    ".h..hh..h.",
    "hh.hhhh.hh",
    "hhhHhhHhhh",
    "hHhhhhhsss",
    "hhhhhhseks",
    "shhhhhsekS",
    ".hhdhhssmS",
    "..hhhhhss.",
  ],
  boneB: ["b...b", "bbbbB", "b...B"],
  hairUpB: ["..h....h.."],
  hairWindB0: ["h........h", ".h......h."],
  hairWindB1: [".h......h.", "h........h"],
  torsoB: [
    "..ssssss..",
    "sssssssfts",
    "sSssfftffs",
    ".sfftfgfF.",
    ".ftffffFF.",
    ".fgfffffF.",
    ".FfFFfFfF.",
  ],
  torsoCrouchB: ["sssssssfts", "sSsfftfffs", ".fftfgfFF.", ".FfFFfFfF."],
  armLB0: ["ss", "sS", "sS", ".S"],
  armLB1: ["ss", "sS"],
  // Club resting on the right shoulder
  clubB: [".Lcc..", "Lcccc.", "ccCcC.", ".cCC..", "..w...", "..w...", ".w....", "ss....", "ss...."],
  // Attack 1: club raised high over the head
  clubUpB: [".Lcc..", "Lcccc.", "ccCcCc", "cCcccC", ".cCCC.", "..ww..", "..ww..", "..ww..", ".ssss.", "ss..ss", "s....s"],
  // Attack 2: club swinging forward (seen end-on, so it looks shorter)
  clubFwdB: [".cccc.", "cCccCc", ".cCCc.", "..ww..", ".ssss.", "ss..ss", "s....s"],
  // Attack 3: arms thrust forward after the smash
  armsFwdB: ["ss........ss", ".s........s."],
  armsUpB: ["s............s", "ss..........ss", ".ss........ss.", "..s........s.."],
  // Legs from behind: a lifted foot shows its sole ('S')
  legsStandB: [".ss....ss.", ".ss....ss.", ".ss....ss.", ".ss....ss.", ".SS....SS."],
  legsRunB0:  [".ss....ss.", ".ss....ss.", ".SS....ss.", "SSS....ss.", ".......SS."],
  legsRunB1:  [".ss....ss.", ".ss....ss.", ".ss....ss.", ".SS....SS.", ".........."],
  legsRunB2:  [".ss....ss.", ".ss....ss.", ".ss....SS.", ".ss....SSS", ".SS......."],
  legsJumpB:  [".ss....ss.", "SSS....SSS"],
  legsFallB:  ["ss......ss", "ss......ss", "SS......SS"],
  legsCrouchB: ["SSS....SSS"],
};

// Poses: [part, x, y] inside a 24x32 box; feet touch y = 30.
const HERO_BACK_POSES = (() => {
  const pose = (legs, bob, o = {}) => {
    const p = [];
    if (o.arm !== null) p.push([o.arm || 'armLB0', 5, 20 + bob]);
    if (legs) p.push([legs, 7, 26]);
    p.push(['torsoB', 7, 19 + bob]);
    if (o.mid) p.push(...o.mid.map(m => [m[0], m[1], m[2] + bob]));
    p.push([o.head || 'headB', 7, 12 + bob]);
    if (o.hairUp) p.push(['hairUpB', 7, 11 + bob]);
    p.push(['boneB', 5, 11 + bob]);
    if (o.club !== null) p.push(...(o.club || [['clubB', 15, 12]]).map(m => [m[0], m[1], m[2] + bob]));
    return { parts: p, head: [7, 12 + bob] };
  };
  return {
    runB0: pose('legsRunB0', 1, { arm: 'armLB0' }),
    runB1: pose('legsRunB1', 0, { arm: 'armLB1' }),
    runB2: pose('legsRunB2', 1, { arm: 'armLB0' }),
    runB3: pose('legsRunB1', 0, { arm: 'armLB1', hairUp: true }),
    jumpB: pose('legsJumpB', -1, { arm: 'armLB1' }),
    fallB: pose('legsFallB', 0, { hairUp: true }),
    standB: pose('legsStandB', 0),
    atkB0: pose('legsStandB', 0, { arm: null, club: [['clubUpB', 9, 2]] }),
    atkB1: pose('legsStandB', 0, { arm: null, club: [['clubFwdB', 9, 6]] }),
    atkB2: pose('legsStandB', 1, { arm: null, club: null, mid: [['armsFwdB', 6, 19]] }),
    hurtB: pose('legsFallB', 0, { arm: null, club: null, head: 'headHurtB', mid: [['armsUpB', 5, 14]] }),
    rideB: pose(null, 0),
    slideB: { parts: [['legsCrouchB', 7, 30], ['torsoCrouchB', 7, 26], ['headB', 7, 19], ['boneB', 5, 18], ['clubB', 15, 19]], head: [7, 19] },
  };
})();

// Front views of the enemies that run straight at you
const FRONT_DEFS = {
  raptorF: { pal: 'raptor', outline: true, frames: (() => {
    const body = sym(["....ggg", "..ggggg", ".ggekgg", ".gggggg", ".gwkwkw", "..grrrr", "...gyyy", ".cgyyyy", "..gyyyy", "..ggyyy"]);
    const A = ["...GG....gg...", "...GG....gg...", "...GG...cgc...", "..cGc........."];
    const B = ["...GG....gg...", "...GG....gg...", "...GG....gg...", "..cGc...cgc..."];
    const C = ["...GG....gg...", "...GG....gg...", "..cGc....gg...", ".........cgc.."];
    return [body.concat(A), body.concat(B), body.concat(C), body.concat(B)];
  })() },
  trikeF: { pal: 'trike', outline: true, frames: (() => {
    const body = sym([
      ".......ffffff", ".....ffFfffFF", "...ffFfffffff", "..fFffhhfffff", ".ffffffhhbbbb", ".fFfffbbhhbbb",
      "fffffbbbbbbbb", "fFffbbbekbbbb", ".fffbbbbbbbbh", "...fbbbbbbbhh", ".....bbbbbbbh", "......bbbbbll",
      ".....Bbbbbbbk", "....BBBbbbbbb",
    ]);
    const A = ["....BBBB..........BBBB....", "....BBBB..........BBBB....", "...hhhh...........BBBB....", "..................hhhh...."];
    const B = ["....BBBB..........BBBB....", "....BBBB..........BBBB....", "....BBBB..........BBBB....", "...hhhhh.........hhhhh...."];
    const C = ["....BBBB..........BBBB....", "....BBBB..........BBBB....", "....BBBB...........hhhh...", "....hhhh.................."];
    return [body.concat(A), body.concat(B), body.concat(C), body.concat(B)];
  })() },
  pteroF: { pal: 'ptero', outline: true, frames: [
    sym(["m.............", "mM..........PP", ".mM........Ppp", ".mmMM.....ppek", "..mmmMM..ppppp", "...mmmmMpppppy", "....mmmmMppppy", "......mmMpppp.", "..........pp..", ".............."]),
    sym(["..............", "............PP", "...........Ppp", "..........ppek", "mmmmmmmmMppppp", ".MmmmmmmMMpppy", "...MMmmmmMpppy", ".......MMMpppp", "..........pp..", ".............."]),
    sym(["..............", "............PP", "...........Ppp", "..........ppek", "........MMpppp", "......MMmmpppy", "....MMmmmmpppy", "..MMmmmmm.pppp", "MMmmmm....pp..", "Mmm..........."]),
  ]},
  plantF: { pal: 'plant', outline: true, frames: [
    sym(["...RRRR", ".RRrrrr", "Rrryrrr", "rrrrrry", "rwwwwww", "Rrrrrrr", ".RRrryr", "...RRRR", "......g", "......G", ".ll...g", "llll..G", ".llllgg", "...GGGG"]),
    sym([".......", "...RRRR", ".RRrrrr", "Rrryrrr", "rrrrrry", "rwwwwww", "Rrrrrrr", ".RRrryr", "...RRRR", "......G", ".ll...g", "llll..G", ".llllgg", "...GGGG"]),
    sym(["..RRRRR", ".Rrrryr", "Rrwwwww", "rrmwmwm", "rmmmmmm", "rmmmmmm", "rrmwmwm", "Rrwwwww", ".RRrrrr", "...RRRR", "......g", ".ll...G", "llllggg", "...GGGG"]),
  ]},
  // T-Rex seen from behind and above, chasing you
  rexB: { pal: 'trex', outline: true, frames: (() => {
    // Neck, shoulders with tiny arms, thick thighs, then a long tail toward you
    const body = [
      "...........ttttt", "............tttT", "..........tttttt", "........ttttttTt", "......cttttttttT", "......c.tttttttt",
      ".......ttttttttT", "......TTtttttttt", ".....TTTtttttttT", ".....TTTTttttttt", ".....TTTT.tttttT", "....ccTT...ttttt",
      "...........ttttT", "............tttt", ".............ttT", "..............tt", "..............tT", "...............t",
    ];
    const closed = ["..............tt", ".............ttt", "............tttt", "...........ttttt", "..........ekttTt", "..........tttttt"];
    const open = ["..........wt....", "..........tt....", "..........ttmmmm", "..........ttmmmm", "..........ekmmmm", "..........tttwww"];
    return [sym(closed.concat(body)), sym(open.concat(body))];
  })() },
  // Baby dino seen from behind (you sit on its back)
  babyB: { pal: 'baby', outline: true, frames: (() => {
    const top = ["......aaaaaa......", "....aaaAaaAaaa....", "...aaaaaaaaaaaa...", "..aaaAaaaaaaAaaa..", "..aaaaaaaaaaaaaa..", "...aaaaAAaaaaaa...", "....aaaaaaaaaa...."];
    return [
      top.concat(["...AA..aaaa..AA...", "...AA...aa...AA...", "..AAA...aa........", "........a........."]),
      top.concat(["...AA..aaaa..AA...", "...AA...aa...AA...", "........aa...AAA..", "........a........."]),
    ];
  })() },
};
Object.assign(SPRITE_DEFS, FRONT_DEFS);

// Roadside scenery (drawn bigger or smaller depending on distance)
PAL.flora = {
  g: '#3e8a3a', G: '#2a6a2e', l: '#64b84a', n: '#7a5430', N: '#4e3418',
  w: '#eef4fa', W: '#b8c8dc', p: '#2e5a4a', P: '#1e4038', r: '#8a8a98', R: '#5c5c6a',
  s: '#6a6a88', S: '#40405a', L: '#9a9ab8', y: '#c8a060',
};
const PALM = (() => {
  const crown = [
    "........gggg.gggg.......",
    ".....gggGGgggGGggggg....",
    "...gglGG..ggGGgg..GGggg.",
    ".gglG....gGGnnGGg....GGg",
    "gG.....gG..nn..Gg.....Gg",
    "g.....gG...nN...Gg.....g",
    ".....g....nnN....g......",
  ];
  const trunk = [];
  for (let i = 0; i < 30; i++) {
    const off = 11 + Math.round(Math.sin(i / 30 * 2.2) * 2);
    trunk.push('.'.repeat(off) + (i % 4 === 0 ? 'NN' : 'nN') + '.'.repeat(24 - off - 2));
  }
  return crown.concat(trunk);
})();
Object.assign(SPRITE_DEFS, {
  palm: { pal: 'flora', outline: '#10200c', frames: [PALM] },
  fern: { pal: 'flora', outline: '#10200c', frames: [sym(["...g....", ".g.gg..g", "gg.gGg.l", ".gglGggg", "..gGGgGg", "...gGGGG"])] },
  pine: { pal: 'flora', outline: '#0c1a18', frames: [sym([
    "......w", ".....ww", "....pwP", "...pppP", ".....pP", "....wpP", "...pppP", "..ppppP", "....ppP", "...wppP",
    "..ppppP", ".pppppP", "...pppP", "..wpppP", ".pppppP", "ppppppP", "......n", "......n"])] },
  snowRock: { pal: 'flora', outline: '#1a1a24', frames: [sym(["....wwww", "..wwwwww", ".rwwwWrr", "rrrrrrRr", "rrRrrrrR", ".rrrrRRR"])] },
  seaRock: { pal: 'flora', outline: '#0a1a1e', frames: [sym(["..llll", ".lgggg", "rrrrrr", "rRrrrr", "rrrRrr", "rrrrrR", "rRrrrr", "rrrrRR", "rrRrrR", "rrrrRR", "WWWWWW"])] },
  stalagmite: { pal: 'flora', outline: '#0a0814', frames: [sym(["...L", "...L", "..Ls", "..Ls", ".Lss", ".Lss", "Lsss", "LssS"])] },
  post: { pal: 'flora', outline: '#1a0e0a', frames: [["yy", "nN", "nN", "nN", "nN", "nN", "nN", "nN", "nN", "nN", "NN"]] },
  ledge: { pal: 'flora', outline: '#1a1418', frames: [[
    "..rrrrrrrrrrrrrrrrrrrr..", ".rrRrrrrrRrrrrrrRrrrrrr.", "rrrrrrRrrrrrrrrrrrrRrrrr", ".RRrrrrrrrrRRrrrrrrrrRR.",
    "...RRRrrRRRR..RRRrrRR...", ".....RRRR.......RRR.....", "......RR.........R......"]] },
});

// =====================================================================
//  FLYING VIEW: the hero's mount, sky enemies and the animals below
// =====================================================================
PAL.mount = { b: '#4a9ab0', B: '#2e6a80', w: '#86d0de', W: '#3a7a90', c: '#e8dcb8', t: '#2e6a80' };
PAL.red   = { r: '#e0402c', R: '#962018', y: '#f4c450', e: '#ffe84a', h: '#f07c58', H: '#7a1810', k: '#f6eed2' };
PAL.bronto = { g: '#8e9e6c', G: '#5e6e48', l: '#cccca4', e: '#ffffff', k: '#140c10' };
PAL.mammoth = { f: '#7c4c2c', F: '#4e2e18', w: '#f4ecd6', e: '#ffffff', k: '#140c10' };
PAL.stego = { g: '#6a9a8a', G: '#3e6a5e', p: '#e8803a', P: '#a8501e', l: '#c4dcc0', e: '#ffffff', k: '#140c10' };
PAL.bird = { b: '#3a8ad8', B: '#1e5a9a', y: '#f4d040', r: '#e04a3a' };

Object.assign(SPRITE_DEFS, {
  // The big pterosaur the hero rides, seen from behind (wings up / level / down)
  mount: { pal: 'mount', outline: '#0e2630', frames: [
    sym(["WW....................", ".WWw..................", "..WWww................", "...WWwww..........bbbb", "....WWwwwww......bbbbb", ".....WWwwwwwwwwwBbbbbb",
         ".......WWWwwwwwBBbbbbb", "...........WWWBBbbbbbb", "...............ccBbbbb", "..................Bbbt", "...................btt", "....................tt"]),
    sym(["......................", "......................", "WWwwwwwwwwwwwwwwwwbbbb", ".WWWwwwwwwwwwwwwwbbbbb", "...WWWWwwwwwwwwwBbbbbb", "......WWWWWwwwwBBbbbbb",
         "..........WWWWBBbbbbbb", "...............Bbbbbbb", "...............ccBbbbb", "..................Bbbt", "...................btt", "....................tt"]),
    sym(["......................", "......................", "......................", "..................bbbb", ".................bbbbb", "..........wwwwwwBbbbbb",
         "......wwwwwwwwwBBbbbbb", "...WWwwwwwwwwWWBbbbbbb", ".WWWwwwwwWWW...ccBbbbb", "WW....WWW.........Bbbt", "...................btt", "....................tt"]),
  ]},
  // Red flying dinosaur with big grabbing hands (front view): hover / grab
  redClaw: { pal: 'red', outline: '#2a0606', frames: [
    sym(["r.............", "rr..........RR", ".rr........Rrr", "..rrr......rre", "...rrrr...rrrr", "....rrrrrRrrrr",
         "......rrRrrrry", ".......Rrrrrry", "..HHH...rrrrr.", ".HhhhH..rrrr..", ".HhHhH...rr...", ".k.k.k........"]),
    sym(["..............", "............RR", "...........Rrr", "...........rre", "..........rrrr", ".....rrrrrRrrr",
         "..rrrrrrRrrrry", "rrrrr..Rrrrrry", "r..HHHH.rrrrr.", "..HhhhhH.rrr..", "..HhhhhH..r...", "..kHkHkk......"]),
  ]},
  // Animals walking around on the land far below (side views)
  bronto: { pal: 'bronto', outline: true, flip: true, frames: (() => {
    const body = [
      "................................GGG.....", "...............................GgggG....", "..............................Ggggek....",
      ".............................Gggggg.....", "............................Gggg........", "...........................Gggg.........",
      "..........................Gggg..........", ".........................Gggg...........", "..............GGGGGGGGGGgggg............",
      "..........GGGGggggggggggggg.............", ".......GGGggggggggggggggggg.............", "....GGGgggggggggggggggggggg.............",
      "..GGggggggggggggggggggggggg.............", "GGgggggggggggggggggggggggG..............", "g..ggggggggggggggggggggGG...............",
      ".....ggggggllllllllggggg................",
    ];
    return [
      body.concat(["......ggg...ggg....ggg..ggg.............", "......ggg...ggg....ggg..ggg.............", "......GGG...GGG....GGG..GGG............."]),
      body.concat([".....ggg.....ggg..ggg....ggg............", ".....ggg.....ggg..ggg....ggg............", ".....GGG.....GGG..GGG....GGG............"]),
    ];
  })() },
  mammoth: { pal: 'mammoth', outline: true, flip: true, frames: (() => {
    const body = [
      "........FFFFFFFFF.........", "......FFffffffffffF.......", ".....FffffffffffffffF.....", "....FfffffffffffffffffF...",
      "...FfffffffffffffffffekF..", "..FffffffffffffffffffffF..", "..ffffffffffffffffffffffF.", ".Fffffffffffffffffffffffw.",
      ".FfffffffffffffffffffFffww", "..ffffffffffffffffffF.ff.w", "..FffffffffffffffffF..ff..", "...ffffFfffffffFfff...ff..",
    ];
    return [
      body.concat(["...fff.fff...fff.fff..F...", "...fff.fff...fff.fff......", "...FFF.FFF...FFF.FFF......"]),
      body.concat(["..fff...fff.fff...fff.F...", "..fff...fff.fff...fff.....", "..FFF...FFF.FFF...FFF....."]),
    ];
  })() },
  stego: { pal: 'stego', outline: true, flip: true, frames: (() => {
    const body = [
      "..........p...p...............", "........pPp.pPp..p............", "......pPpPPpPPp.pPp...........", ".....PpggggggggPpPp...........",
      "....ggggggggggggggg...........", "..ggggggggggggggggggg.........", ".gggggggggggggggggggggg..ggg..", "gggggggggggggggggggggggggggek.",
      "gp.ggglllllllllllggggggggggg..", ".....lllllllllllllgg..........",
    ];
    return [
      body.concat(["....ggg...ggg....ggg..ggg.....", "....GGG...GGG....GGG..GGG....."]),
      body.concat(["...ggg.....ggg..ggg....ggg....", "...GGG.....GGG..GGG....GGG...."]),
    ];
  })() },
  // Small prehistoric birds that fly in flocks
  bird: { pal: 'bird', outline: '#0a1a2a', flip: true, frames: [
    ["b.........", "bb....yy..", ".bbbbbbbyr", "..BBbbbb..", "....BB...."],
    [".........", "......yy..", "bbbbbbbbyr", ".BBBbbbb..", "BB..BB...."],
  ]},
});

// ---------------------------------------------------------------------
// GROUND TILES. Digits are looked up in each BIOME's tile colours,
// so one pattern gives every biome its own look.
//  1 top light, 2 top dark, 3 base, 4 dark specks, 5 highlight, 6 deep,
//  7 light specks in the soil
// ---------------------------------------------------------------------
const TILE_TOP = [
  "1111111111111111",
  "1511115111151115",
  "1211112111121112",
  "2222222222222222",
  "3232333232333233",
  "3333333333333333",
  "3343333334333433",
  "3333353333333333",
];
const TILE_FILL = [
  "3333333333333333",
  "3343333333334333",
  "3333337333333333",
  "3333344433333333",
  "3333333333333373",
  "3733333333333333",
  "3333333334443333",
  "3333333333333333",
  "6333333333333336",
  "3333433333333333",
  "3333333373333333",
  "3333333333343333",
  "3337333333333333",
  "3333333444333333",
  "3333333333333733",
  "6333333333333333",
];

// ---------------------------------------------------------------------
// PIXEL FONT (5x5). Each letter is 5 rows of 5 pixels, '#' = pixel. Used for the HUD, menus and the logo.
// ---------------------------------------------------------------------
const FONT = {
  "0": [".###.", "#..##", "#.#.#", "##..#", ".###."], "1": [".##..", "..#..", "..#..", "..#..", ".###."], "2": ["####.", "....#", ".###.", "#....", "#####"],
  "3": ["####.", "....#", ".###.", "....#", "####."], "4": ["#..#.", "#..#.", "#####", "...#.", "...#."], "5": ["#####", "#....", "####.", "....#", "####."],
  "6": [".###.", "#....", "####.", "#...#", ".###."], "7": ["#####", "...#.", "..#..", ".#...", ".#..."], "8": [".###.", "#...#", ".###.", "#...#", ".###."],
  "9": [".###.", "#...#", ".####", "....#", ".###."], "A": [".###.", "#...#", "#####", "#...#", "#...#"], "B": ["####.", "#...#", "####.", "#...#", "####."],
  "C": [".####", "#....", "#....", "#....", ".####"], "D": ["####.", "#...#", "#...#", "#...#", "####."], "E": ["#####", "#....", "####.", "#....", "#####"],
  "F": ["#####", "#....", "####.", "#....", "#...."], "G": [".####", "#....", "#..##", "#...#", ".####"], "H": ["#...#", "#...#", "#####", "#...#", "#...#"],
  "I": ["#####", "..#..", "..#..", "..#..", "#####"], "J": ["..###", "...#.", "...#.", "#..#.", ".##.."], "K": ["#...#", "#..#.", "###..", "#..#.", "#...#"],
  "L": ["#....", "#....", "#....", "#....", "#####"], "M": ["#...#", "##.##", "#.#.#", "#...#", "#...#"], "N": ["#...#", "##..#", "#.#.#", "#..##", "#...#"],
  "O": [".###.", "#...#", "#...#", "#...#", ".###."], "P": ["####.", "#...#", "####.", "#....", "#...."], "Q": [".###.", "#...#", "#.#.#", "#..#.", ".##.#"],
  "R": ["####.", "#...#", "####.", "#..#.", "#...#"], "S": [".####", "#....", ".###.", "....#", "####."], "T": ["#####", "..#..", "..#..", "..#..", "..#.."],
  "U": ["#...#", "#...#", "#...#", "#...#", ".###."], "V": ["#...#", "#...#", "#...#", ".#.#.", "..#.."], "W": ["#...#", "#...#", "#.#.#", "##.##", "#...#"],
  "X": ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"], "Y": ["#...#", ".#.#.", "..#..", "..#..", "..#.."], "Z": ["#####", "...#.", "..#..", ".#...", "#####"],
  ":": [".....", "..#..", ".....", "..#..", "....."], "-": [".....", ".....", ".###.", ".....", "....."], "!": ["..#..", "..#..", "..#..", ".....", "..#.."],
  "x": [".....", ".#.#.", "..#..", ".#.#.", "....."], ".": [".....", ".....", ".....", ".....", "..#.."], "/": ["....#", "...#.", "..#..", ".#...", "#...."],
  "+": [".....", "..#..", ".###.", "..#..", "....."], "?": [".###.", "#...#", "..##.", ".....", "..#.."], "'": ["..#..", "..#..", ".....", ".....", "....."],
  ",": [".....", ".....", ".....", "..#..", ".#..."], ">": [".#...", "..#..", "...#.", "..#..", ".#..."], "<": ["...#.", "..#..", ".#...", "..#..", "...#."],
  "*": ["#.#.#", ".###.", "#####", ".###.", "#.#.#"],
};

// =====================================================================
//  SPRITE BUILDER (turns the strings above into canvases, once, at start)
// =====================================================================
const Sprites = {
  sheets: {},   // name -> { frames: [canvas], flipped: [canvas], w, h }
  hero: {},     // pose name -> { canvas, face: [x,y], head: [x,y] }
  faces: {},    // face name -> canvas
  heroParts: {},
  tiles: {},    // biome key -> { top, fill }
  glyphCache: {},
  logo: null,

  // Make a blank canvas of a given size.
  makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  },

  // Turn rows of letters into a canvas. outline: false | true | '#colour'
  build(rows, palette, outline) {
    const pad = outline ? 1 : 0;
    const h = rows.length;
    const w = Math.max(...rows.map(r => r.length));
    const c = this.makeCanvas(w + pad * 2, h + pad * 2);
    const ctx = c.getContext('2d');
    // 1) the outline: paint every pixel that touches a coloured pixel
    if (outline) {
      ctx.fillStyle = typeof outline === 'string' ? outline : (palette.k || '#140c10');
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < rows[y].length; x++) {
          if (rows[y][x] === '.' || rows[y][x] === ' ') continue;
          ctx.fillRect(x + pad - 1, y + pad, 3, 1);
          ctx.fillRect(x + pad, y + pad - 1, 1, 3);
        }
      }
    }
    // 2) the coloured pixels on top
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (ch === '.' || ch === ' ') continue;
        ctx.fillStyle = palette[ch] || '#ff00ff'; // magenta = typo in a sprite!
        ctx.fillRect(x + pad, y + pad, 1, 1);
      }
    }
    return c;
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

  // ---------------- SMOOTHING ----------------
  // Scale2x (also called EPX) doubles a pixel-art image and rounds off its
  // stair-step edges. Doing it twice gives 4x the detail, so sprites look
  // smooth instead of blocky when they're scaled up. Each smoothed canvas
  // remembers its original ("logical") size in .lw / .lh.
  scale2x(src) {
    const w = src.width, h = src.height;
    const sd = src.getContext('2d').getImageData(0, 0, w, h).data;
    const out = this.makeCanvas(w * 2, h * 2);
    const octx = out.getContext('2d');
    const od = octx.createImageData(w * 2, h * 2), d = od.data;
    const at = (x, y) => ((y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)) * 4;
    const eq = (p, q) => sd[p] === sd[q] && sd[p + 1] === sd[q + 1] && sd[p + 2] === sd[q + 2] && sd[p + 3] === sd[q + 3];
    const put = (x, y, p) => { const o = (y * w * 2 + x) * 4; d[o] = sd[p]; d[o + 1] = sd[p + 1]; d[o + 2] = sd[p + 2]; d[o + 3] = sd[p + 3]; };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
        put(x * 2, y * 2, eq(C, A) && !eq(C, D) && !eq(A, B) ? A : P);
        put(x * 2 + 1, y * 2, eq(A, B) && !eq(A, C) && !eq(B, D) ? B : P);
        put(x * 2, y * 2 + 1, eq(D, C) && !eq(D, B) && !eq(C, A) ? C : P);
        put(x * 2 + 1, y * 2 + 1, eq(B, D) && !eq(B, A) && !eq(D, C) ? D : P);
      }
    }
    octx.putImageData(od, 0, 0);
    return out;
  },
  smooth(c) {
    const hd = this.scale2x(this.scale2x(c));
    hd.lw = c.width; hd.lh = c.height;
    return hd;
  },
  // Draw a smoothed image at its logical size (or a given size)
  blit(ctx, img, x, y, w, h) { ctx.drawImage(img, x, y, w === undefined ? img.lw : w, h === undefined ? img.lh : h); },

  init() {
    // Generic sprite sheets (smoothed)
    for (const name in SPRITE_DEFS) {
      const def = SPRITE_DEFS[name];
      const pal = PAL[def.pal];
      const frames = def.frames.map(rows => this.smooth(this.build(rows, pal, def.outline)));
      this.sheets[name] = {
        frames,
        flipped: def.flip ? frames.map(f => { const m = this.flip(f); m.lw = f.lw; m.lh = f.lh; return m; }) : frames,
        w: frames[0].lw, h: frames[0].lh,
      };
    }
    // Hero parts (each outlined) and faces (not outlined)
    for (const name in HERO_PARTS) this.heroParts[name] = this.build(HERO_PARTS[name], PAL.hero, true);
    for (const name in HERO_FACES) this.faces[name] = this.smooth(this.build(HERO_FACES[name], PAL.hero, false));
    // Compose each side-view pose (title screen) into a 46x42 canvas, then smooth it.
    for (const pose in HERO_POSES) {
      const p = HERO_POSES[pose];
      const c = this.makeCanvas(46, 42);
      const ctx = c.getContext('2d');
      for (const [part, x, y] of p.parts) ctx.drawImage(this.heroParts[part], x, y);
      this.hero[pose] = { canvas: this.smooth(c), face: [p.face[0] + 1, p.face[1] + 1], head: [p.head[0] + 1, p.head[1] + 1] };
    }
    // Hero from behind: compose each pose into a 26x34 canvas (body centre x = 13).
    for (const name in HERO_BACK_PARTS) this.heroParts[name] = this.build(HERO_BACK_PARTS[name], PAL.hero, true);
    this.heroBack = {};
    for (const pose in HERO_BACK_POSES) {
      const p = HERO_BACK_POSES[pose];
      const c = this.makeCanvas(26, 34);
      const ctx = c.getContext('2d');
      for (const [part, x, y] of p.parts) ctx.drawImage(this.heroParts[part], x, y);
      this.heroBack[pose] = { canvas: this.smooth(c), head: [p.head[0], p.head[1]] };
    }
    this.cloud = this.buildCloud();
    this.logo = this.smooth(this.buildLogo('STONE AGE DASH'));
  },

  // A soft, round cloud (painted with gradients, not pixels)
  buildCloud() {
    const c = this.makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    const puffs = [[60, 80, 42], [110, 60, 52], [165, 70, 46], [205, 88, 34], [128, 92, 48]];
    for (const [x, y, r] of puffs) {
      const g = ctx.createRadialGradient(x, y - r * 0.3, r * 0.2, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.7, 'rgba(236,244,252,0.95)');
      g.addColorStop(1, 'rgba(220,232,246,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    c.lw = 64; c.lh = 32;
    return c;
  },

  // Build ground tiles for a biome from its tile colours.
  tilesFor(key, colors) {
    if (!this.tiles[key]) {
      this.tiles[key] = {
        top: this.smooth(this.build(TILE_TOP, colors, false)),
        fill: this.smooth(this.build(TILE_FILL, colors, false)),
      };
    }
    return this.tiles[key];
  },

  // Draw a frame of a sheet centred horizontally at x, with its bottom at y.
  draw(ctx, name, frame, x, y, flipped) {
    const s = this.sheets[name];
    const list = flipped ? s.flipped : s.frames;
    const img = list[((frame % list.length) + list.length) % list.length];
    ctx.drawImage(img, x - img.lw / 2, y - img.lh, img.lw, img.lh);
  },

  // ---------------- TEXT ----------------
  // A smooth, bold system font. opts: { scale, shadow, outline, align }
  font(scale) { return 'bold ' + (7 * scale) + 'px "Trebuchet MS", "Segoe UI", Verdana, sans-serif'; },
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

  // The chunky rock-textured logo: each font pixel becomes a 4x4 stone block.
  buildLogo(str) {
    const B = 4;                          // block size in pixels
    // Two lines: "STONE AGE" on top, "DASH" below
    const lines = ['STONE AGE', 'DASH'];
    const w = 9 * 6 * B + 8, h = 2 * 6 * B + 14;
    const c = this.makeCanvas(w, h);
    const ctx = c.getContext('2d');
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const stone = ['#c9a878', '#b08c5c', '#987448', '#7c5c36'];
    const drawLine = (text, oy) => {
      const tw = text.length * 6 * B - B;
      const ox = Math.floor((w - tw) / 2);
      // pass 1: dark outline + drop shadow
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < text.length; i++) {
          const bits = FONT[text[i]];
          if (!bits) continue;
          for (let p = 0; p < 25; p++) {
            if (bits[(p / 5) | 0][p % 5] !== '#') continue;
            const bx = ox + i * 6 * B + (p % 5) * B, by = oy + ((p / 5) | 0) * B;
            if (pass === 0) {
              ctx.fillStyle = '#140a04';            // drop shadow
              ctx.fillRect(bx + 1, by + 2, B + 1, B + 1);
              ctx.fillStyle = '#2a1608';            // 1px dark outline
              ctx.fillRect(bx - 1, by - 1, B + 2, B + 2);
            } else {
              // rock block with highlight top-left and shadow bottom-right
              for (let yy = 0; yy < B; yy++) for (let xx = 0; xx < B; xx++) {
                let k = 1;
                if (yy === 0 || xx === 0) k = 0;
                if (yy === B - 1 || xx === B - 1) k = 2;
                if (rnd() < 0.18) k = Math.min(3, k + 1);
                ctx.fillStyle = stone[k];
                ctx.fillRect(bx + xx, by + yy, 1, 1);
              }
            }
          }
        }
      }
    };
    drawLine(lines[0], 4);
    drawLine(lines[1], 6 * B + 8);
    return c;
  },
};
