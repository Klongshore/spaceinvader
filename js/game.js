'use strict';
/*
 * Nebula Siege - core game simulation and rendering.
 */
(function (NS) {
  const W = 800, H = 600;
  const GROUND_Y = 572, PLAYER_Y = 536, SHIELD_Y = 440;
  const PLAYER_SPEED = 330;
  const CELL_W = 46, CELL_H = 36, ALIEN_W = 33, ALIEN_H = 24;
  const SHIELD_COLS = 22, SHIELD_ROWS = 16, SHIELD_BS = 4;
  const CAMPAIGN_WAVES = 10;
  const BOSS_EVERY = 5;
  const WING_W = 26; // player sprite drawn at scale 2
  const BOMB_RADIUS = 46;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const pad = (n, len) => String(n).padStart(len, '0');

  class Game {
    constructor(canvas, sound, input, hooks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.sound = sound;
      this.input = input;
      this.hooks = hooks || {};
      this.state = 'idle';
      this.settings = NS.defaultSettings();
      this.rules = this.settings;
      this.theme = NS.THEMES.classic;
      this.stars = [];
      for (let i = 0; i < 140; i++) this.stars.push({ x: Math.random() * W, y: Math.random() * H, z: rand(0.15, 1) });
      this.particles = [];
      this.pops = [];
      this.blasts = [];
      this.texts = [];
      this.players = [];
      this.aliens = [];
      this.shields = [];
      this.pBullets = [];
      this.eBullets = [];
      this.items = [];
      this.banner = null;
      this.shakeMag = 0;
      this.flashT = 0;
      this.time = 0;
      this.fps = 60;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }

    // ------------------------------------------------------------------ setup

    applySettings(s) {
      this.settings = s;
      this.theme = NS.THEMES[s.theme] || NS.THEMES.classic;
      for (const sh of this.shields) sh.dirty = true;
    }

    start() {
      const r = this.rules = JSON.parse(JSON.stringify(this.settings));
      this.diff = NS.DIFFICULTY[r.difficulty] || NS.DIFFICULTY.normal;
      this.score = 0;
      this.hiScore = NS.topScore();
      this.lives = Math.max(0, r.lives - 1); // reserve ships; one is already on the field
      this.wave = r.gameMode === 'campaign' ? Math.min(r.startWave, CAMPAIGN_WAVES) : r.startWave;
      this.nextBonus = r.bonusLife > 0 ? r.bonusLife : Infinity;
      this.bombs = r.smartBombs;
      this.freezeT = 0;
      this.freezeCd = 0;
      this.powers = {};
      this.stats = { shots: 0, hits: 0, kills: 0, bosses: 0, bestCombo: 0 };
      this.combo = { chain: 0, mult: 1 };
      this.usedGod = !!this.settings.godMode;
      this.particles = [];
      this.pops = [];
      this.blasts = [];
      this.revealT = 0;
      this.texts = [];
      this.shakeMag = 0;
      this.flashT = 0;
      this.time = 0;
      this.shieldClock = 0;
      this.players = [this.makePlayer(0)];
      if (r.twoPlayer) this.players.push(this.makePlayer(1));
      for (const p of this.players) {
        p.x = this.spawnX(p);
        if (r.drone) p.drone = { x: p.x + p.w / 2, y: p.y - 34, cd: 1 };
      }
      this.shields = [];
      this.buildShields();
      this.state = 'playing';
      this.setupWave(true);
    }

    makePlayer(id) {
      const sprite = this.rules.turret === 'triple' ? 'turret3' : 'player';
      const sz = NS.spriteSize(sprite, 3);
      return {
        id, sprite, w: sz.w, h: sz.h, x: 0, y: PLAYER_Y,
        alive: true, respawn: 0, invuln: 1.5, cooldown: 0, fireBuf: 0, bubble: false,
        actions: id === 0 ? { left: 'left', right: 'right', fire: 'fire' } : { left: 'left2', right: 'right2', fire: 'fire2' }
      };
    }

    spawnX(p) {
      if (this.players.length < 2) return W / 2 - p.w / 2;
      return (p.id === 0 ? W * 0.33 : W * 0.67) - p.w / 2;
    }

    rowType(r, rows) {
      if (r === 0) return 'scout';
      if (r < 1 + Math.ceil((rows - 1) / 2)) return 'drone';
      return 'grunt';
    }

    setupWave(first) {
      const r = this.rules;
      const boss = r.bossWaves && this.wave % BOSS_EVERY === 0;
      this.isBossWave = boss;
      const rows = boss ? 2 : r.rows;
      const cols = r.cols;
      this.aliens = [];
      for (let rr = 0; rr < rows; rr++) {
        for (let c = 0; c < cols; c++) {
          this.aliens.push({ r: rr, c, type: boss ? 'grunt' : this.rowType(rr, rows), alive: true, x: 0, y: 0, w: ALIEN_W, h: ALIEN_H, hp: 1, bonus: 0, flash: 0 });
        }
      }
      const gridW = (cols - 1) * CELL_W + ALIEN_W;
      let y0 = boss ? 170 : Math.min(70 + (this.wave - 1) * 12, SHIELD_Y - 40 - rows * CELL_H);
      y0 = Math.max(64, y0);
      this.formation = { x: (W - gridW) / 2, y: y0, dir: 1, timer: 0, frame: 0 };
      this.totalAliens = this.aliens.length;
      this.waveRows = rows;
      this.mutateT = rand(6, 9);
      this.aliveCount = this.aliens.length;
      this.positionAliens();
      this.boss = boss ? this.makeBoss() : null;
      this.pBullets = [];
      this.eBullets = [];
      this.items = [];
      this.ufo = null;
      this.ufoTimer = rand(12, 22);
      this.enemyFireTimer = 1.5;
      if (!first && r.rebuildShields) this.buildShields();
      this.phase = 'intro';
      this.phaseT = 1.8;
      let sub = '';
      if (r.gameMode === 'campaign') sub = 'Wave ' + this.wave + ' of ' + CAMPAIGN_WAVES;
      if (boss) sub = 'The Hive Queen approaches!';
      this.banner = { text: boss ? 'BOSS WAVE' : 'WAVE ' + this.wave, sub, t: 1.8 };
    }

    makeBoss() {
      const mult = { easy: 0.7, normal: 1, hard: 1.3, insane: 1.6 }[this.rules.difficulty] || 1;
      const hp = Math.round((40 + this.wave * 6) * mult);
      const sz = NS.spriteSize('boss', 4);
      return {
        x: W / 2 - sz.w / 2, y: 62, w: sz.w, h: sz.h, hp, maxHp: hp, dir: 1,
        speed: 90 + Math.min(this.wave, 30) * 3, fireT: 2, frame: 0, frameT: 0, flash: 0
      };
    }

    positionAliens() {
      const f = this.formation;
      for (const a of this.aliens) {
        a.x = f.x + a.c * CELL_W;
        a.y = f.y + a.r * CELL_H;
      }
    }

    buildShields() {
      const n = this.rules.shields;
      this.shields = [];
      if (!n) return;
      const w = SHIELD_COLS * SHIELD_BS, h = SHIELD_ROWS * SHIELD_BS;
      const gap = (W - n * w) / (n + 1);
      for (let i = 0; i < n; i++) {
        const cells = new Uint8Array(SHIELD_COLS * SHIELD_ROWS);
        for (let r = 0; r < SHIELD_ROWS; r++) {
          for (let c = 0; c < SHIELD_COLS; c++) {
            let on = 1;
            const k = 4 - r;
            if (r < 4 && (c < k || c >= SHIELD_COLS - k)) on = 0;
            if (r >= SHIELD_ROWS - 5 && c >= 6 && c < SHIELD_COLS - 6) on = 0;
            if (r === SHIELD_ROWS - 6 && c >= 7 && c < SHIELD_COLS - 7) on = 0;
            cells[r * SHIELD_COLS + c] = on;
          }
        }
        const baseX = gap + i * (w + gap);
        this.shields.push({
          x: baseX, baseX, y: SHIELD_Y, w, h, cells,
          amp: Math.max(0, Math.min(gap / 2 - 6, 70)),
          phase: this.rules.shieldDirection === 'opposite' ? (i % 2) * Math.PI : 0, dirty: true, canvas: null
        });
      }
    }

    // ------------------------------------------------------------------ control

    pause() { if (this.state === 'playing') { this.state = 'paused'; this.input.reset(); } }
    resume() { if (this.state === 'paused') this.state = 'playing'; }
    quit() { this.state = 'idle'; this.banner = null; this.particles = []; this.pops = []; this.texts = []; }

    // ------------------------------------------------------------------ update

    update(dt) {
      this.fpsAcc += dt;
      this.fpsFrames++;
      if (this.fpsAcc >= 0.5) { this.fps = Math.round(this.fpsFrames / this.fpsAcc); this.fpsAcc = 0; this.fpsFrames = 0; }
      if (this.state === 'paused') return;
      const gdt = this.state === 'playing' ? dt * this.rules.gameSpeed : dt;
      for (const s of this.stars) {
        s.y += (12 + s.z * 70) * gdt;
        if (s.y > H) { s.y -= H; s.x = Math.random() * W; }
      }
      if (this.state === 'playing') this.step(gdt);
      else { this.time += dt; this.updateEffects(dt); }
    }

    step(dt) {
      this.time += dt;
      if (this.settings.godMode) this.usedGod = true;
      for (const k of Object.keys(this.powers)) {
        this.powers[k] -= dt;
        if (this.powers[k] <= 0) delete this.powers[k];
      }
      if (this.freezeT > 0) this.freezeT = Math.max(0, this.freezeT - dt);
      if (this.freezeCd > 0) this.freezeCd = Math.max(0, this.freezeCd - dt);
      if (this.input.actionPressed('freeze')) this.useFreeze();
      if (this.input.actionPressed('bomb')) this.useSmartBomb();

      this.updateShields(dt);
      for (const p of this.players) {
        this.updatePlayer(p, dt);
        if (p.alive) this.updateDrone(p, dt);
      }
      this.updatePlayerBullets(dt);

      const frozen = this.freezeT > 0;
      if (this.phase === 'intro') {
        this.phaseT -= dt;
        if (this.phaseT <= 0) this.phase = 'fight';
      } else if (this.phase === 'fight') {
        if (!frozen) {
          this.updateFormation(dt);
          this.updateEnemyFire(dt);
          this.updateUfo(dt);
          this.updateBoss(dt);
          this.updateMutations(dt);
        }
        if (this.phase === 'fight' && this.aliveCount === 0 && !this.boss) this.onWaveCleared();
      } else if (this.phase === 'cleared') {
        this.phaseT -= dt;
        if (this.phaseT <= 0) {
          if (this.rules.gameMode === 'campaign' && this.wave >= CAMPAIGN_WAVES) this.endGame('victory');
          else { this.wave++; this.setupWave(false); }
        }
      } else if (this.phase === 'ending') {
        this.phaseT -= dt;
        if (this.phaseT <= 0) { this.finish(); return; }
      }

      this.updateEnemyBullets(dt, frozen);
      this.updateItems(dt);
      this.updateEffects(dt);
    }

    updateShields(dt) {
      const motion = this.rules.shieldMotion;
      if (motion === 'off' || !this.shields.length) return;
      this.shieldClock += dt;
      const speed = motion === 'fast' ? 1.8 : 0.8;
      for (const sh of this.shields) sh.x = sh.baseX + Math.sin(this.shieldClock * speed + sh.phase) * sh.amp;
    }

    updatePlayer(p, dt) {
      if (!p.alive) {
        if (this.phase === 'ending') return;
        p.respawn -= dt;
        if (p.respawn > 0) return;
        if (this.lives > 0) { this.lives--; this.revive(p); }
        return;
      }
      if (p.invuln > 0) p.invuln -= dt;
      let dir = 0;
      if (this.input.actionDown(p.actions.left)) dir -= 1;
      if (this.input.actionDown(p.actions.right)) dir += 1;
      p.x = clamp(p.x + dir * PLAYER_SPEED * dt, 8, W - 8 - p.w);
      p.cooldown -= dt;
      p.fireBuf -= dt;
      if (this.input.actionPressed(p.actions.fire)) p.fireBuf = 0.2;
      if (this.rules.autoFire && this.input.actionDown(p.actions.fire)) p.fireBuf = Math.max(p.fireBuf, 0.01);
      if (p.fireBuf > 0 && p.cooldown <= 0 && this.phase !== 'ending') {
        if (this.tryFire(p)) p.fireBuf = 0;
      }
    }

    revive(p) {
      p.alive = true;
      if (p.drone) { p.drone.x = this.spawnX(p) + p.w / 2; p.drone.cd = 1; }
      p.invuln = 2;
      p.x = this.spawnX(p);
      p.bubble = false;
      p.cooldown = 0.3;
      p.fireBuf = 0;
    }

    tryFire(p) {
      const rapid = this.rules.alwaysRapid || !!this.powers.rapid;
      const pierce = this.rules.alwaysPierce || !!this.powers.pierce;
      const spread = !!this.powers.spread;
      const barrels = p.sprite === 'turret3' ? [-24, 0, 24] : [0];
      const angles = spread ? [-150, 0, 150] : [0];
      const wings = this.powers.wing ? this.wingPositions(p) : [];
      const perVolley = (barrels.length + wings.length) * angles.length;
      const maxVolleys = this.rules.maxBullets + (rapid ? 2 : 0);
      let mine = 0;
      for (const b of this.pBullets) if (b.owner === p.id && !b.drone) mine++;
      if (mine > (maxVolleys - 1) * perVolley) return false;
      const volley = { left: perVolley, hit: false };
      for (const bx of barrels) {
        for (const vx of angles) {
          this.pBullets.push({
            owner: p.id, x: p.x + p.w / 2 + bx - 1.5, y: p.y - 10, w: 3, h: 12,
            vx, vy: -600, pierce, hitBoss: false, volley
          });
        }
      }
      for (const wx of wings) {
        for (const vx of angles) {
          this.pBullets.push({
            owner: p.id, x: wx + WING_W / 2 - 1.5, y: p.y - 4, w: 3, h: 12,
            vx, vy: -600, pierce, hitBoss: false, volley
          });
        }
      }
      p.cooldown = rapid ? 0.11 : 0.28;
      this.stats.shots += perVolley;
      this.sound.shoot();
      return true;
    }

    /** X positions of the two wingman ships flanking a player. */
    wingPositions(p) {
      return [
        clamp(p.x - WING_W - 12, 4, W - 4 - WING_W),
        clamp(p.x + p.w + 12, 4, W - 4 - WING_W)
      ];
    }

    updatePlayerBullets(dt) {
      for (let i = this.pBullets.length - 1; i >= 0; i--) {
        const b = this.pBullets[i];
        const prevY = b.y;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const scored = () => { if (b.volley) b.volley.hit = true; if (!b.drone) this.stats.hits++; };
        let dead = b.y + b.h < 0 || b.x < -10 || b.x > W + 10;
        if (!dead && this.ufo && overlap(b, this.ufo)) {
          scored();
          this.hitUfo();
          dead = !b.pierce;
        }
        if (!dead && this.boss && !b.hitBoss && overlap(b, this.boss)) {
          b.hitBoss = true;
          scored();
          this.damageBoss(1, b.x, b.y);
          dead = !b.pierce;
        }
        if (!dead) {
          for (const a of this.aliens) {
            if (!a.alive || !overlap(b, a)) continue;
            scored();
            if (a.hp > 1) {
              // Armored mutant: the shell absorbs the shot.
              a.hp--;
              a.flash = 0.12;
              this.explode(b.x, a.y + a.h, '#ffffff', 6, 90);
              this.sound.shieldHit();
              dead = true;
              break;
            }
            this.killAlien(a, false);
            if (!b.pierce) { dead = true; break; }
          }
        }
        // Drone shots fly over your own bunkers.
        if (!dead && !b.drone && this.shieldLine(b.x + b.w / 2, prevY, b.y)) dead = true;
        if (!dead) {
          for (let j = this.eBullets.length - 1; j >= 0; j--) {
            const e = this.eBullets[j];
            if (overlap(b, e)) {
              if (b.volley) b.volley.hit = true;
              this.eBullets.splice(j, 1);
              if (e.kind === 'mega') {
                this.explodeBomb(e.x + e.w / 2, e.y + e.h / 2);
                dead = true;
                break;
              }
              this.addPop(e.x + e.w / 2, e.y + e.h / 2, this.theme.eBullet, 10);
              this.sound.bulletClash();
              dead = !b.pierce;
              break;
            }
          }
        }
        if (dead) {
          // pBullets may have been cleared by a wave ending; only splice if b is still here.
          if (this.pBullets[i] === b) this.pBullets.splice(i, 1);
          if (b.volley && --b.volley.left === 0 && !b.volley.hit) this.comboMiss();
        }
      }
    }

    // ------------------------------------------------------------------ combo

    comboKill() {
      if (!this.rules.combo) return;
      const c = this.combo;
      c.chain++;
      if (c.chain > this.stats.bestCombo) this.stats.bestCombo = c.chain;
      const mult = Math.min(5, 1 + Math.floor(c.chain / 5));
      if (mult > c.mult) {
        c.mult = mult;
        this.addText(W / 2, H * 0.6, 'COMBO x' + mult + '!', NS.COMBO_COLORS[mult]);
        this.sound.comboUp(mult);
      }
    }

    comboMiss() {
      if (!this.rules.combo) return;
      const c = this.combo;
      if (c.chain >= 5) this.addText(W / 2, H * 0.6, 'COMBO LOST', '#ff4d6d');
      c.chain = 0;
      c.mult = 1;
    }

    // ------------------------------------------------------------------ mutations

    updateMutations(dt) {
      if (!this.rules.mutations || this.aliveCount === 0) return;
      this.mutateT -= dt * (this.powers.slow ? 0.5 : 1);
      if (this.mutateT > 0) return;
      this.mutateT = rand(6, 10) / Math.sqrt(this.diff.fireRate);
      const alive = this.aliens.filter(a => a.alive);
      const a = alive[Math.floor(Math.random() * alive.length)];
      const slot = (r, c) => this.aliens.find(x => x.r === r && x.c === c);
      const free = [[a.r, a.c - 1], [a.r, a.c + 1], [a.r + 1, a.c], [a.r - 1, a.c]]
        .filter(([r, c]) => r >= 0 && c >= 0 && c < this.rules.cols && r < this.waveRows)
        .map(([r, c]) => slot(r, c))
        .filter(x => x && !x.alive);
      const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
      if (free.length && (Math.random() < 0.5 || a.hp >= 3)) {
        const twin = free[Math.floor(Math.random() * free.length)];
        twin.alive = true;
        twin.type = a.type;
        twin.hp = a.hp;
        twin.bonus = a.bonus;
        twin.flash = 0.3;
        a.flash = 0.3;
        this.aliveCount++;
        this.positionAliens();
        this.addPop(twin.x + twin.w / 2, twin.y + twin.h / 2, '#c56bff', 20);
        this.addText(cx, cy - 16, 'SPLIT!', '#c56bff');
      } else if (a.hp < 3) {
        a.hp++;
        a.bonus += 10;
        a.flash = 0.3;
        this.addPop(cx, cy, '#ffffff', 20);
        this.addText(cx, cy - 16, 'ARMORED!', '#ffffff');
      } else {
        return;
      }
      this.sound.mutate();
    }

    // ------------------------------------------------------------------ drone

    updateDrone(p, dt) {
      const d = p.drone;
      if (!d) return;
      const pcx = p.x + p.w / 2;
      let tx = pcx - 44, target = false;
      if (this.boss && Math.abs(this.boss.x + this.boss.w / 2 - pcx) < 200) {
        tx = this.boss.x + this.boss.w / 2;
        target = true;
      } else {
        let best = null, bestD = 170;
        for (const a of this.aliens) {
          if (!a.alive) continue;
          const dd = Math.abs(a.x + a.w / 2 - pcx);
          if (dd < bestD) { bestD = dd; best = a; }
        }
        if (best) { tx = best.x + best.w / 2; target = true; }
      }
      tx = clamp(tx, 12, W - 12);
      d.x += (tx - d.x) * Math.min(1, dt * 5);
      d.y = p.y - 36 + Math.sin(this.time * 4) * 3;
      d.cd -= dt;
      if (target && d.cd <= 0 && Math.abs(d.x - tx) < 8 && (this.phase === 'fight' || this.phase === 'intro')) {
        this.pBullets.push({ owner: p.id, drone: true, x: d.x - 1.5, y: d.y - 8, w: 3, h: 10, vx: 0, vy: -520, pierce: false, hitBoss: false });
        d.cd = 0.85;
        this.sound.droneShot();
      }
    }

    updateFormation(dt) {
      if (this.aliveCount === 0) return;
      const f = this.formation;
      const slow = this.powers.slow ? 0.5 : 1;
      const frac = this.aliveCount / this.totalAliens;
      const base = this.diff.stepInterval * Math.pow(0.93, Math.min(this.wave - 1, 15));
      const minI = 0.035;
      const interval = minI + (base - minI) * frac;
      f.timer += dt * slow;
      if (f.timer < interval) return;
      f.timer -= interval;
      if (f.timer > interval) f.timer = 0;

      let minX = Infinity, maxX = -Infinity;
      for (const a of this.aliens) {
        if (!a.alive) continue;
        if (a.x < minX) minX = a.x;
        if (a.x + a.w > maxX) maxX = a.x + a.w;
      }
      const stepX = 8;
      if ((f.dir > 0 && maxX + stepX > W - 10) || (f.dir < 0 && minX - stepX < 10)) {
        f.y += 18;
        f.dir = -f.dir;
      } else {
        f.x += f.dir * stepX;
      }
      f.frame ^= 1;
      this.sound.march();
      if (this.rules.alienVisibility === 'flicker') this.revealT = Math.max(this.revealT, 0.1);
      this.positionAliens();

      let maxY = -Infinity;
      for (const a of this.aliens) {
        if (!a.alive) continue;
        if (a.y + a.h > maxY) maxY = a.y + a.h;
        if (a.y + a.h >= SHIELD_Y) this.eraseRect(a);
      }
      if (maxY >= PLAYER_Y) {
        if (this.settings.godMode) {
          // Testing mode: push the armada back up instead of ending the game.
          f.y = 64;
          this.positionAliens();
          this.addText(W / 2, H / 2, 'INVASION IGNORED (TEST MODE)', '#ffffff');
        } else {
          this.endGame('invaded');
        }
      }
    }

    randomLivePlayer() {
      const alive = this.players.filter(p => p.alive);
      return alive.length ? alive[Math.floor(Math.random() * alive.length)] : null;
    }

    updateEnemyFire(dt) {
      if (this.aliveCount === 0) return;
      const slow = this.powers.slow ? 0.5 : 1;
      this.enemyFireTimer -= dt * slow;
      if (this.enemyFireTimer > 0) return;
      const rate = this.diff.fireRate * (1 + 0.1 * Math.min(this.wave - 1, 20));
      this.enemyFireTimer = rand(0.4, 1.6) / rate;
      const maxB = this.diff.maxEnemyBullets + Math.floor((this.wave - 1) / 3);
      if (this.eBullets.length >= maxB) return;
      const bottoms = {};
      for (const a of this.aliens) {
        if (a.alive && (!bottoms[a.c] || a.r > bottoms[a.c].r)) bottoms[a.c] = a;
      }
      const list = Object.values(bottoms);
      if (!list.length) return;
      let shooter;
      const target = this.randomLivePlayer();
      if (target && Math.random() < 0.4) {
        const tx = target.x + target.w / 2;
        shooter = list.reduce((best, a) => (Math.abs(a.x + a.w / 2 - tx) < Math.abs(best.x + best.w / 2 - tx) ? a : best));
      } else {
        shooter = list[Math.floor(Math.random() * list.length)];
      }
      this.spawnEnemyBullet(shooter.x + shooter.w / 2, shooter.y + shooter.h, 0, Math.random() < 0.5 ? 'dart' : 'bolt');
    }

    spawnEnemyBullet(x, y, vx, kind) {
      const sp = this.diff.enemyBulletSpeed * (1 + 0.03 * Math.min(this.wave - 1, 15)) * rand(0.85, 1.15);
      const size = kind === 'orb' ? 8 : 4;
      const zig = kind !== 'orb' && !!this.rules.zigzagBombs;
      if (zig) kind = 'zig';
      this.eBullets.push({
        x: x - size / 2, y, w: size, h: kind === 'orb' ? 8 : 12, vx, vy: kind === 'orb' ? sp * 0.75 : sp, kind, t: 0,
        zig, baseX: x - size / 2, phase: Math.random() * Math.PI * 2
      });
      this.sound.alienShoot();
    }

    updateUfo(dt) {
      const slow = this.powers.slow ? 0.5 : 1;
      if (!this.ufo) {
        if (!this.rules.mothership || this.isBossWave) return;
        this.ufoTimer -= dt;
        if (this.ufoTimer <= 0 && this.aliveCount >= 4) {
          const dir = Math.random() < 0.5 ? 1 : -1;
          const sz = NS.spriteSize('ufo', 3);
          this.ufo = { x: dir > 0 ? -sz.w : W, y: 36, w: sz.w, h: sz.h, dir, speed: 110 + Math.min(this.wave, 10) * 6, tick: 0, frame: 0, bombT: rand(0.6, 1.6) };
        }
        return;
      }
      const u = this.ufo;
      u.x += u.dir * u.speed * dt * slow;
      if (this.rules.ufoBombs) {
        u.bombT -= dt * slow;
        if (u.bombT <= 0 && u.x > 20 && u.x + u.w < W - 20) {
          u.bombT = rand(1.1, 2.4);
          const vy = 105 * Math.sqrt(this.diff.enemyBulletSpeed / 240);
          this.eBullets.push({ x: u.x + u.w / 2 - 6, y: u.y + u.h, w: 12, h: 12, vx: 0, vy, kind: 'mega', t: 0 });
          this.sound.bombDrop();
        }
      }
      u.tick -= dt;
      if (u.tick <= 0) { u.tick = 0.16; u.frame ^= 1; this.sound.ufoTick(); }
      if ((u.dir > 0 && u.x > W + 10) || (u.dir < 0 && u.x + u.w < -10)) {
        this.ufo = null;
        this.ufoTimer = rand(14, 26);
      }
    }

    hitUfo() {
      const u = this.ufo;
      const pts = this.addScore([50, 100, 150, 200, 300][Math.floor(Math.random() * 5)], true);
      this.comboKill();
      const cx = u.x + u.w / 2, cy = u.y + u.h / 2;
      this.explode(cx, cy, this.theme.ufo, 40, 220);
      this.addPop(cx, cy, this.theme.ufo, 30);
      this.addText(cx, cy, String(pts), this.theme.ufo);
      this.maybeDrop(cx, cy, true);
      this.sound.ufoHit();
      this.shake(6);
      this.ufo = null;
      this.ufoTimer = rand(14, 26);
    }

    updateBoss(dt) {
      const b = this.boss;
      if (!b) return;
      const slow = this.powers.slow ? 0.5 : 1;
      const enraged = b.hp < b.maxHp / 2;
      b.frameT += dt;
      if (b.frameT > 0.3) { b.frameT = 0; b.frame ^= 1; }
      b.x += b.dir * b.speed * dt * slow * (enraged ? 1.4 : 1);
      if (b.x < 10) { b.x = 10; b.dir = 1; }
      if (b.x + b.w > W - 10) { b.x = W - 10 - b.w; b.dir = -1; }
      b.fireT -= dt * slow;
      if (b.fireT <= 0) {
        b.fireT = (enraged ? 1.0 : 1.6) / Math.sqrt(this.diff.fireRate);
        const n = enraged ? 5 : 3;
        for (let i = 0; i < n; i++) this.spawnEnemyBullet(b.x + b.w / 2, b.y + b.h - 6, (i - (n - 1) / 2) * 70, 'orb');
      }
    }

    damageBoss(n, x, y) {
      const b = this.boss;
      if (!b) return;
      b.hp -= n;
      b.flash = 0.08;
      this.explode(x, y, this.theme.aliens[0], 5, 120);
      if (b.hp <= 0) this.killBoss();
      else this.sound.shieldHit();
    }

    killBoss() {
      const b = this.boss;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const pts = this.addScore(1000 * Math.ceil(this.wave / BOSS_EVERY), true);
      this.comboKill();
      for (let i = 0; i < 5; i++) {
        this.explode(cx + rand(-40, 40), cy + rand(-20, 20), this.theme.aliens[i % 3], 40, 260);
      }
      this.addPop(cx, cy, this.theme.accent, 70);
      this.addText(cx, cy, 'HIVE QUEEN DOWN! ' + pts, this.theme.accent);
      this.maybeDrop(cx - 30, cy, true);
      this.maybeDrop(cx + 30, cy, true);
      this.sound.bomb();
      this.shake(16);
      this.flashT = 0.4;
      this.stats.bosses++;
      this.boss = null;
    }

    updateEnemyBullets(dt, frozen) {
      const slow = this.powers.slow ? 0.5 : 1;
      for (let i = this.eBullets.length - 1; i >= 0; i--) {
        const e = this.eBullets[i];
        const prevBottom = e.y + e.h;
        if (!frozen) {
          e.t += dt;
          if (e.zig) {
            e.baseX += e.vx * dt * slow;
            e.x = e.baseX + Math.sin(e.t * 7 + e.phase) * 16;
          } else {
            e.x += e.vx * dt * slow;
          }
          e.y += e.vy * dt * slow;
        }
        const mega = e.kind === 'mega';
        let dead = false;
        if (e.y + e.h >= GROUND_Y) {
          dead = true;
          if (mega) { if (this.explodeBomb(e.x + e.w / 2, GROUND_Y - 4)) return; }
          else this.addPop(e.x + e.w / 2, GROUND_Y - 2, this.theme.eBullet, 8);
        } else if (e.x < -30 || e.x > W + 30) {
          dead = true;
        } else if (!frozen && this.shieldLine(e.x + e.w / 2, prevBottom, e.y + e.h, mega)) {
          dead = true;
          if (mega && this.explodeBomb(e.x + e.w / 2, e.y + e.h)) return;
        } else {
          for (const p of this.players) {
            if (!p.alive || p.invuln > 0) continue;
            const hb = { x: p.x + 3, y: p.y + 4, w: p.w - 6, h: p.h - 4 };
            if (!overlap(e, hb)) continue;
            dead = true;
            if (mega) {
              this.eBullets.splice(i, 1);
              if (this.explodeBomb(e.x + e.w / 2, e.y + e.h)) return;
              dead = false; // already removed
              break;
            }
            if (this.settings.godMode || this.powers.field) {
              this.addPop(e.x + e.w / 2, e.y + e.h, this.settings.godMode ? '#ffffff' : NS.POWERUPS.field.color, 22);
              if (this.powers.field) this.sound.shieldHit();
            } else if (p.bubble) {
              p.bubble = false;
              this.sound.deflect();
              this.addPop(e.x + e.w / 2, e.y + e.h, this.theme.accent, 26);
            } else {
              // hitPlayer() clears every enemy shot, so there is nothing left to update.
              this.hitPlayer(p);
              return;
            }
            break;
          }
        }
        if (dead) this.eBullets.splice(i, 1);
      }
    }

    /**
     * Mothership bomb blast: wrecks shields and hurts any defender inside the
     * radius. Returns true if a defender died (which clears all enemy shots).
     */
    explodeBomb(x, y) {
      const R = BOMB_RADIUS;
      this.explode(x, y, '#ff8a3d', 50, 240);
      this.explode(x, y, '#ffe066', 25, 160);
      this.addPop(x, y, '#ff8a3d', R);
      this.addPop(x, y, '#ffe066', R * 0.6);
      this.blasts.push({ x, y, r: R, life: 0.35, max: 0.35 });
      this.shake(8);
      this.sound.megaBoom();
      for (const sh of this.shields) this.carveRadius(sh, x, y, R * 0.8);
      for (const p of this.players) {
        if (!p.alive || p.invuln > 0) continue;
        const cx = clamp(x, p.x, p.x + p.w), cy = clamp(y, p.y, p.y + p.h);
        if (Math.hypot(cx - x, cy - y) > R) continue;
        if (this.settings.godMode || this.powers.field) continue;
        if (p.bubble) { p.bubble = false; this.sound.deflect(); continue; }
        this.hitPlayer(p);
        return true;
      }
      return false;
    }

    carveRadius(sh, x, y, r) {
      if (x + r < sh.x || x - r > sh.x + sh.w || y + r < sh.y || y - r > sh.y + sh.h) return;
      for (let row = 0; row < SHIELD_ROWS; row++) {
        for (let col = 0; col < SHIELD_COLS; col++) {
          const cx = sh.x + col * SHIELD_BS + SHIELD_BS / 2, cy = sh.y + row * SHIELD_BS + SHIELD_BS / 2;
          const d = Math.hypot(cx - x, cy - y);
          if (d < r * 0.75 || (d < r && Math.random() < 0.6)) sh.cells[row * SHIELD_COLS + col] = 0;
        }
      }
      sh.dirty = true;
    }

    hitPlayer(p) {
      p.alive = false;
      p.respawn = 1.6;
      p.bubble = false;
      this.explode(p.x + p.w / 2, p.y + p.h / 2, this.playerColor(p), 60, 260);
      this.addPop(p.x + p.w / 2, p.y + p.h / 2, this.playerColor(p), 40);
      this.shake(12);
      this.sound.playerDie();
      this.eBullets = [];
      this.powers = {};
      this.comboMiss();
      if (this.lives <= 0 && this.players.every(q => !q.alive)) this.endGame('destroyed');
    }

    playerColor(p) { return p.id === 0 ? this.theme.player : (this.theme.player2 || this.theme.accent2); }

    killAlien(a, noDrop) {
      a.alive = false;
      this.revealT = 0.4;
      this.aliveCount--;
      const info = NS.ALIENS[a.type];
      this.addScore(info.points + (a.bonus || 0), true);
      this.comboKill();
      const col = this.theme.aliens[info.colorIdx];
      const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
      this.explode(cx, cy, col, 18, 160);
      this.addPop(cx, cy, col, 18);
      this.sound.alienDie();
      this.stats.kills++;
      if (!noDrop) this.maybeDrop(cx, cy, false);
    }

    addScore(pts, combo) {
      const mult = combo && this.rules.combo ? this.combo.mult : 1;
      const v = Math.max(1, Math.round(pts * this.diff.scoreMult * mult));
      this.score += v;
      while (this.score >= this.nextBonus) {
        this.lives = Math.min(9, this.lives + 1);
        this.nextBonus += this.rules.bonusLife;
        this.sound.extraLife();
        this.addText(W / 2, H / 2 + 50, 'BONUS SHIP!', this.theme.accent);
      }
      return v;
    }

    onWaveCleared() {
      this.phase = 'cleared';
      this.phaseT = 2.6;
      const bonus = this.addScore(50 * this.wave);
      this.eBullets = [];
      this.ufo = null;
      this.sound.waveClear();
      this.banner = { text: 'WAVE ' + this.wave + ' CLEARED', sub: '+' + bonus + ' bonus', t: 2.6 };
    }

    endGame(reason) {
      if (this.phase === 'ending') return;
      this.phase = 'ending';
      this.endReason = reason;
      this.phaseT = reason === 'victory' ? 3.2 : 2.6;
      if (reason === 'invaded') {
        for (const p of this.players) {
          if (p.alive) {
            p.alive = false;
            this.explode(p.x + p.w / 2, p.y + p.h / 2, this.playerColor(p), 60, 260);
          }
        }
        this.sound.playerDie();
        this.shake(14);
      }
      if (reason === 'victory') {
        this.sound.waveClear();
        this.sound.extraLife();
        this.banner = { text: 'VICTORY!', sub: 'The siege is broken. All ' + CAMPAIGN_WAVES + ' waves cleared!', t: 99 };
      } else {
        this.sound.gameOver();
        this.banner = reason === 'invaded'
          ? { text: 'INVASION!', sub: 'The armada reached the surface', t: 99 }
          : { text: 'GAME OVER', sub: '', t: 99 };
      }
    }

    finish() {
      this.state = 'over';
      this.banner = null;
      this.freezeT = 0;
      const acc = this.stats.shots ? Math.min(100, Math.round((this.stats.hits / this.stats.shots) * 100)) : 0;
      if (this.hooks.onGameOver) {
        this.hooks.onGameOver({
          score: this.score, wave: this.wave, kills: this.stats.kills, bosses: this.stats.bosses,
          accuracy: acc, reason: this.endReason, difficulty: this.rules.difficulty,
          mode: this.rules.gameMode, coop: this.players.length > 1,
          testMode: !!this.usedGod, bestCombo: this.stats.bestCombo
        });
      }
    }

    // ------------------------------------------------------------------ abilities

    useFreeze() {
      if (!this.rules.freezeAbility || this.freezeCd > 0 || this.freezeT > 0 || this.phase !== 'fight') return;
      this.freezeT = this.rules.freezeDuration;
      this.freezeCd = this.rules.freezeCooldown + this.rules.freezeDuration;
      this.sound.freeze();
      this.addText(W / 2, H / 2, 'STASIS FIELD!', '#9fe8ff');
    }

    useSmartBomb() {
      if (this.bombs <= 0 || this.phase !== 'fight') return;
      this.bombs--;
      this.novaBlast();
      this.addText(W / 2, H / 2, 'SMART BOMB!', '#ff8a3d');
    }

    novaBlast() {
      for (const e of this.eBullets) this.addPop(e.x + e.w / 2, e.y + e.h / 2, this.theme.eBullet, 10);
      this.eBullets = [];
      let maxR = -1;
      for (const a of this.aliens) if (a.alive && a.r > maxR) maxR = a.r;
      if (maxR >= 0) for (const a of this.aliens) if (a.alive && a.r === maxR) this.killAlien(a, true);
      if (this.boss) this.damageBoss(8, this.boss.x + this.boss.w / 2, this.boss.y + this.boss.h);
      this.flashT = 0.5;
      this.shake(10);
      this.sound.bomb();
    }

    // ------------------------------------------------------------------ items

    maybeDrop(x, y, force) {
      if (!this.rules.powerups) return;
      if (!force) {
        if (Math.random() > (NS.POWERUP_RATES[this.rules.powerupRate] || 0.07)) return;
        if (this.items.length >= 3) return;
      }
      const keys = Object.keys(NS.POWERUPS);
      let total = 0;
      for (const k of keys) total += NS.POWERUPS[k].weight;
      let roll = Math.random() * total;
      let type = keys[0];
      for (const k of keys) {
        roll -= NS.POWERUPS[k].weight;
        if (roll <= 0) { type = k; break; }
      }
      this.items.push({ type, x: x - 11, y, w: 22, h: 22, vy: 105, t: 0 });
    }

    updateItems(dt) {
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i];
        it.y += it.vy * dt;
        it.t += dt;
        let taken = false;
        for (const p of this.players) {
          if (p.alive && overlap(it, p)) { this.applyPower(it.type, p); taken = true; break; }
        }
        if (taken || it.y > GROUND_Y) this.items.splice(i, 1);
      }
    }

    applyPower(type, p) {
      const def = NS.POWERUPS[type];
      this.sound.powerup();
      if (type === 'bubble') p.bubble = true;
      else if (type === 'life') { this.lives = Math.min(9, this.lives + 1); this.sound.extraLife(); }
      else if (type === 'bomb') this.novaBlast();
      else this.powers[type] = def.dur;
      this.addText(p.x + p.w / 2, p.y - 14, def.label.toUpperCase(), def.color);
    }

    // ------------------------------------------------------------------ shields

    shieldLine(x, y0, y1, noCarve) {
      if (!this.shields.length) return false;
      const n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 2));
      for (let i = 0; i <= n; i++) {
        const y = y0 + (y1 - y0) * (i / n);
        for (const sh of this.shields) {
          if (x < sh.x || x >= sh.x + sh.w || y < sh.y || y >= sh.y + sh.h) continue;
          const cx = Math.floor((x - sh.x) / SHIELD_BS);
          const cy = Math.floor((y - sh.y) / SHIELD_BS);
          if (sh.cells[cy * SHIELD_COLS + cx]) {
            if (noCarve) return true;
            this.carve(sh, cx, cy);
            this.sound.shieldHit();
            return true;
          }
        }
      }
      return false;
    }

    carve(sh, cx, cy) {
      const R = 2.6;
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= SHIELD_COLS || y >= SHIELD_ROWS) continue;
          const d = Math.hypot(dx, dy);
          if (d <= R && (d < 1.2 || Math.random() < 0.7)) sh.cells[y * SHIELD_COLS + x] = 0;
        }
      }
      sh.dirty = true;
    }

    eraseRect(rect) {
      for (const sh of this.shields) {
        if (!overlap(rect, sh)) continue;
        const c0 = clamp(Math.floor((rect.x - sh.x) / SHIELD_BS), 0, SHIELD_COLS - 1);
        const c1 = clamp(Math.floor((rect.x + rect.w - sh.x) / SHIELD_BS), 0, SHIELD_COLS - 1);
        const r0 = clamp(Math.floor((rect.y - sh.y) / SHIELD_BS), 0, SHIELD_ROWS - 1);
        const r1 = clamp(Math.floor((rect.y + rect.h - sh.y) / SHIELD_BS), 0, SHIELD_ROWS - 1);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) sh.cells[r * SHIELD_COLS + c] = 0;
        sh.dirty = true;
      }
    }

    // ------------------------------------------------------------------ effects

    explode(x, y, color, count, speed) {
      if (!this.settings.particles) return;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = rand(0.2, 1) * speed;
        const life = rand(0.35, 0.9);
        this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, color, size: rand(2, 4) });
      }
      if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
    }

    addPop(x, y, color, r) { this.pops.push({ x, y, color, r, life: 0.25, max: 0.25 }); }
    addText(x, y, text, color) { this.texts.push({ x, y, text, color, life: 1.3, max: 1.3 }); }
    shake(mag) { this.shakeMag = Math.max(this.shakeMag, mag); }

    updateEffects(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 140 * dt;
        p.vx *= 0.985;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.pops.length - 1; i >= 0; i--) {
        this.pops[i].life -= dt;
        if (this.pops[i].life <= 0) this.pops.splice(i, 1);
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.y -= 30 * dt;
        t.life -= dt;
        if (t.life <= 0) this.texts.splice(i, 1);
      }
      if (this.banner) {
        this.banner.t -= dt;
        if (this.banner.t <= 0) this.banner = null;
      }
      this.shakeMag = Math.max(0, this.shakeMag - dt * 30);
      this.flashT = Math.max(0, this.flashT - dt);
      if (this.boss) this.boss.flash = Math.max(0, this.boss.flash - dt);
      for (let i = this.blasts.length - 1; i >= 0; i--) {
        this.blasts[i].life -= dt;
        if (this.blasts[i].life <= 0) this.blasts.splice(i, 1);
      }
      this.revealT = Math.max(0, (this.revealT || 0) - dt);
      for (const a of this.aliens) if (a.flash > 0) a.flash -= dt;
    }

    // ------------------------------------------------------------------ render

    render() {
      const c = this.ctx;
      const t = this.theme;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.imageSmoothingEnabled = false;
      c.globalAlpha = 1;
      c.fillStyle = t.bg;
      c.fillRect(0, 0, W, H);
      if (this.settings.starfield) this.drawStars(c);
      if (this.state === 'idle') { this.drawAttract(c); return; }

      c.save();
      if (this.shakeMag > 0 && this.settings.shake) {
        c.translate(rand(-1, 1) * this.shakeMag, rand(-1, 1) * this.shakeMag);
      }
      c.globalAlpha = 0.6;
      c.fillStyle = t.accent;
      c.fillRect(0, GROUND_Y, W, 2);
      c.globalAlpha = 1;

      for (const sh of this.shields) this.drawShield(c, sh);

      const frozen = this.freezeT > 0;
      const hidden = this.rules.alienVisibility && this.rules.alienVisibility !== 'normal';
      const alienAlpha = hidden ? clamp(this.revealT / 0.15, 0, 1) : 1;
      if (alienAlpha > 0) {
        c.globalAlpha = alienAlpha;
        for (const a of this.aliens) {
          if (!a.alive) continue;
          const col = a.flash > 0 ? '#ffffff' : (frozen ? '#bfefff' : t.aliens[NS.ALIENS[a.type].colorIdx]);
          c.drawImage(NS.getSprite(a.type, this.formation.frame, col, 3), Math.round(a.x), Math.round(a.y));
          if (a.hp > 1) this.drawArmor(c, a);
        }
        c.globalAlpha = 1;
      }
      if (this.boss) this.drawBoss(c, frozen);
      if (this.ufo) c.drawImage(NS.getSprite('ufo', this.ufo.frame, frozen ? '#bfefff' : t.ufo, 3), Math.round(this.ufo.x), Math.round(this.ufo.y));

      for (const it of this.items) this.drawItem(c, it);

      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.invuln > 0 && Math.floor(this.time * 12) % 2 === 0) continue;
        c.drawImage(NS.getSprite(p.sprite, 0, this.playerColor(p), 3), Math.round(p.x), Math.round(p.y));
        if (p.drone) {
          const ds = NS.spriteSize('drone', 3);
          c.drawImage(NS.getSprite('drone', Math.floor(this.time * 6) % 2, NS.DRONE_COLOR, 3), Math.round(p.drone.x - ds.w / 2), Math.round(p.drone.y));
        }
        if (this.powers.wing) {
          const wingCol = NS.POWERUPS.wing.color;
          const blinkOut = this.powers.wing < 2 && Math.floor(this.time * 8) % 2 === 0;
          if (!blinkOut) {
            for (const wx of this.wingPositions(p)) c.drawImage(NS.getSprite('player', 0, wingCol, 2), Math.round(wx), Math.round(p.y + 6));
          }
        }
        if (this.powers.field || this.settings.godMode) {
          const col = this.settings.godMode ? '#ffffff' : NS.POWERUPS.field.color;
          const fading = !this.settings.godMode && this.powers.field < 1.5 && Math.floor(this.time * 10) % 2 === 0;
          if (!fading) {
            c.save();
            c.strokeStyle = col;
            c.fillStyle = col;
            c.lineWidth = 3;
            c.globalAlpha = 0.18;
            c.beginPath();
            c.ellipse(p.x + p.w / 2, p.y + p.h / 2 - 2, p.w / 2 + 16, p.h / 2 + 18, 0, Math.PI, Math.PI * 2);
            c.fill();
            c.globalAlpha = 0.7 + 0.3 * Math.sin(this.time * 12);
            c.stroke();
            c.restore();
          }
        }
        if (p.bubble) {
          c.strokeStyle = NS.POWERUPS.bubble.color;
          c.globalAlpha = 0.55 + 0.3 * Math.sin(this.time * 8);
          c.lineWidth = 2;
          c.beginPath();
          c.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w / 2 + 10, p.h / 2 + 12, 0, 0, Math.PI * 2);
          c.stroke();
          c.globalAlpha = 1;
        }
      }

      for (const b of this.pBullets) {
        c.fillStyle = b.drone ? NS.DRONE_COLOR : (b.pierce ? NS.POWERUPS.pierce.color : t.pBullet);
        c.fillRect(Math.round(b.x), Math.round(b.y), b.w, b.h);
      }
      for (const e of this.eBullets) this.drawEnemyBullet(c, e);
      for (const bl of this.blasts) {
        const k = 1 - bl.life / bl.max;
        c.globalAlpha = 0.5 * (1 - k);
        c.fillStyle = '#ffb347';
        c.beginPath();
        c.arc(bl.x, bl.y, bl.r * (0.4 + 0.6 * k), 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;

      for (const p of this.particles) {
        c.globalAlpha = Math.max(0, p.life / p.max);
        c.fillStyle = p.color;
        c.fillRect(p.x, p.y, p.size, p.size);
      }
      c.globalAlpha = 1;
      for (const p of this.pops) {
        const k = 1 - p.life / p.max;
        c.globalAlpha = p.life / p.max;
        c.strokeStyle = p.color;
        c.lineWidth = 2;
        const r = 4 + p.r * k;
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          c.moveTo(p.x + Math.cos(a) * r * 0.5, p.y + Math.sin(a) * r * 0.5);
          c.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
        }
        c.stroke();
      }
      c.globalAlpha = 1;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 16px "Courier New", monospace';
      for (const tx of this.texts) {
        c.globalAlpha = Math.min(1, tx.life / 0.4);
        c.fillStyle = tx.color;
        c.fillText(tx.text, tx.x, tx.y);
      }
      c.globalAlpha = 1;
      c.restore();

      if (frozen) {
        c.fillStyle = 'rgba(120, 200, 255, 0.10)';
        c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(160, 230, 255, 0.6)';
        c.lineWidth = 4;
        c.strokeRect(2, 2, W - 4, H - 4);
      }
      if (this.flashT > 0) {
        c.fillStyle = 'rgba(255,255,255,' + (this.flashT * 0.8).toFixed(3) + ')';
        c.fillRect(0, 0, W, H);
      }
      this.drawHud(c);
      this.drawBanner(c);
    }

    drawArmor(c, a) {
      c.strokeStyle = a.hp > 2 ? '#ffd23d' : '#ffffff';
      c.lineWidth = 2;
      const x = Math.round(a.x) - 3, y = Math.round(a.y) - 3, w = a.w + 6, h = a.h + 6, k = 7;
      c.beginPath();
      c.moveTo(x, y + k); c.lineTo(x, y); c.lineTo(x + k, y);
      c.moveTo(x + w - k, y); c.lineTo(x + w, y); c.lineTo(x + w, y + k);
      c.moveTo(x, y + h - k); c.lineTo(x, y + h); c.lineTo(x + k, y + h);
      c.moveTo(x + w - k, y + h); c.lineTo(x + w, y + h); c.lineTo(x + w, y + h - k);
      c.stroke();
    }

    drawStars(c) {
      c.fillStyle = this.theme.stars;
      for (const s of this.stars) {
        c.globalAlpha = 0.25 + s.z * 0.6;
        const sz = s.z > 0.75 ? 2 : 1;
        c.fillRect(s.x, s.y, sz, sz);
      }
      c.globalAlpha = 1;
    }

    drawAttract(c) {
      const t = this.theme;
      const types = ['scout', 'drone', 'grunt'];
      const frame = Math.floor(this.time * 2) % 2;
      const cols = 9;
      const ox = W / 2 - ((cols - 1) * CELL_W + ALIEN_W) / 2 + Math.sin(this.time * 0.6) * 90;
      c.globalAlpha = 0.35;
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < cols; i++) {
          c.drawImage(NS.getSprite(types[r], frame, t.aliens[r], 3), Math.round(ox + i * CELL_W), 470 + r * 34 - 60);
        }
      }
      c.globalAlpha = 1;
    }

    drawShield(c, sh) {
      if (sh.dirty || !sh.canvas) {
        if (!sh.canvas) {
          sh.canvas = document.createElement('canvas');
          sh.canvas.width = sh.w;
          sh.canvas.height = sh.h;
        }
        const g = sh.canvas.getContext('2d');
        g.clearRect(0, 0, sh.w, sh.h);
        g.fillStyle = this.theme.shield;
        for (let r = 0; r < SHIELD_ROWS; r++) {
          for (let col = 0; col < SHIELD_COLS; col++) {
            if (sh.cells[r * SHIELD_COLS + col]) g.fillRect(col * SHIELD_BS, r * SHIELD_BS, SHIELD_BS, SHIELD_BS);
          }
        }
        sh.dirty = false;
      }
      c.drawImage(sh.canvas, Math.round(sh.x), sh.y);
    }

    drawBoss(c, frozen) {
      const b = this.boss;
      const col = b.flash > 0 ? '#ffffff' : (frozen ? '#bfefff' : this.theme.aliens[0]);
      c.drawImage(NS.getSprite('boss', b.frame, col, 4), Math.round(b.x), Math.round(b.y));
      const bw = 320, bx = W / 2 - bw / 2, by = 40;
      c.fillStyle = 'rgba(255,255,255,0.15)';
      c.fillRect(bx, by, bw, 8);
      c.fillStyle = b.hp < b.maxHp / 2 ? '#ff4d6d' : this.theme.accent;
      c.fillRect(bx, by, bw * Math.max(0, b.hp / b.maxHp), 8);
      c.fillStyle = this.theme.text;
      c.font = 'bold 11px "Courier New", monospace';
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      c.fillText('HIVE QUEEN', W / 2, by - 1);
    }

    drawItem(c, it) {
      const def = NS.POWERUPS[it.type];
      const glow = 0.6 + 0.4 * Math.sin(it.t * 10);
      c.save();
      c.globalAlpha = glow;
      c.strokeStyle = def.color;
      c.lineWidth = 2;
      c.beginPath();
      if (c.roundRect) c.roundRect(it.x, it.y, it.w, it.h, 6);
      else c.rect(it.x, it.y, it.w, it.h);
      c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = def.color;
      c.font = 'bold 15px "Courier New", monospace';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(def.letter, it.x + it.w / 2, it.y + it.h / 2 + 1);
      c.restore();
    }

    drawEnemyBullet(c, e) {
      const t = this.theme;
      if (e.kind === 'mega') {
        const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
        const blink = Math.floor(e.t * 8) % 2 === 0;
        c.fillStyle = blink ? '#ff8a3d' : '#ffe066';
        c.beginPath();
        c.arc(cx, cy, 6, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(cx, cy - 6);
        c.lineTo(cx + Math.sin(e.t * 30) * 2, cy - 11);
        c.stroke();
        return;
      }
      if (e.kind === 'orb') {
        c.fillStyle = t.accent2;
        c.beginPath();
        c.arc(e.x + e.w / 2, e.y + e.h / 2, 4 + Math.sin(e.t * 20), 0, Math.PI * 2);
        c.fill();
        return;
      }
      c.fillStyle = t.eBullet;
      c.strokeStyle = t.eBullet;
      if (e.kind === 'dart') {
        c.fillRect(e.x + 1, e.y, 2, e.h);
        c.fillRect(e.x, e.y + e.h - 4, 4, 4);
        return;
      }
      if (e.kind === 'zig') {
        const ph = Math.floor(e.t * 15) % 2 ? 1 : -1;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(e.x + 2, e.y);
        for (let i = 1; i <= 4; i++) c.lineTo(e.x + 2 + (i % 2 ? 2 : -2) * ph, e.y + i * 3);
        c.stroke();
      } else {
        c.fillRect(e.x + 1, e.y, 2, e.h);
        c.fillRect(e.x - 1, e.y + (Math.floor(e.t * 12) % 2 ? 3 : 7), 6, 2);
      }
    }

    drawHud(c) {
      const t = this.theme;
      c.textBaseline = 'top';
      c.font = 'bold 18px "Courier New", monospace';
      c.fillStyle = t.text;
      c.textAlign = 'left';
      c.fillText('SCORE ' + pad(this.score, 6), 12, 8);
      c.textAlign = 'center';
      c.fillText('HI ' + pad(Math.max(this.hiScore, this.score), 6), W / 2, 8);
      c.textAlign = 'right';
      c.fillText(this.rules.gameMode === 'campaign' ? 'WAVE ' + this.wave + '/' + CAMPAIGN_WAVES : 'WAVE ' + this.wave, W - 12, 8);
      if (this.rules.combo && this.combo.chain > 0) {
        c.font = 'bold 14px "Courier New", monospace';
        c.textAlign = 'left';
        c.fillStyle = NS.COMBO_COLORS[this.combo.mult];
        c.fillText('COMBO x' + this.combo.mult + '  (' + this.combo.chain + ' in a row)', 12, 30);
      }
      if (this.settings.godMode) {
        c.font = 'bold 12px "Courier New", monospace';
        c.textAlign = 'left';
        c.fillStyle = '#ffffff';
        c.fillText('INVULNERABLE (TEST MODE)', 12, 48);
        c.font = 'bold 18px "Courier New", monospace';
        c.textAlign = 'right';
        c.fillStyle = t.text;
      }
      if (this.settings.showFps) {
        c.font = '12px "Courier New", monospace';
        c.fillText(this.fps + ' FPS', W - 12, 28);
      }

      // Bottom strip: reserve ships, abilities, power-up timers
      const y = GROUND_Y + 6;
      const icon = NS.getSprite('player', 0, t.player, 2);
      const shown = Math.min(this.lives, 5);
      for (let i = 0; i < shown; i++) c.drawImage(icon, 12 + i * 32, y);
      c.font = 'bold 14px "Courier New", monospace';
      c.textAlign = 'left';
      c.fillStyle = t.text;
      if (this.lives > 5) c.fillText('x' + this.lives, 12 + shown * 32, y + 2);
      if (this.lives === 0) c.fillText('LAST SHIP', 12, y + 2);

      const parts = [];
      if (this.rules.smartBombs > 0) parts.push({ text: 'BOMB x' + this.bombs + ' [' + NS.keyLabel(this.settings.keys.bomb[0]) + ']', color: this.bombs ? '#ff8a3d' : t.text });
      if (this.rules.freezeAbility) {
        let ftxt, fcol;
        if (this.freezeT > 0) { ftxt = 'FROZEN ' + this.freezeT.toFixed(1) + 's'; fcol = '#9fe8ff'; }
        else if (this.freezeCd > 0) { ftxt = 'FREEZE ' + Math.ceil(this.freezeCd) + 's'; fcol = t.text; }
        else { ftxt = 'FREEZE READY [' + NS.keyLabel(this.settings.keys.freeze[0]) + ']'; fcol = '#9fe8ff'; }
        parts.push({ text: ftxt, color: fcol });
      }
      c.textAlign = 'center';
      let px = W / 2 - (parts.length - 1) * 110;
      for (const pt of parts) {
        c.fillStyle = pt.color;
        c.fillText(pt.text, px, y + 2);
        px += 220;
      }

      let rx = W - 12;
      const active = Object.keys(this.powers);
      if (this.rules.alwaysRapid && active.indexOf('rapid') === -1) active.push('rapid*');
      if (this.rules.alwaysPierce && active.indexOf('pierce') === -1) active.push('pierce*');
      for (const k of active) {
        const perm = k.endsWith('*');
        const key = perm ? k.slice(0, -1) : k;
        const def = NS.POWERUPS[key];
        rx -= 26;
        c.strokeStyle = def.color;
        c.lineWidth = 2;
        c.strokeRect(rx, y, 22, 16);
        c.fillStyle = def.color;
        c.textAlign = 'center';
        c.fillText(def.letter, rx + 11, y + 1);
        const frac = perm ? 1 : clamp(this.powers[key] / def.dur, 0, 1);
        c.fillRect(rx, y + 18, 22 * frac, 3);
        rx -= 4;
      }
    }

    drawBanner(c) {
      const b = this.banner;
      if (!b) return;
      const t = this.theme;
      c.save();
      c.globalAlpha = Math.min(1, b.t / 0.3);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 44px "Courier New", monospace';
      c.fillStyle = t.accent2;
      c.fillText(b.text, W / 2 + 3, H * 0.42 + 3);
      c.fillStyle = t.accent;
      c.fillText(b.text, W / 2, H * 0.42);
      if (b.sub) {
        c.font = 'bold 18px "Courier New", monospace';
        c.fillStyle = t.text;
        c.fillText(b.sub, W / 2, H * 0.42 + 40);
      }
      c.restore();
    }
  }

  NS.Game = Game;
  NS.GAME_W = W;
  NS.GAME_H = H;
})(window.NS);
