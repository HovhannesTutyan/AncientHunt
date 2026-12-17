/* =====================================================================
   player.js  -  the caveman hero, flying on his pterosaur
   ---------------------------------------------------------------------
   The camera flies behind the hero, always the same distance back
   (CONFIG.track.camBehind). Positions:
     x - sideways        (steer Left/Right)
     y - height in the sky (steer Up/Down)
     z - distance along the track (the camera's z + camBehind)
   ===================================================================== */

// Where the hero's pictures sit, in game units below (+) or above (-) his seat point
const HERO_LAYOUT = {
  mountY: 15,      // the pterosaur's feet
  riderY: 4,       // the rider's feet
};

// A cartoon flame with its base at (cx, cy): the burning club of the fire torch power-up. s = size.
function drawFlame(ctx, cx, cy, s, t) {
  const lick = (w, h, ph, col) => {
    const sway = Math.sin(t * 13 + ph) * 1.4 * s, hh = h * s * (0.86 + 0.14 * Math.sin(t * 17 + ph * 2));
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(cx - w * s, cy);
    ctx.bezierCurveTo(cx - w * s * 1.3, cy - hh * 0.5, cx - w * s * 0.2 + sway, cy - hh * 0.7, cx + sway, cy - hh);
    ctx.bezierCurveTo(cx + w * s * 0.5 + sway * 0.4, cy - hh * 0.6, cx + w * s * 1.3, cy - hh * 0.45, cx + w * s, cy);
    ctx.quadraticCurveTo(cx, cy + w * s * 0.9, cx - w * s, cy);
    ctx.fill();
  };
  // a soft glow, then four licks of fire from red (outside) to nearly white (inside)
  const glow = ctx.createRadialGradient(cx, cy - 4 * s, 0, cx, cy - 4 * s, 14 * s);
  glow.addColorStop(0, '#ffd25a'); glow.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.save();
  ctx.globalAlpha *= 0.35; ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy - 4 * s, 14 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  lick(5.4, 13, 0, '#ff5a22'); lick(4, 10.4, 1.7, '#ff9a2a'); lick(2.5, 7.2, 3.1, '#ffe46a'); lick(1.2, 4, 4.4, '#fffbe0');
}

const Player = {
  reset() {
    const F = CONFIG.flight;
    Object.assign(this, {
      x: 0, y: F.startY, z: CONFIG.track.camBehind, vx: 0, vy: 0,
      attackT: 0, attackCd: 0, fired: false,
      hurtT: 0, invulnT: 0,
      rideT: 0, torchT: 0, featherT: 0,   // rideT = baby dino buddy (one free hit), featherT = swift wings + coin magnet
      animT: 0, happyT: 0, bank: 0,
      dead: false, deadT: 0, spin: 0,
    });
  },

  // ---------------- Hitboxes (smaller than the sprite = forgiving) -------------
  box() { return { x0: this.x - 9, x1: this.x + 9, z0: this.z - 6, z1: this.z + 6, y0: this.y - 5, y1: this.y + 13 }; },
  // The club's reach while swinging: wide and deep in front of the hero
  attackBox() {
    if (this.attackT <= 0) return null;
    const p = 1 - this.attackT / CONFIG.attackDuration;  // 0 -> 1 through the swing
    if (p < 0.2 || p > 0.9) return null;
    return { x0: this.x - 30, x1: this.x + 30, z0: this.z - 4, z1: this.z + 60, y0: this.y - 18, y1: this.y + 34 };
  },

  update(dt, input) {
    const F = CONFIG.flight;
    if (this.dead) {
      // Knocked out of the sky: tumble down
      this.deadT += dt;
      this.vy -= CONFIG.gravity * 0.6 * dt;
      this.y += this.vy * dt;
      this.spin += dt * 8;
      return;
    }
    this.z = Game.camZ + CONFIG.track.camBehind;

    // Count down all the timers
    for (const k of ['attackCd', 'hurtT', 'invulnT', 'happyT']) this[k] = Math.max(0, this[k] - dt);
    for (const k of ['rideT', 'torchT', 'featherT']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);

    // ---- Steering: ease toward the speed the keys ask for ----
    const sx = (input.down.right ? 1 : 0) - (input.down.left ? 1 : 0) + (input.stick.x || 0);
    const sy = (input.down.up ? 1 : 0) - (input.down.down ? 1 : 0) + (input.stick.y || 0);
    const agile = this.featherT > 0 ? 1.3 : 1;
    const ease = Math.min(1, dt * F.steerEase);
    this.vx += (clamp(sx, -1, 1) * F.sideSpeed * agile - this.vx) * ease;
    this.vy += (clamp(sy, -1, 1) * F.climbSpeed * agile - this.vy) * ease;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Soft walls at the edges of the flying area
    if (this.x < -F.maxX) { this.x = -F.maxX; this.vx = 0; }
    if (this.x > F.maxX) { this.x = F.maxX; this.vx = 0; }
    if (this.y < F.minY) { this.y = F.minY; this.vy = 0; }
    if (this.y > F.maxY) { this.y = F.maxY; this.vy = 0; }
    this.bank += (this.vx / F.sideSpeed - this.bank) * Math.min(1, dt * 6);   // lean into turns

    // ---- Club attack ----
    if (input.pressed.attack && this.attackT <= 0 && this.attackCd <= 0) {
      this.attackT = CONFIG.attackDuration;
      this.fired = false;
      Sound.play('swing');
    }
    if (this.attackT > 0) {
      this.attackT -= dt;
      const p = 1 - this.attackT / CONFIG.attackDuration;
      if (p > 0.55 && !this.fired && this.torchT > 0) {
        this.fired = true;
        Powerups.fire(this.x, this.y + 12, this.z + 8);
      }
      if (this.attackT <= 0) this.attackCd = CONFIG.attackCooldown;
    }

    // ---- Bumping into things in the sky ----
    for (const o of World.obstacles) this.collideObstacle(o);

    // ---- Effects ----
    this.animT += dt * (Game.speed / CONFIG.startSpeed);
    if (Math.random() < 0.25) Particles.add({ type: 'streak', x: this.x + rand(-60, 60), y: this.y + rand(-30, 40), z: this.z + rand(20, 80), vx: 0, vy: 0, vz: -Game.speed * 0.6, life: 0.4 });
    if (this.torchT > 0 && Math.random() < 0.5) {
      Particles.add({ x: this.x + 16 + rand(-3, 3), y: this.y + 22, z: this.z, vy: 30, life: 0.3, color: pick(['#ffe25a', '#ff9a2a', '#e8402a']), size: 1.2 });
    }
  },

  collideObstacle(o) {
    if (!o.hurts || o.gone || o.hitDone) return;
    // Forgiving: obstacles count a bit smaller than they look
    const b = obBox(o);
    const ob = { x0: b.x0 + 2, x1: b.x1 - 2, z0: b.z0, z1: b.z1, y0: b.y0 + 2, y1: b.y1 - 2 };
    if (overlap3(this.box(), ob) && this.hurt()) {
      o.hitDone = true;
      // Bounce away from what we hit
      this.vx = (this.x < o.x ? -1 : 1) * 120;
    }
  },

  // Returns true if the hit counted
  hurt() {
    if (this.invulnT > 0 || this.dead || Tutorial.active) return false;   // no damage while learning
    Game.shake(3, 0.25);
    if (this.rideT > 0) {
      // The baby dino buddy takes the hit for you and flies off
      this.rideT = 0;
      this.invulnT = 1.2;
      Sound.play('hurt');
      Particles.add({ x: this.x + 22, y: this.y, z: this.z, vx: 90, vy: 120, vz: 30, life: 1.2, sprite: 'baby', gravity: 300 });
      return true;
    }
    Game.hearts--;
    this.hurtT = CONFIG.hurtTime;
    this.invulnT = CONFIG.invulnTime;
    Sound.play('hurt');
    Boss.onPlayerHurt();
    if (Game.hearts <= 0) this.die();
    return true;
  },

  die() {
    this.dead = true;
    this.vy = 120;
    this.hurtT = 99;
    Sound.stopMusic();
    Sound.play('gameover');
    Game.onPlayerDied();
  },

  // Power-up hooks
  startRide() { this.rideT = CONFIG.powerups.rideSeconds; },
  happy() { this.happyT = 0.35; },

  // ---------------- DRAWING (seen from behind; the pictures are listed in images.js) ----------------
  // Adds the hero to the list of things to draw (sorted by distance)
  collect(list) { list.push({ z: this.z, draw: (ctx, t) => this.draw(ctx, t) }); },

  draw(ctx, t) {
    // Blink while invincible
    if (this.invulnT > 0 && !this.dead && Math.floor(this.invulnT * 14) % 2 === 0) return;
    const p = World.project(this.x, this.y, this.z);
    if (!p) return;
    const zoom = World.zoom(p) * 1.1;
    // Wing beats: quicker and deeper when climbing, a lazy glide when diving
    const climb = clamp(this.vy / CONFIG.flight.climbSpeed, -1, 1);
    const phase = this.animT * 9.2;
    const flap = this.dead ? 0.9 : clamp(Math.sin(phase) * (0.78 + climb * 0.2) + (climb < 0 ? -climb * 0.3 : 0), -1, 1);
    const bob = this.dead ? 0 : Math.sin(phase - 0.9) * -1.3;         // the body lifts as the wings push down
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(this.bank * 0.35 + (this.dead ? this.spin : 0));
    ctx.scale(zoom, zoom);
    ctx.translate(0, 3 + bob);                                         // (0, 0) is now his seat on the pterosaur's back
    const hurt = this.dead || this.hurtT > 0;
    const attack = this.attackT > 0 ? 1 - this.attackT / CONFIG.attackDuration : -1;
    const buddy = this.rideT > 0 && !(this.rideT < 2 && Math.floor(this.rideT * 8) % 2 === 0);   // it blinks when its time is nearly up
    const wings = (f) => (f > 0.38 ? 0 : f < -0.38 ? 2 : 1);           // which wing picture: up, level, down
    ImageArt.draw(ctx, 'mount', wings(flap), 0, HERO_LAYOUT.mountY);
    // Rider pose: ready, club pulled back, mid-swing, end of swing; or hurt
    const pose = hurt ? 4 : attack < 0 ? 0 : attack < 0.22 ? 1 : attack < 0.58 ? 2 : attack < 0.86 ? 3 : 0;
    const ry = HERO_LAYOUT.riderY - bob * 0.35;                        // he rides the wing beats a little
    ctx.save();
    if (hurt) ctx.rotate(Math.sin(t * 34) * 0.05);
    ImageArt.draw(ctx, 'hero', pose, 0, ry);
    const club = IMAGE_ART.hero.club[pose];
    if (this.torchT > 0 && club) {                                     // the fire torch: his club burns
      const [fx, fy] = ImageArt.point('hero', club[0], club[1]);
      drawFlame(ctx, fx, ry + fy - 2.5, 1, t);
    }
    ctx.restore();
    // Baby pterosaur buddy flying alongside (the egg power-up)
    if (buddy) ImageArt.draw(ctx, 'baby', wings(Math.sin(t * 15)), 31 + Math.sin(t * 2.3) * 2, -8 + Math.sin(t * 5) * 2 - bob);
    ctx.restore();
    // A quick "!" over his head when grabbing coins
    if (this.happyT > 0) Sprites.text(ctx, '!', p.sx + 10 * zoom, p.sy - 44 * zoom, '#ffe25a', { outline: '#1a0e0a' });
  },

  // The hero standing on the title screen, feet at (sx, sy): he blinks now and then, and jumps to cheer
  drawPoseSide(ctx, poseName, faceName, sx, sy) {
    ctx.save();
    ctx.translate(sx, sy);
    const victory = poseName === 'victory', hop = victory ? Math.abs(Math.sin(Game.time * 7)) * -3.5 : 0;
    ctx.fillStyle = 'rgba(20,30,10,0.28)';                             // his shadow on the grass (smaller while he is in the air)
    ctx.beginPath(); ctx.ellipse(0, 0.5, 13 + hop, 2.6 + hop * 0.15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, 1 + hop);
    ctx.scale(1, 1 + Math.sin(Game.time * 2.6) * 0.012);               // breathing
    // Front view: 0 relaxed, 1 the same with his eyes closed, 2 cheering
    ImageArt.draw(ctx, 'herofront', victory ? 2 : faceName === 'blink' ? 1 : 0);
    ctx.restore();
  },
};
