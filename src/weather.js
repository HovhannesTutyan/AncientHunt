/* =====================================================================
   weather.js  -  storms, rain, thunder and the erupting volcano
   ---------------------------------------------------------------------
   The first zone of a run is calm. From the second zone on, every zone
   has its own weather, set by the "weather" line of that zone in BIOMES
   (biomes.js):

     gloom    - how dark the sky gets (0..1)
     clouds   - how thick the bank of storm clouds is (0..1; 1 if left out)
     rain     - how hard it rains (0..1)
     snow     - blowing snow, for a snowstorm (0..1)
     thunder  - true = lightning bolts and thunder
     eruption - true = the zone's volcano erupts: lava, ash, a glowing sky
                (the zone also needs a "volcano" line saying where it is)
     tremor   - true = the ground shakes now and then and dust falls (caves)
     tint     - the colour of the gloom and the storm clouds, [red, green, blue]
     fromLoop - the first loop that has this weather (0 = the first time
                through the zone, 1 = the second time...)

   It is all for show: the weather never hurts the hero.
   Everything is drawn by code; the sounds are made by code too (audio.js).
   ===================================================================== */

const WEATHER = {
  drops: 240,                // how many rain streaks at full rain
  rainSpeed: [-90, 430],     // how rain moves across the screen: [sideways, down], game units per second
  snowSpeed: [-300, 110],    // blowing snow
  boltEvery: [4.5, 9.5],     // seconds between lightning bolts
  burstEvery: [6, 11],       // seconds between the volcano's big bursts
  tremorEvery: [8, 14],      // seconds between cave tremors
  flash: 0.26,               // how bright the screen flashes with a bolt (0 = no flash)
};

const Weather = {
  gloom: 0, clouds: 0, rain: 0, snow: 0, ash: 0,   // how much of each there is right now (they fade in and out)
  tint: [30, 36, 60],
  drops: [],                                 // rain / snow streaks: { x, y, d (0.45 far .. 1 near) }
  bits: [],                                  // ash flakes, glowing cinders and cave dust
  bolt: null, flash: 0, boltIn: 4, thunderIn: 0,
  burst: 0, burstIn: 3, tremorIn: 6, ashAcc: 0,
  cloudPics: {},                             // dark copies of the cloud picture, one per tint

  reset() {
    Object.assign(this, { gloom: 0, clouds: 0, rain: 0, snow: 0, ash: 0, bits: [], bolt: null, flash: 0, boltIn: 4, thunderIn: 0, burst: 0, burstIn: 3, tremorIn: 6 });
    this.hush();
  },

  // The weather of the zone the hero is in now (nothing, if that zone is calm)
  now() {
    const w = BIOMES[Game.biome].weather;
    return w && Game.loop >= (w.fromLoop || 0) ? w : null;
  },

  // Stop the rain and wind sounds (the game is paused or over)
  hush() { Sound.ambience('rain', 0); Sound.ambience('wind', 0); },

  update(dt) {
    const w = this.now() || {};
    const wave = 0.7 + 0.3 * Math.sin(Game.time * 0.35);          // storms come in waves
    const ease = (name, target) => { this[name] += (target - this[name]) * Math.min(1, dt * 0.35); };
    ease('gloom', w.gloom || 0);
    ease('clouds', (w.gloom || 0) * (w.clouds === undefined ? 1 : w.clouds));
    ease('rain', (w.rain || 0) * wave);
    ease('snow', (w.snow || 0) * wave);
    ease('ash', w.eruption ? 1 : 0);
    if (w.tint) for (let i = 0; i < 3; i++) this.tint[i] += (w.tint[i] - this.tint[i]) * Math.min(1, dt * 0.6);
    Sound.ambience('rain', this.rain);
    Sound.ambience('wind', Math.max(this.snow, this.rain * 0.35, this.ash * 0.3));

    // ---- rain and blowing snow: streaks that wrap around the screen ----
    const W = CONFIG.width, H = CONFIG.height;
    if (this.rain > 0.01 || this.snow > 0.01) {
      if (!this.drops.length) for (let i = 0; i < WEATHER.drops; i++) this.drops.push({ x: rand(-40, W + 60), y: rand(0, H), d: rand(0.45, 1) });
      const [vx, vy] = this.speed();
      for (const p of this.drops) {
        p.x += vx * p.d * dt; p.y += vy * p.d * dt;
        if (p.y > H + 6) { p.y -= H + 12; p.x = rand(-40, W + 60); }
        if (p.x < -40) p.x += W + 100;
      }
    }

    // ---- lightning, and the thunder that follows it ----
    if (w.thunder && this.gloom > 0.45) {
      this.boltIn -= dt;
      if (this.boltIn <= 0) { this.strike(); this.boltIn = rand(WEATHER.boltEvery[0], WEATHER.boltEvery[1]); }
    }
    if (this.bolt && (this.bolt.t += dt) > 0.3) this.bolt = null;
    this.flash = Math.max(0, this.flash - dt * 3.2);
    if (this.thunderIn > 0 && (this.thunderIn -= dt) <= 0) { Sound.thunder(); Game.shake(1.6, 0.4); }

    // ---- the volcano: ash keeps falling, and every few seconds it bursts ----
    this.burst = Math.max(0, this.burst - dt * 0.45);
    if (w.eruption) {
      this.burstIn -= dt;
      if (this.burstIn <= 0) {
        this.burstIn = rand(WEATHER.burstEvery[0], WEATHER.burstEvery[1]);
        this.burst = 1;
        Sound.rumble(); Game.shake(2.4, 0.9);
      }
    }
    this.ashAcc += dt * 24 * this.ash * (1 + this.burst);
    while (this.ashAcc > 1) {
      this.ashAcc--;
      if (this.bits.length < 110) this.bits.push({ x: rand(-10, W + 50), y: -3, vx: rand(-32, -8), vy: rand(22, 48), life: 8, r: rand(0.4, 0.9), hot: Math.random() < 0.2 + this.burst * 0.3, ph: rand(0, 6), t: 0 });
    }

    // ---- cave tremors: a rumble, a shake, and dust and grit falling from the roof ----
    if (w.tremor) {
      this.tremorIn -= dt;
      if (this.tremorIn <= 0) {
        this.tremorIn = rand(WEATHER.tremorEvery[0], WEATHER.tremorEvery[1]);
        Sound.rumble(); Game.shake(2.2, 1.0);
        for (let i = 0; i < 70; i++) this.bits.push({ x: rand(0, W), y: rand(-170, 0), vx: rand(-6, 6), vy: rand(30, 90), gravity: 150, life: 3, r: rand(0.5, 1.7), dust: true, t: 0 });
      }
    }

    for (const p of this.bits) {
      p.t += dt;
      p.vy += (p.gravity || 0) * dt;
      p.x += (p.vx + (p.dust ? 0 : Ambient.wind * 0.5)) * dt;
      p.y += p.vy * dt;
    }
    this.bits = this.bits.filter(p => p.t < p.life && p.y < H + 6 && p.x > -20);
  },

  // How the streaks move right now: rain falls steeply, snow blows almost sideways
  speed() {
    const [vx, vy] = this.snow > this.rain ? WEATHER.snowSpeed : WEATHER.rainSpeed;
    return [vx + Ambient.wind * 1.2, vy];
  },

  // A new lightning bolt: a jagged line from the clouds down to the horizon, with a side branch or two
  strike() {
    const W = CONFIG.width, bottom = CONFIG.track.horizon + rand(-6, 5);
    const walk = (x, y, end, lean) => {
      const pts = [[x, y]];
      while (y < end) { y += rand(4, 9); x += rand(-6, 6) + lean; pts.push([x, Math.min(y, end)]); }
      return pts;
    };
    const main = walk(rand(W * 0.08, W * 0.92), rand(2, 12), bottom, 0);
    const lines = [main];
    for (let i = 0, n = randInt(1, 2); i < n; i++) {
      const [bx, by] = main[randInt(1, Math.max(1, main.length - 3))];
      lines.push(walk(bx, by, Math.min(bottom, by + rand(14, 30)), Math.random() < 0.5 ? -4 : 4));
    }
    this.bolt = { lines, t: 0 };
    this.flash = 1;
    this.thunderIn = rand(0.25, 0.8);            // the thunder arrives a moment after the flash
  },

  // A dark copy of the cloud picture, in the colour of the storm
  darkCloud() {
    const key = this.tint.map(v => Math.round(v / 8) * 8).join(',');
    if (!this.cloudPics[key]) {
      const src = Sprites.cloud, c = Sprites.makeCanvas(src.width, src.height), x = c.getContext('2d');
      x.drawImage(src, 0, 0);
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = 'rgba(' + key + ',0.8)'; x.fillRect(0, 0, c.width, c.height);
      c.lw = src.lw; c.lh = src.lh;
      this.cloudPics[key] = c;
    }
    return this.cloudPics[key];
  },

  // ---------------- DRAWING ----------------
  // Behind the world: the dark sky, the storm clouds, the erupting volcano and the lightning bolt
  drawSky(ctx) {
    const a = this.gloom, W = CONFIG.width;
    if (a > 0.01) {
      const bottom = CONFIG.track.horizon + 6, rgb = this.tint.map(Math.round).join(',');
      const g = ctx.createLinearGradient(0, 0, 0, bottom);                 // darkest at the top
      g.addColorStop(0, 'rgba(' + rgb + ',' + (0.85 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',' + (0.3 * a).toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, bottom);
    }
    if (this.clouds > 0.01) {
      // A bank of storm clouds drifting across the top of the sky
      const cloud = this.darkCloud(), span = W + 160, n = Math.ceil(span / 44);
      ctx.globalAlpha = Math.min(1, this.clouds * 1.15);
      for (let i = 0; i < n; i++) {
        const size = 1.5 + this.hash(i, 1) * 0.9, w = cloud.lw * size, h = cloud.lh * size;
        const x = (((i * 47 + Game.time * (5 + this.hash(i, 2) * 4) + World.bgX * 0.05) % span) + span) % span - 110;
        ctx.drawImage(Sprites.mip(cloud, w * CONFIG.renderScale), x, -16 + this.hash(i, 3) * 24 - h * 0.3, w, h);
      }
      ctx.globalAlpha = 1;
    }
    // The zone's volcano erupting (in front of the clouds, so its fire shows through them)
    const biome = BIOMES[Game.biome];
    if (this.ash > 0.02 && biome.volcano && World.sky) {
      ctx.save();
      ctx.translate(0, World.sky.dy);
      for (const x of World.volcanoSpots(biome, World.sky.scroll)) this.drawEruption(ctx, x, biome.volcano.y, Game.time);
      ctx.restore();
    }
    if (this.bolt) this.drawBolt(ctx);
  },

  drawBolt(ctx) {
    const t = this.bolt.t;
    if (t > 0.07 && t < 0.11) return;                                      // it flickers once
    const fade = t < 0.11 ? 1 : 1 - (t - 0.11) / 0.19;
    const [x0, y0] = this.bolt.lines[0][0];
    const glow = ctx.createRadialGradient(x0, y0, 0, x0, y0, 70);          // the clouds light up around it
    glow.addColorStop(0, 'rgba(220,230,255,' + (0.5 * fade).toFixed(3) + ')'); glow.addColorStop(1, 'rgba(220,230,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(x0 - 70, y0 - 70, 140, 140);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [width, color] of [[4.5, 'rgba(150,180,255,' + (0.22 * fade).toFixed(3) + ')'], [1.8, 'rgba(210,225,255,' + (0.6 * fade).toFixed(3) + ')'], [0.7, 'rgba(255,255,255,' + fade.toFixed(3) + ')']]) {
      ctx.strokeStyle = color;
      this.bolt.lines.forEach((pts, i) => {
        ctx.lineWidth = i ? width * 0.6 : width;                           // (side branches are thinner)
        ctx.beginPath();
        pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      });
    }
  },

  // In front of the world: the gloom, the rain or snow, the falling ash and dust, the flash of a bolt
  drawFront(ctx) {
    const W = CONFIG.width, H = CONFIG.height, rgb = this.tint.map(Math.round).join(',');
    if (this.gloom > 0.01) {
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.24 * this.gloom * (1 - this.flash * 0.7)).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (this.burst > 0.01) {                                               // the sky glows when the volcano bursts
      ctx.fillStyle = 'rgba(255,110,40,' + (0.1 * this.burst).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    // Rain or blowing snow, far streaks first (thinner and fainter), then the near ones.
    // (Each streak is a thin rectangle: the canvas is turned to the angle the rain falls at, so they
    //  can all be plain upright rectangles, which is by far the fastest thing to draw a few hundred of.)
    const amount = Math.max(this.rain, this.snow);
    if (amount > 0.01 && this.drops.length) {
      const snow = this.snow > this.rain, [vx, vy] = this.speed(), len = Math.hypot(vx, vy) * (snow ? 0.016 : 0.03);
      const count = Math.floor(this.drops.length * amount);
      const turn = Math.atan2(-vx, vy), cos = Math.cos(turn), sin = Math.sin(turn);
      ctx.save();
      ctx.rotate(turn);
      for (const [near, width, alpha] of [[false, 0.35, snow ? 0.5 : 0.36], [true, 0.6, snow ? 0.75 : 0.55]]) {
        ctx.fillStyle = (snow ? 'rgba(255,255,255,' : 'rgba(196,222,255,') + alpha + ')';
        for (let i = 0; i < count; i++) {
          const p = this.drops[i];
          if ((p.d > 0.72) !== near) continue;
          ctx.fillRect(p.x * cos + p.y * sin - width / 2, p.y * cos - p.x * sin - len * p.d, width, len * p.d);
        }
      }
      ctx.restore();
    }
    // Ash, glowing cinders and cave grit (small squares: too small to tell from circles, and quicker)
    for (const p of this.bits) {
      const r = p.dust && p.r <= 1.1 ? p.r * 0.7 : p.r;
      ctx.fillStyle = p.dust ? (p.r > 1.1 ? '#9a8eb8' : 'rgba(222,214,244,0.8)') : p.hot ? (Math.sin(p.t * 7 + p.ph) > 0 ? '#ffc46a' : '#ff6a2a') : 'rgba(58,50,56,0.75)';
      ctx.fillRect(p.x - r, p.y - r, r * 1.8, r * 1.8);
    }
    if (this.flash > 0.01) {
      ctx.fillStyle = 'rgba(226,236,255,' + (WEATHER.flash * this.flash * this.flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  },

  // A steady pretend-random number (0..1) for the thing number i
  hash(i, salt) { const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return v - Math.floor(v); },

  // One erupting volcano with its crater at (x, y): an ash cloud, a fountain of lava, and lava bombs
  drawEruption(ctx, x, y, t) {
    const A = ctx.globalAlpha * this.ash, power = 0.6 + this.burst * 0.8, TAU = Math.PI * 2;
    const dot = (px, py, r, color, alpha = 1) => { ctx.globalAlpha = A * alpha; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill(); };
    ctx.save();
    // the ash cloud: dark puffs that rise, grow and drift downwind
    for (let i = 0; i < 12; i++) {
      const age = (t * 0.085 + i / 12) % 1;
      const px = x + age * 70 + Math.sin(age * 5 + i) * 6, py = y - 6 - age * 78, r = 6 + age * 20;
      dot(px, py, r, i % 2 ? '#2e2630' : '#463a42', Math.min(1, (1 - age) * 1.3) * 0.85);
      dot(px - r * 0.25, py - r * 0.25, r * 0.6, '#6a5a5e', (1 - age) * 0.5);
    }
    // the glow above the crater
    const R = 26 + this.burst * 22;
    const glow = ctx.createRadialGradient(x, y - 3, 0, x, y - 3, R);
    glow.addColorStop(0, 'rgba(255,190,80,0.7)'); glow.addColorStop(0.45, 'rgba(255,110,40,0.3)'); glow.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.globalAlpha = A; ctx.fillStyle = glow; ctx.fillRect(x - R, y - 3 - R, R * 2, R * 2);
    // the jet of fire straight up out of the crater (it flickers)
    const jet = (14 + Math.sin(t * 17) * 2 + Math.sin(t * 29) * 1.5) * power;
    const fire = ctx.createLinearGradient(0, y, 0, y - jet);
    fire.addColorStop(0, 'rgba(255,244,180,0.95)'); fire.addColorStop(0.4, 'rgba(255,170,60,0.8)'); fire.addColorStop(1, 'rgba(230,80,30,0)');
    ctx.globalAlpha = A; ctx.fillStyle = fire;
    ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.quadraticCurveTo(x - 3, y - jet * 0.6, x + Math.sin(t * 11) * 2, y - jet); ctx.quadraticCurveTo(x + 3, y - jet * 0.6, x + 6, y); ctx.fill();
    // the fountain: blobs of lava that fly up and fall back, white-hot at first, then orange, then red
    for (let i = 0; i < 26; i++) {
      const age = (t * (0.5 + this.hash(i, 4) * 0.25) + i / 26) % 1;
      const peak = (9 + this.hash(i, 5) * 15) * power, side = (this.hash(i, 6) - 0.5) * 64 * power;
      dot(x + side * age, y - 4 * peak * age * (1 - age) + age * age * 10, 2.3 - age * 1.1, age < 0.3 ? '#fff2a8' : age < 0.62 ? '#ffb03a' : '#e2501e');
    }
    // lava bombs: glowing rocks thrown far out on high arcs, each leaving a trail
    for (let i = 0; i < 5; i++) {
      const life = (t / (2.6 + this.hash(i, 7) * 1.6) + this.hash(i, 8)) % 1;
      const peak = (34 + this.hash(i, 9) * 26) * (0.8 + this.burst * 0.4), reach = (i % 2 ? 1 : -1) * (40 + this.hash(i, 10) * 80);
      for (let k = 4; k >= 0; k--) {
        const age = life - k * 0.018;
        if (age < 0 || age > 0.94) continue;
        const px = x + reach * age, py = y - 4 * peak * age * (1 - age) + age * age * 46;
        const sink = clamp(1 - (py - y - 6) / 24, 0, 1);                   // it fades as it drops behind the hills
        dot(px, py, k ? 1.7 - k * 0.25 : 2.4, k ? '#ff8a2a' : '#ffe08a', (k ? 0.6 - k * 0.12 : 1) * sink);
      }
    }
    ctx.restore();
  },
};
