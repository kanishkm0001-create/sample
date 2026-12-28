(() => {
  'use strict';

  // =========================================================================
  // Configuration & Constants
  // =========================================================================
  const CONFIG = {
    VIRTUAL_WIDTH: 1280,
    VIRTUAL_HEIGHT: 720,
    MAX_DT: 0.05,
    GROUND_Y: 568,
    LEFT_BOUND: 84,
    RIGHT_BOUND: 1196,
    FILAMENTS: [
      { id: 'amber', name: 'AMBER', hex: '#f5a638' },
      { id: 'cyan', name: 'CYAN', hex: '#62d4ff' },
      { id: 'emerald', name: 'EMERALD', hex: '#6bffba' },
    ],
    COLORS: {
      topShadow: '#0e0804',
      midRock: '#1f130a',
      lowRock: '#120a05',
      amberBright: '#ffd27d',
      amber: '#f5a638',
      textPrimary: '#ffeed2',
      textMuted: 'rgba(255, 214, 150, 0.72)',
      danger: '#ff7052',
      safe: '#6bffba',
    },
  };

  const GameState = Object.freeze({
    TITLE: 'TITLE',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    VICTORY: 'VICTORY',
    GAME_OVER: 'GAME_OVER',
  });

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  // =========================================================================
  // Fossilized Amber Cavern Environment (Background, Fossils, Spores)
  // =========================================================================
  class AmberCavernEnvironment {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.spores = [];
      for (let i = 0; i < 48; i++) {
        this.spores.push({
          x: randRange(0, width),
          y: randRange(0, height),
          r: randRange(1, 2.5),
          vx: randRange(-10, 10),
          vy: randRange(-16, -4),
          alpha: randRange(0.16, 0.55),
          phase: randRange(0, Math.PI * 2),
        });
      }
    }

    update(dt, time) {
      for (const s of this.spores) {
        s.x += (s.vx + Math.sin(time * 0.8 + s.phase) * 8) * dt;
        s.y += s.vy * dt;
        if (s.y < -10) {
          s.y = this.height + 10;
          s.x = randRange(0, this.width);
        }
        if (s.x < -10) s.x = this.width + 10;
        if (s.x > this.width + 10) s.x = -10;
      }
    }

    render(ctx, time, levelNum) {
      const w = this.width;
      const h = this.height;
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.8);

      // Backdrop gradient (deeper & warmer in Level 2)
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, levelNum === 2 ? '#120804' : '#0e0804');
      bg.addColorStop(0.5, levelNum === 2 ? '#261409' : '#1f130a');
      bg.addColorStop(1, '#100804');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Central ambient amber glow
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.48, 40, w * 0.5, h * 0.5, 520);
      glow.addColorStop(0, `rgba(245, 166, 56, ${0.15 + pulse * 0.05})`);
      glow.addColorStop(0.6, 'rgba(130, 62, 12, 0.08)');
      glow.addColorStop(1, 'rgba(12, 6, 3, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Stalactite ceiling
      ctx.fillStyle = '#140c06';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      const topPts = [
        [0, 88], [120, 58], [240, 108], [380, 52], [520, 96],
        [640, 44], [780, 98], [920, 50], [1060, 104], [1180, 62], [1280, 84],
      ];
      for (const [x, y] of topPts) ctx.lineTo(x, y);
      ctx.lineTo(w, 0);
      ctx.closePath();
      ctx.fill();

      // Glowing amber veins
      ctx.save();
      ctx.strokeStyle = `rgba(245, 166, 56, ${0.18 + pulse * 0.12})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(150, 76); ctx.lineTo(188, 180); ctx.lineTo(164, 310);
      ctx.moveTo(1120, 74); ctx.lineTo(1080, 195); ctx.lineTo(1110, 340);
      ctx.stroke();
      ctx.restore();

      // Flanking amber pillars with encased fossil silhouettes
      const pillars = [
        { x: 24, y: 120, w: 50, h: 448, spiral: true },
        { x: w - 74, y: 120, w: 50, h: 448, spiral: false },
      ];
      for (const p of pillars) {
        const g = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y);
        g.addColorStop(0, 'rgba(110, 50, 8, 0.78)');
        g.addColorStop(0.5, `rgba(235, 148, 38, ${0.4 + pulse * 0.12})`);
        g.addColorStop(1, 'rgba(100, 44, 6, 0.78)');
        ctx.fillStyle = g;
        ctx.strokeStyle = 'rgba(255, 210, 125, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 14);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(58, 24, 6, 0.55)';
        ctx.lineWidth = 2;
        const fcx = p.x + p.w * 0.5;
        const fcy = p.y + p.h * 0.45;
        if (p.spiral) {
          ctx.beginPath();
          for (let a = 0; a < Math.PI * 3.8; a += 0.25) {
            const r = a * 1.3;
            const px = fcx + Math.cos(a) * r;
            const py = fcy + Math.sin(a) * r;
            if (a === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(fcx, fcy + 28); ctx.lineTo(fcx, fcy - 28);
          for (let i = -2; i <= 2; i++) {
            const fy = fcy + i * 10;
            ctx.moveTo(fcx, fy); ctx.lineTo(fcx - 11, fy - 7);
            ctx.moveTo(fcx, fy); ctx.lineTo(fcx + 11, fy - 7);
          }
          ctx.stroke();
        }
      }

      // Solid cavern floor
      const fg = ctx.createLinearGradient(0, CONFIG.GROUND_Y, 0, h);
      fg.addColorStop(0, '#331c0b');
      fg.addColorStop(0.25, '#1d0f07');
      fg.addColorStop(1, '#0c0603');
      ctx.fillStyle = fg;
      ctx.fillRect(0, CONFIG.GROUND_Y, w, h - CONFIG.GROUND_Y);
      ctx.strokeStyle = 'rgba(245, 178, 72, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, CONFIG.GROUND_Y);
      ctx.lineTo(w, CONFIG.GROUND_Y);
      ctx.stroke();

      // Floating amber dust motes
      for (const s of this.spores) {
        ctx.fillStyle = `rgba(255, 214, 128, ${s.alpha * (0.7 + 0.3 * Math.sin(time * 2 + s.phase))})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // =========================================================================
  // Player Explorer Sprite & Platformer Physics
  // =========================================================================
  class Player {
    constructor(x, y) {
      this.startX = x;
      this.startY = y;
      this.w = 32;
      this.h = 62;
      this.reset();
    }

    reset() {
      this.x = this.startX;
      this.y = this.startY;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.grounded = true;
      this.animTime = 0;
    }

    update(dt, input, platforms, conveyors) {
      const prevY = this.y;
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const accel = this.grounded ? 2300 : 1400;
      const decel = this.grounded ? 2500 : 400;
      const maxSpeed = 300;

      if (moveDir !== 0) {
        this.vx = clamp(this.vx + moveDir * accel * dt, -maxSpeed, maxSpeed);
        this.facing = moveDir;
      } else {
        const drop = decel * dt;
        this.vx = Math.abs(this.vx) <= drop ? 0 : this.vx - Math.sign(this.vx) * drop;
      }

      if (input.jumpPressed && this.grounded) {
        this.vy = -650;
        this.grounded = false;
        input.jumpPressed = false;
      }

      if (!this.grounded) this.vy += 1750 * dt;

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      let landed = false;
      const allSurfaces = [...platforms, ...conveyors];
      for (const p of allSurfaces) {
        const withinX = this.x + this.w * 0.35 >= p.x && this.x - this.w * 0.35 <= p.x + p.w;
        if (withinX && this.vy >= 0 && prevY <= p.y + 10 && this.y >= p.y && this.y <= p.y + 24) {
          this.y = p.y;
          this.vy = 0;
          this.grounded = true;
          landed = true;
          if (p.speed) {
            this.x += p.speed * p.dir * dt;
          }
          break;
        }
      }

      if (!landed && this.y >= CONFIG.GROUND_Y) {
        this.y = CONFIG.GROUND_Y;
        this.vy = 0;
        this.grounded = true;
        landed = true;
      }
      if (!landed && this.grounded && this.y < CONFIG.GROUND_Y) {
        this.grounded = false;
      }

      // Boundaries
      this.x = clamp(this.x, CONFIG.LEFT_BOUND + this.w * 0.5, CONFIG.RIGHT_BOUND - this.w * 0.5);
      this.animTime += dt * (this.grounded && Math.abs(this.vx) > 15 ? 10 : 3);
    }

    render(ctx) {
      // Ground shadow
      const shScale = clamp(1 - (CONFIG.GROUND_Y - this.y) / 260, 0.35, 1);
      ctx.fillStyle = `rgba(0,0,0,${0.48 * shScale})`;
      ctx.beginPath();
      ctx.ellipse(this.x, CONFIG.GROUND_Y + 2, 20 * shScale, 5 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.scale(this.facing, 1);

      const stride = this.grounded && Math.abs(this.vx) > 15 ? Math.sin(this.animTime) : 0;
      const bob = this.grounded ? Math.abs(stride) * -3 : -2;
      ctx.translate(0, bob);

      // Legs
      ctx.strokeStyle = '#6f4222';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, -22); ctx.lineTo(-4 - stride * 8, -2);
      ctx.moveTo(4, -22); ctx.lineTo(4 + stride * 8, -2);
      ctx.stroke();

      // Torso jacket
      ctx.fillStyle = '#a85d22';
      ctx.strokeStyle = '#ffd27d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-11, -44, 22, 24, 5);
      ctx.fill();
      ctx.stroke();

      // Helmet & headlamp visor
      ctx.fillStyle = '#5c3317';
      ctx.beginPath();
      ctx.arc(0, -52, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffdf88';
      ctx.beginPath();
      ctx.roundRect(2, -55, 8, 5, 2);
      ctx.fill();

      ctx.restore();
    }
  }

  // =========================================================================
  // Kiln Zone + Fragile Amber Core
  // =========================================================================
  class KilnZone {
    constructor(x, y, label, heatRate = 3.2) {
      this.x = x;
      this.y = y;
      this.w = 136;
      this.h = 122;
      this.label = label;
      this.heatRate = heatRate;
      this.reset();
    }

    reset() {
      this.temp = 38; // 0..100
      this.stability = 100; // 0..100
    }

    cool(amount = 28) {
      this.temp = clamp(this.temp - amount, 15, 100);
      this.stability = clamp(this.stability + 12, 0, 100);
    }

    update(dt) {
      this.temp = clamp(this.temp + this.heatRate * dt, 0, 100);
      if (this.temp > 72) {
        const excess = (this.temp - 72) / 28;
        this.stability = clamp(this.stability - (10 + excess * 18) * dt, 0, 100);
      }
      return this.stability <= 0; // returns true if core melted
    }

    render(ctx, time) {
      const cx = this.x + this.w * 0.5;
      const hot = this.temp > 72;
      const pulse = 0.5 + 0.5 * Math.sin(time * (hot ? 10 : 3));

      ctx.save();
      // Kiln stone arch
      ctx.fillStyle = '#24140b';
      ctx.strokeStyle = hot
        ? `rgba(255, 112, 82, ${0.65 + pulse * 0.35})`
        : 'rgba(245, 166, 56, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(this.x, this.y, this.w, this.h, [28, 28, 6, 6]);
      ctx.fill();
      ctx.stroke();

      // Fragile amber core inside kiln
      const coreR = 22 + pulse * 3;
      const coreGrad = ctx.createRadialGradient(cx, this.y + 68, 4, cx, this.y + 68, coreR + 18);
      coreGrad.addColorStop(0, hot ? '#ff9f80' : '#ffeaad');
      coreGrad.addColorStop(0.5, hot ? 'rgba(255, 92, 60, 0.65)' : 'rgba(245, 166, 56, 0.5)');
      coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, this.y + 68, coreR + 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = hot ? '#ff7052' : '#f5b042';
      ctx.beginPath();
      ctx.moveTo(cx, this.y + 44);
      ctx.lineTo(cx + 18, this.y + 68);
      ctx.lineTo(cx, this.y + 92);
      ctx.lineTo(cx - 18, this.y + 68);
      ctx.closePath();
      ctx.fill();

      // Label + temp & stability bars
      ctx.textAlign = 'center';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.fillText(this.label, cx, this.y - 8);

      // Temp bar
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(this.x + 12, this.y + this.h + 8, this.w - 24, 6);
      ctx.fillStyle = hot ? CONFIG.COLORS.danger : CONFIG.COLORS.amber;
      ctx.fillRect(this.x + 12, this.y + this.h + 8, (this.w - 24) * (this.temp / 100), 6);

      // Stability bar
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(this.x + 12, this.y + this.h + 18, this.w - 24, 5);
      ctx.fillStyle = this.stability < 35 ? CONFIG.COLORS.danger : CONFIG.COLORS.safe;
      ctx.fillRect(this.x + 12, this.y + this.h + 18, (this.w - 24) * (this.stability / 100), 5);

      ctx.restore();
    }
  }

  // =========================================================================
  // Pyrometer Mechanism (2-node in Level 1, 3-node in Level 2)
  // =========================================================================
  class Pyrometer {
    constructor(cx, cy, targetIndices) {
      this.cx = cx;
      this.cy = cy;
      this.target = targetIndices; // e.g. [0, 1] or [0, 1, 2]
      this.nodes = targetIndices.map((_, i) => (i + 1) % CONFIG.FILAMENTS.length);
      this.nodeRadius = 22;
      this.nodeSpacing = 74;
      this.btn = { x: cx - 70, y: cy + 44, w: 140, h: 30 };
      this.feedbackTimer = 0;
      this.feedbackText = '';
      this.feedbackColor = CONFIG.COLORS.safe;
    }

    reset() {
      this.nodes = this.target.map((_, i) => (i + 1) % CONFIG.FILAMENTS.length);
      this.feedbackTimer = 0;
    }

    getNodePos(i) {
      const totalW = (this.nodes.length - 1) * this.nodeSpacing;
      return {
        x: this.cx - totalW * 0.5 + i * this.nodeSpacing,
        y: this.cy,
      };
    }

    isMatched() {
      return this.nodes.every((c, i) => c === this.target[i]);
    }

    handleClick(px, py) {
      // Check filament nodes
      for (let i = 0; i < this.nodes.length; i++) {
        const pos = this.getNodePos(i);
        if (Math.hypot(px - pos.x, py - pos.y) <= this.nodeRadius + 6) {
          this.nodes[i] = (this.nodes[i] + 1) % CONFIG.FILAMENTS.length;
          return { type: 'cycle' };
        }
      }
      // Check ACTIVATE button
      const b = this.btn;
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        return { type: 'activate' };
      }
      return null;
    }

    flash(text, color) {
      this.feedbackText = text;
      this.feedbackColor = color;
      this.feedbackTimer = 1.2;
    }

    update(dt) {
      if (this.feedbackTimer > 0) this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
    }

    render(ctx) {
      const matched = this.isMatched();
      ctx.save();

      // Panel backing
      const pw = this.nodes.length * this.nodeSpacing + 76;
      ctx.fillStyle = 'rgba(20, 12, 7, 0.85)';
      ctx.strokeStyle = matched ? 'rgba(107, 255, 186, 0.8)' : 'rgba(245, 166, 56, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(this.cx - pw * 0.5, this.cy - 68, pw, 156, 12);
      ctx.fill();
      ctx.stroke();

      // Target sequence hint
      ctx.textAlign = 'center';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      const targetLabel = this.target.map((idx) => CONFIG.FILAMENTS[idx].name).join(' · ');
      ctx.fillText(`TARGET: ${targetLabel}`, this.cx, this.cy - 46);

      // Nodes
      for (let i = 0; i < this.nodes.length; i++) {
        const pos = this.getNodePos(i);
        const fil = CONFIG.FILAMENTS[this.nodes[i]];
        const ok = this.nodes[i] === this.target[i];

        ctx.fillStyle = fil.hex;
        ctx.strokeStyle = ok ? '#ffffff' : 'rgba(255, 220, 170, 0.45)';
        ctx.lineWidth = ok ? 3 : 1.5;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, this.nodeRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#1b0e06';
        ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillText(fil.name.slice(0, 3), pos.x, pos.y + 3);
      }

      // Activate button
      const b = this.btn;
      ctx.fillStyle = matched ? '#245842' : '#3a2212';
      ctx.strokeStyle = matched ? '#6bffba' : 'rgba(245, 166, 56, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = matched ? '#d8ffee' : '#ffd8a0';
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(matched ? 'ACTIVATE [E]' : 'MATCH NODES', this.cx, b.y + 19);

      if (this.feedbackTimer > 0) {
        ctx.fillStyle = this.feedbackColor;
        ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillText(this.feedbackText, this.cx, this.cy + 104);
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // Hardening Resin Drip Hazard (Active in Level 2)
  // =========================================================================
  class ResinDrip {
    constructor(x) {
      this.x = x;
      this.y = 86;
      this.vy = 260;
      this.state = 'falling'; // 'falling' | 'hardened' | 'done'
      this.hardenTimer = 0;
    }

    update(dt) {
      if (this.state === 'falling') {
        this.y += this.vy * dt;
        if (this.y >= CONFIG.GROUND_Y - 6) {
          this.y = CONFIG.GROUND_Y - 6;
          this.state = 'hardened';
          this.hardenTimer = 3.2;
        }
      } else if (this.state === 'hardened') {
        this.hardenTimer -= dt;
        if (this.hardenTimer <= 0) this.state = 'done';
      }
    }

    hitsPlayer(player) {
      if (this.state === 'done') return false;
      const dx = Math.abs(player.x - this.x);
      if (this.state === 'falling') {
        return dx < 18 && this.y >= player.y - player.h && this.y <= player.y;
      }
      return dx < 22 && player.y >= CONFIG.GROUND_Y - 12;
    }

    render(ctx) {
      if (this.state === 'done') return;
      ctx.save();
      if (this.state === 'falling') {
        ctx.fillStyle = '#ffbe4a';
        ctx.beginPath();
        ctx.ellipse(this.x, this.y, 6, 11, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const a = clamp(this.hardenTimer / 3.2, 0.25, 1);
        ctx.fillStyle = `rgba(210, 108, 22, ${a})`;
        ctx.strokeStyle = `rgba(255, 198, 92, ${a})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(this.x, CONFIG.GROUND_Y - 3, 20, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // =========================================================================
  // Main Game Controller
  // =========================================================================
  class AmberDepthsGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = CONFIG.VIRTUAL_WIDTH;
      this.height = CONFIG.VIRTUAL_HEIGHT;

      this.state = GameState.TITLE;
      this.level = 1;
      this.elapsedTime = 0;
      this.lastTimestamp = 0;
      this.activations = 0;
      this.targetActivations = 3;
      this.dripTimer = 0;
      this.loseReason = '';
      this.reversalBanner = 0;

      this.env = new AmberCavernEnvironment(this.width, this.height);
      this.player = new Player(180, CONFIG.GROUND_Y);
      this.input = { left: false, right: false, jumpPressed: false };

      this.loadLevel(1);

      this.handleResize = this.handleResize.bind(this);
      this.handleKeyDown = this.handleKeyDown.bind(this);
      this.handleKeyUp = this.handleKeyUp.bind(this);
      this.handlePointerDown = this.handlePointerDown.bind(this);
      this.loop = this.loop.bind(this);

      this.handleResize();
      window.addEventListener('resize', this.handleResize);
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      this.canvas.addEventListener('pointerdown', this.handlePointerDown);
      this.lastTimestamp = performance.now();
      requestAnimationFrame(this.loop);
    }

    loadLevel(num) {
      this.level = num;
      this.activations = 0;
      this.loseReason = '';
      this.reversalBanner = 0;
      this.dripTimer = 2.0;
      this.drips = [];
      this.player.reset();

      if (num === 1) {
        this.targetActivations = 3;
        this.platforms = [
          { x: 260, y: 458, w: 180, h: 16 },
          { x: 840, y: 458, w: 180, h: 16 },
        ];
        this.conveyors = [];
        this.kilns = [new KilnZone(572, 412, 'KILN ALPHA', 3.0)];
        this.pyrometer = new Pyrometer(640, 210, [0, 1]); // 2-node: AMBER · CYAN
      } else {
        this.targetActivations = 6;
        this.platforms = [
          { x: 160, y: 472, w: 130, h: 16 },
          { x: 990, y: 472, w: 130, h: 16 },
        ];
        this.conveyors = [
          { x: 310, y: 422, w: 210, h: 16, speed: 95, dir: 1 },
          { x: 760, y: 422, w: 210, h: 16, speed: 95, dir: -1 },
        ];
        this.kilns = [
          new KilnZone(140, 412, 'KILN WEST', 3.8),
          new KilnZone(1004, 412, 'KILN EAST', 4.1),
        ];
        this.pyrometer = new Pyrometer(640, 200, [0, 1, 2]); // 3-node: AMBER · CYAN · EMERALD
      }
    }

    tryActivatePyrometer() {
      if (this.pyrometer.isMatched()) {
        this.activations += 1;
        for (const k of this.kilns) k.cool(28);
        this.pyrometer.flash('MATCHED! KILN COOLED', CONFIG.COLORS.safe);

        // Every 3rd activation reverses conveyors in Level 2
        if (this.conveyors.length > 0 && this.activations % 3 === 0) {
          for (const c of this.conveyors) c.dir *= -1;
          this.reversalBanner = 2.0;
        }

        // Scramble nodes slightly for the next cycle
        this.pyrometer.nodes = this.pyrometer.target.map(
          (val, idx) => (val + 1 + ((this.activations + idx) % 2)) % CONFIG.FILAMENTS.length
        );

        if (this.activations >= this.targetActivations) {
          this.state = this.level === 1 ? GameState.LEVEL_COMPLETE : GameState.VICTORY;
        }
      } else {
        this.pyrometer.flash('INVALID COMBINATION', CONFIG.COLORS.danger);
      }
    }

    handleResize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    getCanvasPoint(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * this.width,
        y: ((e.clientY - rect.top) / rect.height) * this.height,
      };
    }

    handlePointerDown(e) {
      const pt = this.getCanvasPoint(e);
      if (this.state === GameState.TITLE) {
        this.state = GameState.PLAYING;
        return;
      }
      if (this.state === GameState.LEVEL_COMPLETE) {
        this.loadLevel(2);
        this.state = GameState.PLAYING;
        return;
      }
      if (this.state === GameState.VICTORY) {
        this.loadLevel(1);
        this.state = GameState.PLAYING;
        return;
      }
      if (this.state === GameState.GAME_OVER) {
        this.loadLevel(this.level);
        this.state = GameState.PLAYING;
        return;
      }
      if (this.state === GameState.PAUSED) {
        this.state = GameState.PLAYING;
        return;
      }

      const action = this.pyrometer.handleClick(pt.x, pt.y);
      if (action && action.type === 'activate') {
        this.tryActivatePyrometer();
      }
    }

    handleKeyDown(e) {
      const key = e.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') this.input.left = true;
      else if (key === 'arrowright' || key === 'd') this.input.right = true;
      else if (key === 'arrowup' || key === 'w') {
        if (this.state === GameState.PLAYING && !e.repeat) this.input.jumpPressed = true;
      } else if (key === ' ') {
        e.preventDefault();
        if (this.state === GameState.TITLE) this.state = GameState.PLAYING;
        else if (this.state === GameState.LEVEL_COMPLETE) {
          this.loadLevel(2);
          this.state = GameState.PLAYING;
        } else if (this.state === GameState.VICTORY) {
          this.loadLevel(1);
          this.state = GameState.PLAYING;
        } else if (this.state === GameState.GAME_OVER) {
          this.loadLevel(this.level);
          this.state = GameState.PLAYING;
        } else if (this.state === GameState.PLAYING && !e.repeat) {
          this.input.jumpPressed = true;
        }
      } else if (key === 'e' || key === 'enter') {
        if (this.state === GameState.PLAYING) this.tryActivatePyrometer();
        else if (this.state === GameState.TITLE) this.state = GameState.PLAYING;
        else if (this.state === GameState.LEVEL_COMPLETE) {
          this.loadLevel(2);
          this.state = GameState.PLAYING;
        } else if (this.state === GameState.VICTORY) {
          this.loadLevel(1);
          this.state = GameState.PLAYING;
        } else if (this.state === GameState.GAME_OVER) {
          this.loadLevel(this.level);
          this.state = GameState.PLAYING;
        }
      } else if (key === 'p' || key === 'escape') {
        if (this.state === GameState.PLAYING) this.state = GameState.PAUSED;
        else if (this.state === GameState.PAUSED) this.state = GameState.PLAYING;
      } else if (key === 'r') {
        this.loadLevel(this.level);
        this.state = GameState.PLAYING;
      }
    }

    handleKeyUp(e) {
      const key = e.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') this.input.left = false;
      else if (key === 'arrowright' || key === 'd') this.input.right = false;
      else if (key === 'arrowup' || key === 'w' || key === ' ') this.input.jumpPressed = false;
    }

    update(dt) {
      if (this.state === GameState.PAUSED) return;
      this.elapsedTime += dt;
      this.env.update(dt, this.elapsedTime);

      if (this.state !== GameState.PLAYING) return;

      this.pyrometer.update(dt);
      this.player.update(dt, this.input, this.platforms, this.conveyors);

      if (this.reversalBanner > 0) this.reversalBanner = Math.max(0, this.reversalBanner - dt);

      // Update kilns & check for melted core
      for (const k of this.kilns) {
        if (k.update(dt)) {
          this.loseReason = `${k.label} AMBER CORE MELTED`;
          this.state = GameState.GAME_OVER;
          return;
        }
      }

      // Level 2 hardening resin drips
      if (this.level === 2) {
        this.dripTimer -= dt;
        if (this.dripTimer <= 0) {
          this.drips.push(new ResinDrip(randRange(260, 1020)));
          this.dripTimer = randRange(2.4, 3.6);
        }
        for (let i = this.drips.length - 1; i >= 0; i--) {
          const d = this.drips[i];
          d.update(dt);
          if (d.hitsPlayer(this.player)) {
            this.loseReason = 'TRAPPED IN HARDENED RESIN';
            this.state = GameState.GAME_OVER;
            return;
          }
          if (d.state === 'done') this.drips.splice(i, 1);
        }
      }
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const cx = w * 0.5;

      this.env.render(ctx, this.elapsedTime, this.level);

      // Platforms
      for (const p of this.platforms) {
        ctx.fillStyle = '#3b200d';
        ctx.strokeStyle = 'rgba(245, 178, 72, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 4);
        ctx.fill();
        ctx.stroke();
      }

      // Conveyors
      for (const c of this.conveyors) {
        ctx.fillStyle = '#261c16';
        ctx.strokeStyle = '#ffd27d';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(c.x, c.y, c.w, c.h, 4);
        ctx.fill();
        ctx.stroke();

        // Moving chevron indicator
        const step = 28;
        const offset = ((this.elapsedTime * 55 * c.dir) % step + step) % step;
        ctx.fillStyle = 'rgba(255, 210, 125, 0.72)';
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.textAlign = 'center';
        for (let x = c.x + offset; x < c.x + c.w - 8; x += step) {
          ctx.fillText(c.dir > 0 ? '›' : '‹', x, c.y + 12);
        }
      }

      // Kilns & Fragile Cores
      for (const k of this.kilns) k.render(ctx, this.elapsedTime);

      // Pyrometer
      this.pyrometer.render(ctx);

      // Resin Drips
      for (const d of this.drips) d.render(ctx);

      // Player
      this.player.render(ctx);

      // HUD
      this.renderHUD(ctx, w, h);

      // Overlays
      if (this.state === GameState.TITLE) this.renderOverlay(ctx, 'AMBER DEPTHS', 'FOSSILIZED CAVERN ADVENTURE · MATCH FILAMENTS TO COOL CORES', 'PRESS [SPACE] / [ENTER] OR CLICK TO START');
      else if (this.state === GameState.PAUSED) this.renderOverlay(ctx, 'PAUSED', 'REGULATE KILN CORES BEFORE THEY MELT', 'PRESS [P] / [ESC] / [SPACE] TO RESUME');
      else if (this.state === GameState.LEVEL_COMPLETE) this.renderOverlay(ctx, 'LEVEL 1 COMPLETE', 'CORE STABILIZED · CONVEYORS & RESIN DRIPS AHEAD', 'PRESS [SPACE] / [ENTER] OR CLICK FOR LEVEL 2');
      else if (this.state === GameState.VICTORY) this.renderOverlay(ctx, 'CAVERN STABILIZED — VICTORY!', 'ALL AMBER CORES SAVED', 'PRESS [SPACE] / [ENTER] OR CLICK TO PLAY AGAIN');
      else if (this.state === GameState.GAME_OVER) this.renderOverlay(ctx, 'FAILURE', this.loseReason, 'PRESS [SPACE] / [R] OR CLICK TO RESTART');
    }

    renderHUD(ctx, w, h) {
      ctx.save();
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textBaseline = 'top';

      ctx.textAlign = 'left';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.fillText(`LEVEL ${this.level} // DEPTH ${this.level === 1 ? '120M' : '260M'}`, 24, 18);
      ctx.fillStyle = CONFIG.COLORS.amberBright;
      ctx.fillText(`ACTIVATIONS: ${this.activations} / ${this.targetActivations}`, 24, 36);

      ctx.textAlign = 'right';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      if (this.conveyors.length > 0) {
        const rem = 3 - (this.activations % 3);
        ctx.fillText(`NEXT REVERSAL IN: ${rem}  |  DIR: ${this.conveyors[0].dir > 0 ? '→' : '←'}`, w - 24, 18);
      } else {
        ctx.fillText('CONVEYORS: OFFLINE  |  DRIPS: OFFLINE', w - 24, 18);
      }
      ctx.fillStyle = CONFIG.COLORS.amberBright;
      ctx.fillText(`[A/D] MOVE · [W/SPACE] JUMP · CLICK NODES · [E] ACTIVATE · [R] RESTART`, w - 24, h - 24);

      if (this.reversalBanner > 0) {
        ctx.textAlign = 'center';
        ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = CONFIG.COLORS.amberBright;
        ctx.fillText('CONVEYORS REVERSED!', w * 0.5, 92);
      }
      ctx.restore();
    }

    renderOverlay(ctx, title, subtitle, prompt) {
      const cx = this.width * 0.5;
      const cy = this.height * 0.5;
      ctx.save();
      ctx.fillStyle = 'rgba(10, 5, 2, 0.72)';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.textAlign = 'center';
      ctx.font = '700 40px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textPrimary;
      ctx.shadowColor = 'rgba(245, 166, 56, 0.45)';
      ctx.shadowBlur = 18;
      ctx.fillText(title, cx, cy - 28);
      ctx.shadowBlur = 0;

      ctx.font = '14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.amberBright;
      ctx.fillText(subtitle, cx, cy + 12);

      ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.fillText(prompt, cx, cy + 48);
      ctx.restore();
    }

    loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = clamp(rawDt, 0, CONFIG.MAX_DT);
      this.update(dt);
      this.render();
      requestAnimationFrame(this.loop);
    }
  }

  const canvas = document.getElementById('gameCanvas');
  if (canvas) {
    window.__AMBER_DEPTHS__ = new AmberDepthsGame(canvas);
  }
})();
