/* =====================================================================
   player.js  -  the caveman hero, flying on his pterosaur
   ---------------------------------------------------------------------
   The camera flies behind the hero, always the same distance back
   (CONFIG.track.camBehind). Positions:
     x - sideways        (steer Left/Right)
     y - height in the sky (steer Up/Down)
     z - distance along the track (the camera's z + camBehind)
   ===================================================================== */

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
      Particles.add({ x: this.x + 6 + rand(-2, 2), y: this.y + 30, z: this.z, vy: 30, life: 0.3, color: pick(['#ffe25a', '#ff9a2a', '#e8402a']), size: 1.2 });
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
      Particles.add({ x: this.x + 22, y: this.y, z: this.z, vx: 90, vy: 120, vz: 30, life: 1.2, sprite: 'mount', k: 0.45, gravity: 300 });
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

  // ---------------- DRAWING (seen from behind) ----------------
  pose() {
    if (this.dead || this.hurtT > 0) return 'hurtB';
    if (this.attackT > 0) {
      const p = 1 - this.attackT / CONFIG.attackDuration;
      return p < 0.25 ? 'atkB0' : p < 0.5 ? 'atkB1' : 'atkB2';
    }
    return 'rideB';
  },

  // Adds the hero to the list of things to draw (sorted by distance)
  collect(list) { list.push({ z: this.z, draw: (ctx, t) => this.draw(ctx, t) }); },

  draw(ctx, t) {
    // Blink while invincible
    if (this.invulnT > 0 && !this.dead && Math.floor(this.invulnT * 14) % 2 === 0) return;
    const p = World.project(this.x, this.y, this.z);
    if (!p) return;
    const zoom = World.zoom(p);
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(this.bank * 0.35 + (this.dead ? this.spin : 0));
    ctx.scale(zoom, zoom);
    // The rider (his legs are hidden behind the pterosaur's back)
    const pose = Sprites.heroBack[this.pose()].canvas;
    ctx.drawImage(pose, -13, -30, pose.lw, pose.lh);
    // The smash: a white swoosh arc in front of him
    if (this.attackT > 0 && 1 - this.attackT / CONFIG.attackDuration > 0.25) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, -16, 15, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    }
    // The pterosaur he rides (wings flap)
    const wing = [0, 1, 2, 1][Math.floor(t * 9) % 4];
    const mount = Sprites.sheets.mount.frames[wing];
    ctx.drawImage(mount, -mount.lw / 2, -6, mount.lw, mount.lh);
    // Baby dino buddy flying alongside (the egg power-up)
    if (this.rideT > 0 && !(this.rideT < 2 && Math.floor(this.rideT * 8) % 2 === 0)) {
      const b = Sprites.sheets.mount.frames[(wing + 1) % 3];
      ctx.drawImage(b, 18, -14 + Math.sin(t * 5) * 2, b.lw * 0.45, b.lh * 0.45);
      const baby = Sprites.sheets.babyB.frames[0];
      ctx.drawImage(baby, 21, -21 + Math.sin(t * 5) * 2, baby.lw * 0.45, baby.lh * 0.45);
    }
    ctx.restore();
    // A quick "!" over his head when grabbing coins
    if (this.happyT > 0) Sprites.text(ctx, '!', p.sx + 8 * zoom, p.sy - 34 * zoom, '#ffe25a', { outline: '#1a0e0a' });
  },

  // Side-view pose (used on the title screen)
  drawPoseSide(ctx, poseName, faceName, sx, sy) {
    const pose = Sprites.hero[poseName];
    const ox = sx - 19, oy = sy - 42;
    Sprites.blit(ctx, pose.canvas, ox, oy);
    Sprites.blit(ctx, Sprites.faces[faceName], ox + pose.face[0], oy + pose.face[1]);
  },
};
