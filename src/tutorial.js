/* =====================================================================
   tutorial.js  -  teaches the controls on the very first flight
   ---------------------------------------------------------------------
   One short prompt at a time, each tied to something on screen. A step
   ends when the player has actually done it (or after a while, so no
   one gets stuck). During the tutorial the hero can't be hurt and no
   random dangers are generated. When it's finished, that's saved, so
   it only plays once (the save goes through Platform, like the score).
   To add a step: add an entry to TUTORIAL_STEPS.
   ===================================================================== */

const TUTORIAL_KEY = 'stoneAgeDashTutorial';

const TUTORIAL_STEPS = [
  {
    // 1) Steering
    text: 'STEER WITH THE ARROWS OR W A S D', touch: 'DRAG TO STEER', icon: 'arrows',
    start(s) { s.x0 = Player.x; s.y0 = Player.y; },
    done(s) { return Math.abs(Player.x - s.x0) + Math.abs(Player.y - s.y0) > 70 || s.t > 8; },
  },
  {
    // 2) Coins: a trail off to the side, so the player has to steer to it
    text: 'FLY THROUGH THE COINS', icon: 'coin',
    start(s) {
      s.coins0 = Game.coins;
      const cx = Player.x > 0 ? -55 : 55, z = Player.z + Game.speed * 1.6;
      for (let i = 0; i < 7; i++) Coins.add(cx, Player.y, z + i * 18);
    },
    done(s) { return Game.coins - s.coins0 >= 4 || s.t > 7; },
  },
  {
    // 3) The club: a slow bird flies straight at the hero
    text: 'PRESS SPACE OR X TO SWING YOUR CLUB', touch: 'TAP TO SWING YOUR CLUB', icon: 'club',
    start(s) {
      s.beaten0 = Game.enemiesDefeated;
      const e = Enemies.spawn('bird', Player.z + Game.speed * 2.2, { v: 25 });
      Object.assign(e, { x: Player.x, y0: Player.y + 6, y: Player.y + 6, ph: 0, vx: 0, hitW: 16, hitH: 12 });
      s.bird = e;
    },
    // The bird keeps lining up with the hero, so the swing is easy to land
    update(s, dt) { if (s.bird && !s.bird.dead) { s.bird.x += (Player.x - s.bird.x) * Math.min(1, dt * 3); s.bird.y0 += (Player.y + 6 - s.bird.y0) * Math.min(1, dt * 3); } },
    done(s) { return Game.enemiesDefeated > s.beaten0 || s.t > 9; },
  },
  {
    // 4) Obstacles: a column, then a rope bridge
    text: 'FLY AROUND COLUMNS, OVER OR UNDER BRIDGES', icon: 'bridge',
    start(s) {
      const biome = BIOMES[Game.biome];
      const z = Player.z + Game.speed * 2;
      World.obstacles.push(...HAZARDS.pillar.place(z, biome).slice(0, 1));
      World.obstacles.push(...HAZARDS.bridge.place(z + Game.speed * 1.6, biome));
      s.passZ = z + Game.speed * 1.6 + 20;
    },
    done(s) { return Player.z > s.passZ || s.t > 10; },
  },
  {
    // 5) Off you go
    text: 'GOOD LUCK! FLY AS FAR AS YOU CAN', icon: null,
    done(s) { return s.t > 2.5; },
  },
];

const Tutorial = {
  active: false, step: 0, state: null,

  // Should the tutorial run? (only until it has been finished once)
  needed() { return Platform.getItem(TUTORIAL_KEY) !== '1'; },

  start() {
    this.active = true;
    this.step = -1;
    this.next();
  },

  next() {
    this.step++;
    if (this.step >= TUTORIAL_STEPS.length) { this.finish(); return; }
    this.state = { t: 0 };
    const st = TUTORIAL_STEPS[this.step];
    if (st.start) st.start(this.state);
  },

  finish() {
    this.active = false;
    Platform.setItem(TUTORIAL_KEY, '1');
  },

  update(dt) {
    if (!this.active) return;
    const st = TUTORIAL_STEPS[this.step];
    this.state.t += dt;
    if (st.update) st.update(this.state, dt);
    if (st.done(this.state)) { Sound.play('select'); this.next(); }
  },

  // The prompt: a dark rounded box near the top with a small picture
  draw(ctx) {
    if (!this.active) return;
    const st = TUTORIAL_STEPS[this.step];
    const text = Game.touchUsed && st.touch ? st.touch : st.text;
    const W = CONFIG.width, scale = W < 260 ? 0.8 : 1;
    const tw = Sprites.textWidth(text, scale, ctx) + (st.icon ? 18 : 0) + 12;
    const x = (W - tw) / 2, y = 36, h = 16;
    const pulse = 0.85 + Math.sin(Game.time * 5) * 0.15;
    ctx.fillStyle = 'rgba(10,6,4,0.72)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, tw, h, 4) : ctx.rect(x, y, tw, h); ctx.fill();
    ctx.strokeStyle = 'rgba(255,226,90,' + pulse.toFixed(2) + ')'; ctx.lineWidth = 0.8;
    ctx.stroke();
    if (st.icon) this.drawIcon(ctx, st.icon, x + 10, y + h / 2);
    Sprites.text(ctx, text, x + (st.icon ? 18 : 6), y + 5.5, '#ffffff', { scale });
    // Step dots underneath
    for (let i = 0; i < TUTORIAL_STEPS.length; i++) {
      Paint.circle(ctx, i <= this.step ? '#ffe25a' : 'rgba(255,255,255,0.35)', W / 2 + (i - (TUTORIAL_STEPS.length - 1) / 2) * 6, y + h + 4, 1.3);
    }
  },

  drawIcon(ctx, icon, cx, cy) {
    ctx.fillStyle = '#ffe25a'; ctx.strokeStyle = '#ffe25a'; ctx.lineWidth = 1;
    if (icon === 'arrows') {
      const t = (dx, dy) => { ctx.beginPath(); ctx.moveTo(cx + dx * 5, cy + dy * 5); ctx.lineTo(cx + dx * 2 - dy * 2, cy + dy * 2 + dx * 2); ctx.lineTo(cx + dx * 2 + dy * 2, cy + dy * 2 - dx * 2); ctx.fill(); };
      t(1, 0); t(-1, 0); t(0, 1); t(0, -1);
    } else if (icon === 'coin') {
      Sprites.blit(ctx, Sprites.sheets.coin.frames[0], cx - 4, cy - 4, 8, 8);
    } else if (icon === 'club') {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.7 + Math.sin(Game.time * 8) * 0.4);
      ctx.fillStyle = '#8c5a2e'; ctx.fillRect(-1, -1, 2, 7);
      ctx.fillStyle = '#d4d4e0'; ctx.beginPath(); ctx.ellipse(0, -3, 3.2, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (icon === 'bridge') {
      ctx.fillStyle = '#a07848'; ctx.fillRect(cx - 6, cy, 12, 2);
      ctx.strokeStyle = '#c8a46a'; ctx.beginPath(); ctx.moveTo(cx - 6, cy - 3); ctx.quadraticCurveTo(cx, cy - 1, cx + 6, cy - 3); ctx.stroke();
    }
  },
};
