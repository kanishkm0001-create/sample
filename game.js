(() => {
  'use strict';

  // =========================================================================
  // Configuration & Constants
  // =========================================================================
  const CONFIG = {
    VIRTUAL_WIDTH: 1280,
    VIRTUAL_HEIGHT: 720,
    MAX_DT: 0.05,
    BPM: 84, // Default base BPM
    MIN_BPM: 48, // Slowest cadence (weight at outer tip)
    MAX_BPM: 144, // Fastest cadence (weight near pivot)
    FROST_COUNT: 72,
    MIST_COUNT: 18,
    COLORS: {
      voidTop: '#030810',
      vaultMid: '#071422',
      vaultLow: '#040b14',
      cyan: '#68d8ff',
      cyanBright: '#c9f3ff',
      cyanDim: 'rgba(104, 216, 255, 0.22)',
      steelDark: '#0b1826',
      steelMid: '#12263a',
      steelEdge: 'rgba(130, 218, 255, 0.16)',
      amberWarn: '#ffb86b',
      textPrimary: '#e4f7ff',
      textMuted: 'rgba(182, 226, 245, 0.62)',
    },
    PLAYER: {
      GROUND_Y: 548,
      LEFT_BOUND: 196,
      RIGHT_BOUND: 1084,
      MAX_SPEED: 310,
      GROUND_ACCEL: 2400,
      GROUND_DECEL: 2600,
      AIR_ACCEL: 1500,
      AIR_DECEL: 450,
      GRAVITY: 1850,
      JUMP_VELOCITY: -690,
      WIDTH: 34,
      HEIGHT: 68,
    },
  };

  const GameState = Object.freeze({
    TITLE: 'TITLE',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    GAME_OVER: 'GAME_OVER',
  });

  // =========================================================================
  // Utility Helpers
  // =========================================================================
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
  // Ambient Particles (Frost Crystals & Rising Cryo Mist)
  // =========================================================================
  class FrostField {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.flakes = [];
      this.mists = [];
      this.init();
    }

    init() {
      this.flakes.length = 0;
      for (let i = 0; i < CONFIG.FROST_COUNT; i++) {
        this.flakes.push(this.createFlake(true));
      }

      this.mists.length = 0;
      for (let i = 0; i < CONFIG.MIST_COUNT; i++) {
        this.mists.push(this.createMist(true));
      }
    }

    createFlake(randomY = false) {
      const depth = randRange(0.25, 1.0);
      return {
        x: randRange(0, this.width),
        y: randomY ? randRange(0, this.height) : -10,
        r: lerp(0.9, 2.5, depth),
        vx: randRange(-14, 14) * depth,
        vy: lerp(14, 42, depth),
        alpha: lerp(0.12, 0.55, depth),
        twinklePhase: randRange(0, Math.PI * 2),
        twinkleSpeed: randRange(1.2, 3.2),
      };
    }

    createMist(randomY = false) {
      return {
        x: randRange(60, this.width - 60),
        y: randomY ? randRange(this.height * 0.58, this.height * 0.98) : this.height + 60,
        radius: randRange(90, 210),
        vx: randRange(-18, 18),
        vy: randRange(-10, -22),
        alpha: randRange(0.025, 0.06),
        life: randRange(0, 1),
      };
    }

    update(dt, time, intensity = 1) {
      for (const f of this.flakes) {
        f.x += (f.vx + Math.sin(time * 0.7 + f.twinklePhase) * 8) * dt * intensity;
        f.y += f.vy * dt * intensity;
        if (f.y > this.height + 12) {
          Object.assign(f, this.createFlake(false));
        }
        if (f.x < -12) f.x = this.width + 12;
        if (f.x > this.width + 12) f.x = -12;
      }

      for (const m of this.mists) {
        m.x += m.vx * dt * intensity;
        m.y += m.vy * dt * intensity;
        m.life += dt * 0.08 * intensity;
        if (m.y < this.height * 0.45 || m.life > 1) {
          Object.assign(m, this.createMist(false));
          m.life = 0;
        }
      }
    }

    renderMist(ctx) {
      for (const m of this.mists) {
        const fade = Math.sin(m.life * Math.PI);
        const a = m.alpha * fade;
        if (a <= 0.001) continue;
        const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.radius);
        grad.addColorStop(0, `rgba(125, 225, 255, ${a})`);
        grad.addColorStop(0.55, `rgba(70, 165, 220, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(20, 60, 100, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderFlakes(ctx, time) {
      for (const f of this.flakes) {
        const twinkle = 0.72 + 0.28 * Math.sin(time * f.twinkleSpeed + f.twinklePhase);
        ctx.fillStyle = `rgba(205, 244, 255, ${f.alpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // =========================================================================
  // Cryogenic Vault Environment Renderer
  // =========================================================================
  class CryoVaultEnvironment {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.frost = new FrostField(width, height);
    }

    update(dt, time, state) {
      const motionScale = state === GameState.PAUSED ? 0.12 : state === GameState.PLAYING ? 1.15 : 0.8;
      this.frost.update(dt, time, motionScale);
    }

    render(ctx, time, pulse) {
      const w = this.width;
      const h = this.height;
      const cx = w * 0.5;
      const cy = h * 0.48;

      // 1. Deep chamber backdrop gradient
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, CONFIG.COLORS.voidTop);
      bg.addColorStop(0.46, CONFIG.COLORS.vaultMid);
      bg.addColorStop(0.76, '#06111c');
      bg.addColorStop(1, CONFIG.COLORS.vaultLow);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 2. Central atmospheric core glow driven by ambient cryo pulse
      const coreGlow = ctx.createRadialGradient(cx, cy - 20, 40, cx, cy, 460 + pulse * 45);
      coreGlow.addColorStop(0, `rgba(92, 214, 255, ${0.13 + pulse * 0.09})`);
      coreGlow.addColorStop(0.45, `rgba(34, 118, 178, ${0.06 + pulse * 0.04})`);
      coreGlow.addColorStop(1, 'rgba(3, 8, 16, 0)');
      ctx.fillStyle = coreGlow;
      ctx.fillRect(0, 0, w, h);

      // 3. Overhead frosted light shafts
      this.renderLightShafts(ctx, cx, h, pulse);

      // 4. Distant vault bulkhead ribs
      this.renderBulkhead(ctx, w, h, cx, pulse);

      // 5. Flanking cryo-stasis pillars
      this.renderPillars(ctx, w, h, pulse);

      // 6. Perspective cryogenic floor grid
      this.renderFloor(ctx, w, h, cx, pulse);

      // 7. Ambient rising mist & falling frost crystals
      this.frost.renderMist(ctx);
      this.frost.renderFlakes(ctx, time);

      // 8. Central cryo chamber dais & metronome anchor ring
      this.renderCentralDais(ctx, cx, h * 0.68, pulse);

      // 9. Subtle vignette framing
      const vig = ctx.createRadialGradient(cx, h * 0.5, w * 0.28, cx, h * 0.5, w * 0.68);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(1, 4, 8, 0.72)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    renderLightShafts(ctx, cx, h, pulse) {
      ctx.save();
      const alpha = 0.045 + pulse * 0.025;
      const shafts = [
        { topW: 120, botW: 420, offset: 0, mult: 1.0 },
        { topW: 60, botW: 210, offset: -290, mult: 0.55 },
        { topW: 60, botW: 210, offset: 290, mult: 0.55 },
      ];
      for (const s of shafts) {
        const g = ctx.createLinearGradient(0, 0, 0, h * 0.78);
        g.addColorStop(0, `rgba(145, 232, 255, ${alpha * s.mult})`);
        g.addColorStop(0.7, `rgba(72, 175, 230, ${alpha * 0.25 * s.mult})`);
        g.addColorStop(1, 'rgba(72, 175, 230, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx + s.offset - s.topW * 0.5, 0);
        ctx.lineTo(cx + s.offset + s.topW * 0.5, 0);
        ctx.lineTo(cx + s.offset + s.botW * 0.5, h * 0.78);
        ctx.lineTo(cx + s.offset - s.botW * 0.5, h * 0.78);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    renderBulkhead(ctx, w, h, cx, pulse) {
      ctx.save();
      const horizonY = h * 0.56;

      // Arched rear vault door silhouette
      ctx.strokeStyle = `rgba(104, 216, 255, ${0.12 + pulse * 0.06})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, horizonY - 60, 290, Math.PI, 0, false);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(104, 216, 255, 0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, horizonY - 60, 325, Math.PI, 0, false);
      ctx.stroke();

      // Overhead ceiling cooling conduits
      ctx.strokeStyle = 'rgba(16, 38, 58, 0.9)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(0, 48);
      ctx.lineTo(w, 48);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(104, 216, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 55);
      ctx.lineTo(w, 55);
      ctx.stroke();

      // Horizontal bulkhead structural seams
      ctx.strokeStyle = 'rgba(120, 200, 240, 0.06)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        const y = horizonY - i * 95;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    renderPillars(ctx, w, h, pulse) {
      const pillars = [
        { x: 110, width: 74, glowSide: 1 },
        { x: 255, width: 42, glowSide: 1 },
        { x: w - 297, width: 42, glowSide: -1 },
        { x: w - 184, width: 74, glowSide: -1 },
      ];

      ctx.save();
      for (const p of pillars) {
        const grad = ctx.createLinearGradient(p.x, 0, p.x + p.width, 0);
        if (p.glowSide === 1) {
          grad.addColorStop(0, '#07111b');
          grad.addColorStop(0.75, '#0d2033');
          grad.addColorStop(1, '#14314a');
        } else {
          grad.addColorStop(0, '#14314a');
          grad.addColorStop(0.25, '#0d2033');
          grad.addColorStop(1, '#07111b');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, 56, p.width, h * 0.62);

        // Cryo indicator strip on inner edge
        const stripX = p.glowSide === 1 ? p.x + p.width - 5 : p.x + 2;
        const stripAlpha = 0.28 + pulse * 0.32;
        ctx.fillStyle = `rgba(104, 216, 255, ${stripAlpha})`;
        ctx.fillRect(stripX, 128, 3, h * 0.42);

        // Pillar base cap
        ctx.fillStyle = '#0a1826';
        ctx.fillRect(p.x - 6, h * 0.64, p.width + 12, 18);
        ctx.strokeStyle = 'rgba(104, 216, 255, 0.14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x - 6, h * 0.64, p.width + 12, 18);
      }
      ctx.restore();
    }

    renderFloor(ctx, w, h, cx, pulse) {
      const horizonY = h * 0.56;
      ctx.save();

      // Floor plane gradient
      const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      floorGrad.addColorStop(0, '#050d17');
      floorGrad.addColorStop(0.35, '#071523');
      floorGrad.addColorStop(1, '#030810');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Horizon seam
      ctx.strokeStyle = `rgba(110, 218, 255, ${0.2 + pulse * 0.14})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      ctx.stroke();

      // Perspective radiating lines
      ctx.strokeStyle = 'rgba(92, 198, 255, 0.08)';
      ctx.lineWidth = 1;
      const rays = 12;
      for (let i = -rays; i <= rays; i++) {
        const bottomX = cx + i * 110;
        const topX = cx + i * 24;
        ctx.beginPath();
        ctx.moveTo(topX, horizonY);
        ctx.lineTo(bottomX, h);
        ctx.stroke();
      }

      // Perspective horizontal depth lines
      for (let i = 1; i <= 7; i++) {
        const t = i / 7;
        const y = horizonY + t * t * (h - horizonY);
        ctx.strokeStyle = `rgba(92, 198, 255, ${0.04 + t * 0.07})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    renderCentralDais(ctx, cx, cy, pulse) {
      ctx.save();
      // Outer metallic platform ellipse
      ctx.fillStyle = '#081726';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 250, 44, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(112, 220, 255, ${0.2 + pulse * 0.25})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 10, 232, 38, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Inner cryo vent glow ring
      ctx.strokeStyle = `rgba(155, 240, 255, ${0.14 + pulse * 0.34})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 10, 150, 24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // Frost-Valve Metronome Core (Sliding Pendulum Weight)
  // =========================================================================
  class MetronomeCore {
    constructor(cx, cy, label = 'VALVE', scale = 1) {
      this.cx = cx;
      this.cy = cy;
      this.label = label;
      this.scale = scale;
      this.pivotY = cy + 18 * scale;
      this.armMinLen = 36 * scale;
      this.armMaxLen = 114 * scale;
      this.armTotalLen = 126 * scale;

      // 0 = closest to pivot (fast, MAX_BPM), 1 = outer tip (slow, MIN_BPM)
      this.weightPos = 0.72;
      this.syncMin = 0.30; // Target sync zone (approx 102 - 115 BPM)
      this.syncMax = 0.44;
      this.beatPhase = 0;
      this.beatPulse = 0;
      this.lastBeatIndex = -1;
      this.swingAngle = 0;
      this.isDragging = false;
      this.isHovered = false;
      this.lockTimer = 0;
      this.weightX = cx;
      this.weightY = this.pivotY - this.getWeightRadius();
    }

    reset() {
      this.weightPos = 0.72;
      this.beatPhase = 0;
      this.beatPulse = 0;
      this.lastBeatIndex = -1;
      this.isDragging = false;
      this.isHovered = false;
      this.lockTimer = 0;
    }

    isLocked() {
      return this.lockTimer > 0;
    }

    lock(duration = 3.0) {
      this.lockTimer = Math.max(this.lockTimer, duration);
      this.isDragging = false;
    }

    step(dt) {
      if (this.lockTimer > 0) {
        this.lockTimer = Math.max(0, this.lockTimer - dt);
      }
      const beatsPerSec = this.getBPM() / 60;
      this.beatPhase += dt * beatsPerSec;
      const idx = Math.floor(this.beatPhase);
      let ticked = false;
      if (idx > this.lastBeatIndex) {
        this.lastBeatIndex = idx;
        this.beatPulse = 1;
        ticked = true;
      }
      this.beatPulse *= Math.exp(-5.8 * dt);
      return ticked;
    }

    isSynced() {
      return this.weightPos >= this.syncMin && this.weightPos <= this.syncMax;
    }

    getBPM() {
      return lerp(CONFIG.MAX_BPM, CONFIG.MIN_BPM, this.weightPos);
    }

    getWeightRadius() {
      return lerp(this.armMinLen, this.armMaxLen, this.weightPos);
    }

    getWeightWorldPos(swingAngle = this.swingAngle) {
      const r = this.getWeightRadius();
      return {
        x: this.cx + Math.sin(swingAngle) * r,
        y: this.pivotY - Math.cos(swingAngle) * r,
      };
    }

    hitTestWeight(px, py, threshold = 28) {
      const dx = px - this.weightX;
      const dy = py - this.weightY;
      return dx * dx + dy * dy <= threshold * threshold;
    }

    setWeightFromPointer(px, py) {
      if (this.isLocked()) return;
      const dx = px - this.cx;
      const dy = this.pivotY - py;
      const dist = Math.hypot(dx, dy);
      const t = (dist - this.armMinLen) / (this.armMaxLen - this.armMinLen);
      this.weightPos = clamp(t, 0, 1);
    }

    nudgeWeight(delta) {
      if (this.isLocked()) return;
      this.weightPos = clamp(this.weightPos + delta, 0, 1);
    }

    render(ctx, beatPhase, pulse, state) {
      const cx = this.cx;
      const cy = this.cy;
      const pivotY = this.pivotY;
      const bpm = Math.round(this.getBPM());

      // Swing angle tracks beatPhase continuously
      this.swingAngle = Math.sin(beatPhase * Math.PI) * 0.72;
      const sinA = Math.sin(this.swingAngle);
      const cosA = Math.cos(this.swingAngle);

      const tipX = cx + sinA * this.armTotalLen;
      const tipY = pivotY - cosA * this.armTotalLen;
      const weight = this.getWeightWorldPos(this.swingAngle);
      this.weightX = weight.x;
      this.weightY = weight.y;

      ctx.save();
      const baseR = 118 * this.scale;
      const ringAlpha = state === GameState.PAUSED ? 0.25 : 0.4 + pulse * 0.44;

      // Outer faint guide ring
      ctx.strokeStyle = 'rgba(110, 218, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR + 28 * this.scale, 0, Math.PI * 2);
      ctx.stroke();

      // Main pulsing cryo ring
      ctx.strokeStyle = `rgba(128, 228, 255, ${ringAlpha})`;
      ctx.lineWidth = 2.5 + pulse * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR + pulse * 8 * this.scale, 0, Math.PI * 2);
      ctx.stroke();

      // 4 cardinal calibration ticks
      ctx.strokeStyle = `rgba(195, 244, 255, ${0.4 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const inner = baseR + 18 * this.scale;
        const outer = baseR + 34 * this.scale;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.stroke();
      }

      // Sweeping pendulum rail
      ctx.strokeStyle = `rgba(155, 228, 255, ${0.38 + pulse * 0.28})`;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Inner rail slot
      ctx.strokeStyle = 'rgba(6, 18, 30, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + sinA * this.armMinLen, pivotY - cosA * this.armMinLen);
      ctx.lineTo(cx + sinA * this.armMaxLen, pivotY - cosA * this.armMaxLen);
      ctx.stroke();

      // Target sync band highlighted directly along the pendulum rail
      const synced = this.isSynced();
      const sStart = lerp(this.armMinLen, this.armMaxLen, this.syncMin);
      const sEnd = lerp(this.armMinLen, this.armMaxLen, this.syncMax);
      ctx.strokeStyle = synced
        ? `rgba(110, 255, 212, ${0.72 + pulse * 0.28})`
        : 'rgba(110, 255, 212, 0.36)';
      ctx.lineWidth = synced ? 7 : 5;
      ctx.beginPath();
      ctx.moveTo(cx + sinA * sStart, pivotY - cosA * sStart);
      ctx.lineTo(cx + sinA * sEnd, pivotY - cosA * sEnd);
      ctx.stroke();

      // Graduated valve notch marks along the arm
      ctx.strokeStyle = 'rgba(180, 238, 255, 0.45)';
      ctx.lineWidth = 1.2;
      const notches = 6;
      for (let i = 0; i <= notches; i++) {
        const r = lerp(this.armMinLen, this.armMaxLen, i / notches);
        const nx = cx + sinA * r;
        const ny = pivotY - cosA * r;
        const px = cosA * 6;
        const py = sinA * 6;
        ctx.beginPath();
        ctx.moveTo(nx - px, ny - py);
        ctx.lineTo(nx + px, ny + py);
        ctx.stroke();
      }

      // Sliding frost-valve weight glow
      const activeGlow = this.isDragging ? 1.0 : this.isHovered ? 0.65 : 0.0;
      const nodeGlowR = 24 + pulse * 10 + activeGlow * 10;
      const nodeGlow = ctx.createRadialGradient(weight.x, weight.y, 0, weight.x, weight.y, nodeGlowR);
      nodeGlow.addColorStop(0, `rgba(215, 250, 255, ${0.8 + pulse * 0.2})`);
      nodeGlow.addColorStop(0.45, `rgba(92, 214, 255, ${0.35 + pulse * 0.3 + activeGlow * 0.2})`);
      nodeGlow.addColorStop(1, 'rgba(92, 214, 255, 0)');
      ctx.fillStyle = nodeGlow;
      ctx.beginPath();
      ctx.arc(weight.x, weight.y, nodeGlowR, 0, Math.PI * 2);
      ctx.fill();

      // Frost-valve diamond weight body
      ctx.save();
      ctx.translate(weight.x, weight.y);
      ctx.rotate(this.swingAngle);
      ctx.fillStyle = this.isDragging ? '#e5fbff' : '#173e5c';
      ctx.strokeStyle = this.isDragging || this.isHovered ? '#e8fbff' : `rgba(140, 232, 255, ${0.78 + pulse * 0.22})`;
      ctx.lineWidth = this.isDragging ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Center valve crystal
      ctx.fillStyle = '#c8f6ff';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pivot core
      ctx.fillStyle = '#091a2b';
      ctx.strokeStyle = `rgba(128, 228, 255, ${0.62 + pulse * 0.35})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, pivotY, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Compact frost-valve readout below the metronome ring
      if (state === GameState.PLAYING) {
        ctx.textAlign = 'center';
        ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        const lockedNow = this.isLocked();
        const syncedNow = this.isSynced();
        if (lockedNow) {
          ctx.fillStyle = 'rgba(255, 178, 120, 0.95)';
          ctx.fillText(`${this.label} LOCKED ${this.lockTimer.toFixed(1)}s`, cx, cy + baseR + 40 * this.scale);
        } else {
          ctx.fillStyle = syncedNow
            ? 'rgba(118, 255, 214, 0.95)'
            : this.isDragging
            ? 'rgba(225, 252, 255, 0.95)'
            : 'rgba(165, 225, 248, 0.68)';
          const pct = Math.round((1 - this.weightPos) * 100);
          const tag = syncedNow ? '  ·  SYNC' : '';
          ctx.fillText(`${this.label} ${pct}%  ·  ${bpm} BPM${tag}`, cx, cy + baseR + 40 * this.scale);
        }
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // Controllable Player Character (Idle, Walking, Jumping)
  // =========================================================================
  class Player {
    constructor(startX, groundY) {
      this.startX = startX;
      this.groundY = groundY;
      this.width = CONFIG.PLAYER.WIDTH;
      this.height = CONFIG.PLAYER.HEIGHT;
      this.reset();
    }

    reset() {
      this.x = this.startX;
      this.y = this.groundY;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1; // 1 = right, -1 = left
      this.grounded = true;
      this.state = 'idle'; // 'idle' | 'walking' | 'jumping'
      this.animTime = 0;
      this.squashX = 1;
      this.squashY = 1;
      this.particles = [];
    }

    spawnFrostPuff(count, speedScale = 1) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: this.x + randRange(-14, 14),
          y: this.groundY - randRange(0, 4),
          vx: randRange(-75, 75) * speedScale,
          vy: randRange(-55, -12) * speedScale,
          r: randRange(1.8, 3.8),
          alpha: randRange(0.35, 0.72),
          life: 1,
          decay: randRange(1.8, 3.2),
        });
      }
    }

    update(dt, input, platforms = []) {
      const cfg = CONFIG.PLAYER;
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const prevY = this.y;

      // Horizontal acceleration & smooth deceleration
      const accel = this.grounded ? cfg.GROUND_ACCEL : cfg.AIR_ACCEL;
      const decel = this.grounded ? cfg.GROUND_DECEL : cfg.AIR_DECEL;

      if (moveDir !== 0) {
        this.vx += moveDir * accel * dt;
        this.vx = clamp(this.vx, -cfg.MAX_SPEED, cfg.MAX_SPEED);
        this.facing = moveDir;
      } else {
        const drop = decel * dt;
        if (Math.abs(this.vx) <= drop) {
          this.vx = 0;
        } else {
          this.vx -= Math.sign(this.vx) * drop;
        }
      }

      // Jump initiation (buffered via justPressed)
      if (input.jumpPressed && this.grounded) {
        this.vy = cfg.JUMP_VELOCITY;
        this.grounded = false;
        this.squashX = 0.84;
        this.squashY = 1.18;
        this.spawnFrostPuff(7, 1.0);
        input.jumpPressed = false;
      }

      // Gravity
      if (!this.grounded) {
        this.vy += cfg.GRAVITY * dt;
      }

      // Integrate position
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Check one-way platform collisions (elevated ledges & moving platform)
      let landed = false;
      const halfW = this.width * 0.5;
      for (const plat of platforms) {
        const withinX = this.x + halfW * 0.65 >= plat.x && this.x - halfW * 0.65 <= plat.x + plat.w;
        const pdy = plat.dy || 0;
        const wasAbove = prevY <= plat.y + 10 + Math.max(0, -pdy);
        const nowAtOrBelow = this.y >= plat.y - 4 - Math.max(0, pdy) && this.y <= plat.y + 22 + Math.max(0, pdy);
        if (withinX && this.vy >= -20 && wasAbove && nowAtOrBelow) {
          if (!this.grounded && this.vy > 140) {
            this.squashX = 1.18;
            this.squashY = 0.82;
            this.spawnFrostPuff(6, 0.85);
          }
          this.y = plat.y;
          this.vy = 0;
          this.grounded = true;
          landed = true;
          break;
        }
      }

      // Floor collision
      if (!landed && this.y >= this.groundY) {
        if (!this.grounded && this.vy > 140) {
          this.squashX = 1.18;
          this.squashY = 0.82;
          this.spawnFrostPuff(6, 0.85);
        }
        this.y = this.groundY;
        this.vy = 0;
        this.grounded = true;
        landed = true;
      }

      // Walk off edge -> airborne
      if (!landed && this.grounded && this.y < this.groundY) {
        this.grounded = false;
      }

      // Horizontal vault boundaries
      if (this.x < cfg.LEFT_BOUND + halfW) {
        this.x = cfg.LEFT_BOUND + halfW;
        if (this.vx < 0) this.vx = 0;
      } else if (this.x > cfg.RIGHT_BOUND - halfW) {
        this.x = cfg.RIGHT_BOUND - halfW;
        if (this.vx > 0) this.vx = 0;
      }

      // Recover squash & stretch smoothly
      this.squashX = lerp(this.squashX, 1, clamp(14 * dt, 0, 1));
      this.squashY = lerp(this.squashY, 1, clamp(14 * dt, 0, 1));

      // Determine animation state
      if (!this.grounded) {
        this.state = 'jumping';
        this.animTime += dt * 6;
      } else if (Math.abs(this.vx) > 14) {
        this.state = 'walking';
        this.animTime += dt * (6 + (Math.abs(this.vx) / cfg.MAX_SPEED) * 7.5);
      } else {
        this.state = 'idle';
        this.animTime += dt * 2.8;
      }

      // Update local cryo boot particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    render(ctx, beatPulse) {
      // Grounded frost puffs
      for (const p of this.particles) {
        ctx.fillStyle = `rgba(185, 240, 255, ${p.alpha * p.life})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
        ctx.fill();
      }

      // Contact shadow scales with height above floor
      const heightAboveFloor = Math.max(0, this.groundY - this.y);
      const shadowScale = clamp(1 - heightAboveFloor / 260, 0.35, 1);
      ctx.save();
      ctx.fillStyle = `rgba(2, 8, 16, ${0.52 * shadowScale})`;
      ctx.beginPath();
      ctx.ellipse(this.x, this.groundY + 2, 22 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Character transform
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.scale(this.facing * this.squashX, this.squashY);

      const speedRatio = clamp(Math.abs(this.vx) / CONFIG.PLAYER.MAX_SPEED, 0, 1);
      let bodyBob = 0;
      let lean = 0;
      let leftLegAngle = 0;
      let rightLegAngle = 0;
      let leftArmAngle = 0;
      let rightArmAngle = 0;

      if (this.state === 'idle') {
        bodyBob = Math.sin(this.animTime) * 1.8;
        leftArmAngle = Math.sin(this.animTime) * 0.06;
        rightArmAngle = -leftArmAngle;
      } else if (this.state === 'walking') {
        const stride = Math.sin(this.animTime);
        bodyBob = Math.abs(Math.cos(this.animTime)) * -3.5;
        lean = 0.08 * speedRatio;
        leftLegAngle = stride * 0.58;
        rightLegAngle = -stride * 0.58;
        leftArmAngle = -stride * 0.45;
        rightArmAngle = stride * 0.45;
      } else {
        // Jumping pose shifts based on vertical velocity
        const rising = this.vy < 0;
        lean = rising ? 0.06 : -0.05;
        leftLegAngle = rising ? -0.35 : 0.25;
        rightLegAngle = rising ? 0.42 : -0.18;
        leftArmAngle = rising ? -0.65 : -0.95;
        rightArmAngle = rising ? 0.35 : -0.55;
      }

      ctx.translate(0, bodyBob);
      ctx.rotate(lean);

      // Back arm
      this.drawLimb(ctx, -4, -44, leftArmAngle, 18, 6, '#0f273c');

      // Back leg
      this.drawLimb(ctx, -5, -24, leftLegAngle, 23, 8, '#0c2032');

      // Torso (cryo suit chassis)
      ctx.fillStyle = '#122f47';
      ctx.strokeStyle = `rgba(120, 224, 255, ${0.42 + beatPulse * 0.2})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-11, -48, 22, 26, 6);
      ctx.fill();
      ctx.stroke();

      // Chest cryo core line
      ctx.fillStyle = `rgba(130, 232, 255, ${0.65 + beatPulse * 0.35})`;
      ctx.fillRect(1, -41, 4, 11);

      // Front leg
      this.drawLimb(ctx, 5, -24, rightLegAngle, 23, 8, '#173a56');

      // Front arm
      this.drawLimb(ctx, 4, -44, rightArmAngle, 18, 6, '#1a4262');

      // Helmet / Head
      ctx.fillStyle = '#163752';
      ctx.strokeStyle = 'rgba(155, 238, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -58, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing visor
      const visorGlow = ctx.createRadialGradient(6, -59, 0, 6, -59, 10);
      visorGlow.addColorStop(0, 'rgba(205, 250, 255, 0.95)');
      visorGlow.addColorStop(0.5, 'rgba(92, 214, 255, 0.45)');
      visorGlow.addColorStop(1, 'rgba(92, 214, 255, 0)');
      ctx.fillStyle = visorGlow;
      ctx.beginPath();
      ctx.arc(6, -59, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#d8f9ff';
      ctx.beginPath();
      ctx.roundRect(1, -62, 9, 5, 2.5);
      ctx.fill();

      ctx.restore();
    }

    drawLimb(ctx, ox, oy, angle, length, thickness, color) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(110, 214, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-thickness * 0.5, 0, thickness, length, thickness * 0.45);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // Level 1 Tutorial Puzzle (Moving Platform + Exit Portal)
  // =========================================================================
  class TutorialLevel {
    constructor() {
      this.spawnX = 260;
      this.spawnY = CONFIG.PLAYER.GROUND_Y;
      this.syncMin = 0.30; // ~102 - 115 BPM
      this.syncMax = 0.44;
      this.exitLedge = { x: 840, y: 392, w: 244, h: 18, dy: 0 };
      this.movingPlatform = {
        x: 540,
        y: 520,
        w: 156,
        h: 16,
        minY: 392,
        maxY: 536,
        dy: 0,
      };
      this.exitPortal = { x: 996, y: 392, w: 54, h: 88 };
      this.completionParticles = [];
    }

    reset() {
      this.movingPlatform.y = 520;
      this.movingPlatform.dy = 0;
      this.completionParticles.length = 0;
    }

    getPlatforms() {
      return [this.movingPlatform, this.exitLedge];
    }

    update(dt, beatPhase, synced) {
      const prevY = this.movingPlatform.y;
      // Sine wave tied directly to the metronome beat phase
      const rawWave = (Math.sin(beatPhase * Math.PI) + 1) * 0.5;
      // When synced, dwell softly near endpoints to reward alignment
      const eased = synced ? rawWave * rawWave * (3 - 2 * rawWave) : rawWave;
      this.movingPlatform.y = lerp(this.movingPlatform.maxY, this.movingPlatform.minY, eased);
      this.movingPlatform.dy = this.movingPlatform.y - prevY;

      for (let i = this.completionParticles.length - 1; i >= 0; i--) {
        const p = this.completionParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) this.completionParticles.splice(i, 1);
      }
    }

    checkExit(player) {
      const p = this.exitPortal;
      const inX = player.x >= p.x - p.w * 0.55 && player.x <= p.x + p.w * 0.55;
      const inY = player.y >= p.y - 30 && player.y <= p.y + 18;
      return inX && inY;
    }

    checkHazard(player) {
      return player.y >= CONFIG.PLAYER.GROUND_Y - 2 && player.x > 344;
    }

    spawnCompletionBurst() {
      const p = this.exitPortal;
      for (let i = 0; i < 28; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = randRange(70, 260);
        this.completionParticles.push({
          x: p.x,
          y: p.y - 44,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          r: randRange(2, 4.5),
          life: 1,
          decay: randRange(0.9, 1.8),
        });
      }
    }

    render(ctx, time, beatPulse, synced) {
      ctx.save();

      // 1. Vertical track rail behind the moving platform
      const mp = this.movingPlatform;
      const railX = mp.x + mp.w * 0.5;
      ctx.strokeStyle = synced ? 'rgba(110, 255, 212, 0.28)' : 'rgba(104, 216, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(railX, mp.minY - 8);
      ctx.lineTo(railX, mp.maxY + 12);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Elevated Exit Ledge
      const ledge = this.exitLedge;
      ctx.fillStyle = '#0d2236';
      ctx.fillRect(ledge.x, ledge.y, ledge.w, ledge.h);
      ctx.strokeStyle = `rgba(120, 224, 255, ${0.42 + beatPulse * 0.2})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ledge.x, ledge.y, ledge.w, ledge.h);

      // Ledge support strut
      ctx.fillStyle = 'rgba(10, 24, 38, 0.72)';
      ctx.fillRect(ledge.x + 28, ledge.y + ledge.h, 12, CONFIG.PLAYER.GROUND_Y - ledge.y - ledge.h);
      ctx.fillRect(ledge.x + ledge.w - 40, ledge.y + ledge.h, 12, CONFIG.PLAYER.GROUND_Y - ledge.y - ledge.h);

      // 3. Metronome-Controlled Moving Platform
      const glowColor = synced ? '110, 255, 212' : '104, 216, 255';
      ctx.fillStyle = '#112c44';
      ctx.strokeStyle = `rgba(${glowColor}, ${0.55 + beatPulse * 0.35})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(mp.x, mp.y, mp.w, mp.h, 4);
      ctx.fill();
      ctx.stroke();

      // Platform top glowing strip
      ctx.fillStyle = `rgba(${glowColor}, ${synced ? 0.85 : 0.45})`;
      ctx.fillRect(mp.x + 16, mp.y + 2, mp.w - 32, 3);

      // 4. Exit Portal
      const ep = this.exitPortal;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);
      const pGrad = ctx.createRadialGradient(ep.x, ep.y - 44, 6, ep.x, ep.y - 44, 64);
      pGrad.addColorStop(0, `rgba(125, 255, 220, ${0.42 + pulse * 0.22})`);
      pGrad.addColorStop(0.55, `rgba(72, 200, 235, ${0.14 + pulse * 0.08})`);
      pGrad.addColorStop(1, 'rgba(72, 200, 235, 0)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y - 44, 64, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(18, 52, 68, 0.72)';
      ctx.strokeStyle = `rgba(125, 255, 220, ${0.72 + pulse * 0.28})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(ep.x - ep.w * 0.5, ep.y - ep.h, ep.w, ep.h, [26, 26, 4, 4]);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(165, 255, 228, 0.9)';
      ctx.fillText('EXIT', ep.x, ep.y - ep.h - 10);

      // 5. Completion burst particles
      for (const p of this.completionParticles) {
        ctx.fillStyle = `rgba(155, 255, 228, ${p.life})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // Level 2 Cryogenic Storage Vault (Multi-Elevation + Icy Walls + Machinery)
  // =========================================================================
  class StorageVaultLevel {
    constructor() {
      this.spawnX = 250;
      this.spawnY = 492;
      this.syncMin = 0.20; // Faster target cadence (~111 - 125 BPM)
      this.syncMax = 0.34;

      this.staticPlatforms = [
        { x: 196, y: 492, w: 148, h: 18, dy: 0 }, // Start ledge
        { x: 390, y: 434, w: 150, h: 16, dy: 0 }, // Mid-low catwalk
        { x: 716, y: 344, w: 140, h: 16, dy: 0 }, // High storage bridge
        { x: 920, y: 258, w: 164, h: 18, dy: 0 }, // Exit ledge
      ];

      this.liftA = {
        x: 562,
        y: 440,
        w: 132,
        h: 16,
        minY: 344,
        maxY: 506,
        dy: 0,
      };

      this.liftB = {
        x: 846,
        y: 300,
        w: 108,
        h: 16,
        minY: 258,
        maxY: 356,
        dy: 0,
      };

      this.exitPortal = { x: 1030, y: 258, w: 50, h: 82 };
      this.completionParticles = [];
    }

    reset() {
      this.liftA.y = 440;
      this.liftA.dy = 0;
      this.liftB.y = 300;
      this.liftB.dy = 0;
      this.completionParticles.length = 0;
    }

    getPlatforms() {
      return [this.liftA, this.liftB, ...this.staticPlatforms];
    }

    update(dt, phaseA, syncedA, phaseB = phaseA, syncedB = syncedA) {
      const prevA = this.liftA.y;
      const rawA = (Math.sin(phaseA * Math.PI) + 1) * 0.5;
      const easedA = syncedA ? rawA * rawA * (3 - 2 * rawA) : rawA;
      this.liftA.y = lerp(this.liftA.maxY, this.liftA.minY, easedA);
      this.liftA.dy = this.liftA.y - prevA;
      this.liftA.synced = syncedA;

      const prevB = this.liftB.y;
      const rawB = (Math.sin((phaseB + 1) * Math.PI) + 1) * 0.5;
      const easedB = syncedB ? rawB * rawB * (3 - 2 * rawB) : rawB;
      this.liftB.y = lerp(this.liftB.maxY, this.liftB.minY, easedB);
      this.liftB.dy = this.liftB.y - prevB;
      this.liftB.synced = syncedB;

      for (let i = this.completionParticles.length - 1; i >= 0; i--) {
        const p = this.completionParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) this.completionParticles.splice(i, 1);
      }
    }

    checkExit(player) {
      const p = this.exitPortal;
      const inX = player.x >= p.x - p.w * 0.55 && player.x <= p.x + p.w * 0.55;
      const inY = player.y >= p.y - 30 && player.y <= p.y + 18;
      return inX && inY;
    }

    checkHazard(player) {
      return player.y >= CONFIG.PLAYER.GROUND_Y - 2 && player.x > 344;
    }

    spawnCompletionBurst() {
      const p = this.exitPortal;
      for (let i = 0; i < 32; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = randRange(70, 270);
        this.completionParticles.push({
          x: p.x,
          y: p.y - 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 45,
          r: randRange(2, 4.5),
          life: 1,
          decay: randRange(0.9, 1.7),
        });
      }
    }

    render(ctx, time, beatPulse, synced) {
      ctx.save();

      // 1. Background cryogenic storage pods & cross-bracing
      const podXs = [310, 445, 815, 960];
      for (const px of podXs) {
        ctx.fillStyle = 'rgba(10, 26, 42, 0.72)';
        ctx.strokeStyle = 'rgba(125, 224, 255, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(px, 118, 48, 390, 12);
        ctx.fill();
        ctx.stroke();

        // Faint liquid cryo glow bar inside pod
        const barH = 180 + Math.sin(time * 1.4 + px) * 26;
        ctx.fillStyle = `rgba(92, 214, 255, ${0.12 + beatPulse * 0.08})`;
        ctx.fillRect(px + 12, 490 - barH, 24, barH);
      }

      // 2. Overhead mechanical cross-beam & rotating vent gears
      ctx.strokeStyle = 'rgba(120, 210, 245, 0.12)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(196, 138);
      ctx.lineTo(1084, 138);
      ctx.stroke();

      for (const gx of [290, 990]) {
        ctx.save();
        ctx.translate(gx, 138);
        ctx.rotate(time * (synced ? 0.9 : 0.45) * (gx < 500 ? 1 : -1));
        ctx.strokeStyle = 'rgba(130, 220, 255, 0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
          ctx.lineTo(Math.cos(a) * 29, Math.sin(a) * 29);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Icy frosted side walls framing the storage vault
      ctx.fillStyle = 'rgba(145, 226, 255, 0.09)';
      ctx.fillRect(196, 86, 18, 464);
      ctx.fillRect(1066, 86, 18, 464);
      ctx.strokeStyle = 'rgba(190, 244, 255, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(214, 86);
      ctx.lineTo(214, 550);
      ctx.moveTo(1066, 86);
      ctx.lineTo(1066, 550);
      ctx.stroke();

      // 4. Vertical tracks for Lift A and Lift B
      for (const mp of [this.liftA, this.liftB]) {
        const railX = mp.x + mp.w * 0.5;
        ctx.strokeStyle = synced ? 'rgba(110, 255, 212, 0.3)' : 'rgba(104, 216, 255, 0.16)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(railX, mp.minY - 8);
        ctx.lineTo(railX, mp.maxY + 12);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 5. Static storage vault platforms
      for (const s of this.staticPlatforms) {
        ctx.fillStyle = '#0d2236';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.strokeStyle = `rgba(145, 232, 255, ${0.42 + beatPulse * 0.18})`;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(s.x, s.y, s.w, s.h);
        // Subtle frost top highlight
        ctx.fillStyle = 'rgba(205, 246, 255, 0.26)';
        ctx.fillRect(s.x + 2, s.y + 1, s.w - 4, 2);
      }

      // Cryo hazard floor zone beneath the gaps (failure state if player drops in)
      const hzY = CONFIG.PLAYER.GROUND_Y - 6;
      const hzGrad = ctx.createLinearGradient(0, hzY - 12, 0, hzY + 12);
      hzGrad.addColorStop(0, 'rgba(255, 130, 100, 0)');
      hzGrad.addColorStop(0.5, `rgba(255, 130, 100, ${0.18 + beatPulse * 0.12})`);
      hzGrad.addColorStop(1, 'rgba(255, 130, 100, 0.35)');
      ctx.fillStyle = hzGrad;
      ctx.fillRect(344, hzY - 12, 740, 20);
      ctx.strokeStyle = 'rgba(255, 175, 120, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(344, hzY + 4);
      ctx.lineTo(1084, hzY + 4);
      ctx.stroke();

      // 6. Metronome-controlled moving platforms (each reflects its own valve sync state)
      for (const mp of [this.liftA, this.liftB]) {
        const mpSynced = Boolean(mp.synced);
        const glowColor = mpSynced ? '110, 255, 212' : '104, 216, 255';
        ctx.fillStyle = '#112c44';
        ctx.strokeStyle = `rgba(${glowColor}, ${0.58 + beatPulse * 0.32})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(mp.x, mp.y, mp.w, mp.h, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = `rgba(${glowColor}, ${mpSynced ? 0.85 : 0.45})`;
        ctx.fillRect(mp.x + 14, mp.y + 2, mp.w - 28, 3);
      }

      // 7. Upper-right Exit Portal
      const ep = this.exitPortal;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);
      const pGrad = ctx.createRadialGradient(ep.x, ep.y - 41, 6, ep.x, ep.y - 41, 62);
      pGrad.addColorStop(0, `rgba(125, 255, 220, ${0.42 + pulse * 0.22})`);
      pGrad.addColorStop(0.55, `rgba(72, 200, 235, ${0.14 + pulse * 0.08})`);
      pGrad.addColorStop(1, 'rgba(72, 200, 235, 0)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y - 41, 62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(18, 52, 68, 0.72)';
      ctx.strokeStyle = `rgba(125, 255, 220, ${0.72 + pulse * 0.28})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(ep.x - ep.w * 0.5, ep.y - ep.h, ep.w, ep.h, [25, 25, 4, 4]);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(165, 255, 228, 0.9)';
      ctx.fillText('EXIT', ep.x, ep.y - ep.h - 10);

      // 8. Completion particles
      for (const p of this.completionParticles) {
        ctx.fillStyle = `rgba(155, 255, 228, ${p.life})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // Brittle Frost Fracture Platform (stable -> cracking -> broken)
  // =========================================================================
  class FrostBridge {
    constructor(x, y, w, h = 16, crackDuration = 1.15, refreezeDuration = 3.2, autoCycle = false, safeDuration = 2.6) {
      this.x = x;
      this.y = y;
      this.w = w;
      this.h = h;
      this.dy = 0;
      this.crackDuration = crackDuration;
      this.refreezeDuration = refreezeDuration;
      this.autoCycle = autoCycle;
      this.safeDuration = safeDuration;
      this.state = 'stable'; // 'stable' | 'cracking' | 'broken'
      this.timer = 0;
      this.shards = [];
    }

    reset() {
      this.state = 'stable';
      this.timer = 0;
      this.shards.length = 0;
    }

    isSolid() {
      return this.state !== 'broken';
    }

    triggerCrack() {
      if (this.state === 'stable') {
        this.state = 'cracking';
        this.timer = 0;
      }
    }

    spawnShards(count) {
      for (let i = 0; i < count; i++) {
        this.shards.push({
          x: this.x + randRange(8, this.w - 8),
          y: this.y + randRange(2, this.h),
          vx: randRange(-40, 40),
          vy: randRange(20, 110),
          size: randRange(3, 6),
          life: 1,
        });
      }
    }

    update(dt, player) {
      if (this.state === 'stable') {
        if (this.autoCycle) {
          this.timer += dt;
          if (this.timer >= this.safeDuration) {
            this.triggerCrack();
          }
        }
        // Detect player standing on this bridge
        if (this.state === 'stable' && player && player.grounded) {
          const halfW = player.width * 0.5;
          const onX = player.x + halfW * 0.6 >= this.x && player.x - halfW * 0.6 <= this.x + this.w;
          const onY = Math.abs(player.y - this.y) <= 4;
          if (onX && onY) {
            this.triggerCrack();
          }
        }
      }

      if (this.state === 'cracking') {
        this.timer += dt;
        if (Math.random() < 0.25) this.spawnShards(1);
        if (this.timer >= this.crackDuration) {
          this.state = 'broken';
          this.timer = 0;
          this.spawnShards(12);
        }
      } else if (this.state === 'broken') {
        this.timer += dt;
        if (this.timer >= this.refreezeDuration) {
          this.state = 'stable';
          this.timer = 0;
        }
      }

      for (let i = this.shards.length - 1; i >= 0; i--) {
        const s = this.shards[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 260 * dt;
        s.life -= dt * 1.4;
        if (s.life <= 0) this.shards.splice(i, 1);
      }
    }

    render(ctx) {
      ctx.save();

      // Falling ice shards
      for (const s of this.shards) {
        ctx.fillStyle = `rgba(190, 244, 255, ${s.life * 0.8})`;
        ctx.fillRect(s.x, s.y, s.size, s.size * 0.6);
      }

      if (this.state === 'broken') {
        // Faint dashed outline showing where the ice will refreeze
        const progress = clamp(this.timer / this.refreezeDuration, 0, 1);
        ctx.strokeStyle = `rgba(120, 214, 255, ${0.12 + progress * 0.28})`;
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(this.x, this.y, this.w, this.h);
        ctx.setLineDash([]);
        ctx.restore();
        return;
      }

      const jitterX = this.state === 'cracking' ? Math.sin(this.timer * 48) * 1.8 : 0;
      const drawX = this.x + jitterX;

      ctx.fillStyle =
        this.state === 'cracking'
          ? 'rgba(130, 224, 255, 0.28)'
          : 'rgba(92, 198, 242, 0.22)';
      ctx.strokeStyle =
        this.state === 'cracking'
          ? 'rgba(255, 196, 130, 0.85)'
          : 'rgba(180, 240, 255, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(drawX, this.y, this.w, this.h, 3);
      ctx.fill();
      ctx.stroke();

      // Crack veins
      const cracks = this.state === 'cracking' ? 4 : 1;
      ctx.strokeStyle =
        this.state === 'cracking' ? 'rgba(255, 224, 180, 0.9)' : 'rgba(210, 248, 255, 0.45)';
      ctx.lineWidth = this.state === 'cracking' ? 1.5 : 1;
      for (let i = 1; i <= cracks; i++) {
        const cx = drawX + (this.w / (cracks + 1)) * i;
        ctx.beginPath();
        ctx.moveTo(cx, this.y + 1);
        ctx.lineTo(cx - 5, this.y + this.h * 0.55);
        ctx.lineTo(cx + 4, this.y + this.h - 1);
        ctx.stroke();
      }

      // Warning countdown bar above bridge when cracking
      if (this.state === 'cracking') {
        const remain = 1 - clamp(this.timer / this.crackDuration, 0, 1);
        ctx.fillStyle = 'rgba(20, 12, 8, 0.65)';
        ctx.fillRect(drawX, this.y - 8, this.w, 4);
        ctx.fillStyle = `rgba(255, 168, 100, ${0.65 + 0.35 * Math.sin(this.timer * 24)})`;
        ctx.fillRect(drawX, this.y - 8, this.w * remain, 4);
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // Level 3 Final Vault (With Brittle Frost Fractures)
  // =========================================================================
  class FinalVaultLevel extends StorageVaultLevel {
    constructor() {
      super();
      this.frostBridges = [
        new FrostBridge(370, 434, 110, 16, 1.1, 2.8, true, 2.6),
        new FrostBridge(716, 344, 116, 16, 1.2, 3.0, true, 2.9),
      ];
      // Stagger second bridge so both cycle at different rhythms
      this.frostBridges[1].timer = 1.4;
      // Replace those two static platforms with brittle frost bridges
      this.staticPlatforms = [
        { x: 196, y: 492, w: 148, h: 18, dy: 0 }, // Start ledge
        { x: 920, y: 258, w: 164, h: 18, dy: 0 }, // Exit ledge
      ];
    }

    reset() {
      super.reset();
      for (const fb of this.frostBridges) fb.reset();
    }

    getPlatforms() {
      const solidBridges = this.frostBridges.filter((fb) => fb.isSolid());
      return [this.liftA, this.liftB, ...this.staticPlatforms, ...solidBridges];
    }

    checkHazard(player) {
      if (super.checkHazard(player)) return true;
      // Trigger failure if the player drops into/touches a broken frost fracture zone
      for (const fb of this.frostBridges) {
        if (fb.state === 'broken') {
          const inX = player.x >= fb.x + 6 && player.x <= fb.x + fb.w - 6;
          const inY = player.y >= fb.y + 2 && player.y <= fb.y + fb.h + 18;
          if (inX && inY) return true;
        }
      }
      return false;
    }

    update(dt, phaseA, syncedA, phaseB = phaseA, syncedB = syncedA, player = null) {
      super.update(dt, phaseA, syncedA, phaseB, syncedB);
      for (const fb of this.frostBridges) {
        fb.update(dt, player);
      }
    }

    render(ctx, time, beatPulse, synced) {
      super.render(ctx, time, beatPulse, synced);
      for (const fb of this.frostBridges) {
        fb.render(ctx);
      }
    }
  }

  // =========================================================================
  // Level 4 Dual-Lane Finale Vault (Tighter Timing + Two Lanes + EMP)
  // =========================================================================
  class DualLaneVaultLevel extends FinalVaultLevel {
    constructor() {
      super();
      this.syncMin = 0.18; // Tighter sync window for Valve A
      this.syncMax = 0.28;
      // Upper and lower staggered cycling frost bridges (two-lane route)
      this.frostBridges = [
        new FrostBridge(370, 434, 108, 16, 0.9, 2.6, true, 2.0), // Lower lane bridge 1
        new FrostBridge(716, 344, 112, 16, 0.95, 2.7, true, 2.1), // Lower lane bridge 2
        new FrostBridge(420, 296, 118, 14, 0.9, 2.5, true, 2.2), // Upper lane bridge
      ];
      this.frostBridges[1].timer = 1.1;
      this.frostBridges[2].timer = 0.6;
      this.targetASynced = false;
      this.targetBSynced = false;
      this.exitUnlocked = false;
    }

    reset() {
      super.reset();
      this.targetASynced = false;
      this.targetBSynced = false;
      this.exitUnlocked = false;
    }

    update(dt, phaseA, syncedA, phaseB = phaseA, syncedB = syncedA, player = null) {
      super.update(dt, phaseA, syncedA, phaseB, syncedB, player);
      this.targetASynced = Boolean(syncedA);
      this.targetBSynced = Boolean(syncedB);
      if (this.targetASynced && this.targetBSynced) {
        this.exitUnlocked = true;
      }
    }

    checkExit(player) {
      if (!this.exitUnlocked) return false;
      return super.checkExit(player);
    }

    render(ctx, time, beatPulse, synced) {
      // Visually impressive Central Cryogenic Machine behind the split lanes
      ctx.save();
      const cx = 640;
      const cy = 316;
      const coreColor = synced ? '115, 255, 214' : '92, 214, 255';

      // Outer containment glow
      const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 190 + beatPulse * 24);
      halo.addColorStop(0, `rgba(${coreColor}, ${0.22 + beatPulse * 0.14})`);
      halo.addColorStop(0.55, `rgba(${coreColor}, 0.06)`);
      halo.addColorStop(1, 'rgba(3, 8, 16, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 190 + beatPulse * 24, 0, Math.PI * 2);
      ctx.fill();

      // Vertical liquid-nitrogen core column
      ctx.fillStyle = `rgba(${coreColor}, ${0.14 + beatPulse * 0.1})`;
      ctx.fillRect(cx - 18, 96, 36, 446);
      ctx.strokeStyle = `rgba(${coreColor}, ${0.38 + beatPulse * 0.25})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 18, 96, 36, 446);

      // Rotating concentric cryo-containment rings
      for (let i = 0; i < 2; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(time * (i === 0 ? 0.55 : -0.8) * (synced ? 1.4 : 1));
        ctx.strokeStyle = `rgba(${coreColor}, ${0.32 + beatPulse * 0.25})`;
        ctx.lineWidth = i === 0 ? 3 : 2;
        ctx.setLineDash(i === 0 ? [24, 14] : [12, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, i === 0 ? 86 : 56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Horizontal branching exhaust conduits toward split lanes
      ctx.strokeStyle = `rgba(${coreColor}, 0.2)`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 18, 296);
      ctx.lineTo(420, 296);
      ctx.moveTo(cx + 18, 344);
      ctx.lineTo(820, 344);
      ctx.stroke();
      ctx.restore();

      super.render(ctx, time, beatPulse, synced);

      // Dual-target exit lock badge above Room 04 portal
      const ep = this.exitPortal;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      if (!this.exitUnlocked) {
        ctx.fillStyle = 'rgba(255, 178, 118, 0.92)';
        ctx.fillText(
          `LOCKED  [A:${this.targetASynced ? 'OK' : '--'} B:${this.targetBSynced ? 'OK' : '--'}]`,
          ep.x,
          ep.y - ep.h - 24
        );
      } else {
        ctx.fillStyle = 'rgba(130, 255, 220, 0.95)';
        ctx.fillText('DUAL TARGETS LOCKED', ep.x, ep.y - ep.h - 24);
      }
      ctx.restore();
    }
  }

  // =========================================================================
  // Level 5 Apex Vault (Final Mastery Challenge)
  // =========================================================================
  class ApexVaultLevel extends DualLaneVaultLevel {
    constructor() {
      super();
      this.syncMin = 0.14;
      this.syncMax = 0.24;
      this.frostBridges = [
        new FrostBridge(368, 434, 102, 16, 0.85, 2.4, true, 1.85),
        new FrostBridge(716, 344, 106, 16, 0.85, 2.5, true, 1.9),
        new FrostBridge(416, 292, 112, 14, 0.85, 2.3, true, 1.95),
      ];
      this.frostBridges[1].timer = 0.9;
      this.frostBridges[2].timer = 0.45;
    }
  }

  // =========================================================================
  // Periodic EMP Pulse Wave System (cooldown -> warning -> active)
  // =========================================================================
  class EMPPulseSystem {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.cooldownDuration = 5.2;
      this.warningDuration = 1.6;
      this.waveSpeed = 980;
      this.reset();
    }

    reset() {
      this.state = 'cooldown'; // 'cooldown' | 'warning' | 'active'
      this.timer = 0;
      this.waveX = -80;
    }

    update(dt) {
      this.timer += dt;
      if (this.state === 'cooldown') {
        if (this.timer >= this.cooldownDuration) {
          this.state = 'warning';
          this.timer = 0;
        }
      } else if (this.state === 'warning') {
        if (this.timer >= this.warningDuration) {
          this.state = 'active';
          this.timer = 0;
          this.waveX = 160;
        }
      } else if (this.state === 'active') {
        this.waveX += this.waveSpeed * dt;
        if (this.waveX > this.width + 120) {
          this.state = 'cooldown';
          this.timer = 0;
        }
      }
    }

    render(ctx) {
      if (this.state === 'cooldown') return;
      ctx.save();

      if (this.state === 'warning') {
        const flash = 0.5 + 0.5 * Math.sin(this.timer * 18);
        const remain = 1 - clamp(this.timer / this.warningDuration, 0, 1);

        // Flashing amber/violet edge warning glow
        ctx.strokeStyle = `rgba(255, 165, 95, ${0.22 + flash * 0.45})`;
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, this.width - 8, this.height - 8);

        // Top warning indicator pill
        const bw = 200;
        const bx = (this.width - bw) * 0.5;
        const by = 52;
        ctx.fillStyle = 'rgba(24, 10, 8, 0.72)';
        ctx.fillRect(bx, by, bw, 18);
        ctx.fillStyle = `rgba(255, 170, 100, ${0.65 + flash * 0.35})`;
        ctx.fillRect(bx, by + 14, bw * remain, 4);

        ctx.textAlign = 'center';
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = `rgba(255, 220, 185, ${0.75 + flash * 0.25})`;
        ctx.fillText('EMP WAVE IMMINENT', this.width * 0.5, by + 11);
      } else if (this.state === 'active') {
        // Sweeping EMP energy wave
        const wx = this.waveX;
        const grad = ctx.createLinearGradient(wx - 90, 0, wx + 40, 0);
        grad.addColorStop(0, 'rgba(130, 185, 255, 0)');
        grad.addColorStop(0.65, 'rgba(165, 120, 255, 0.38)');
        grad.addColorStop(0.88, 'rgba(220, 240, 255, 0.85)');
        grad.addColorStop(1, 'rgba(140, 220, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(wx - 90, 0, 130, this.height);

        // Bright core line
        ctx.strokeStyle = 'rgba(235, 248, 255, 0.92)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(wx, 0);
        ctx.lineTo(wx, this.height);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // Lightweight Procedural Web Audio Synthesizer (no external assets)
  // =========================================================================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    tone(freq, duration = 0.08, type = 'sine', volume = 0.06, endFreq = null) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    tick(synced = false) {
      this.tone(synced ? 880 : 520, 0.045, 'triangle', 0.03);
    }

    jump() {
      this.tone(240, 0.12, 'sine', 0.05, 480);
    }

    syncLock() {
      this.tone(523.25, 0.18, 'sine', 0.06);
      setTimeout(() => this.tone(659.25, 0.22, 'sine', 0.06), 60);
      setTimeout(() => this.tone(783.99, 0.28, 'sine', 0.06), 120);
    }

    empZap() {
      this.tone(360, 0.26, 'sawtooth', 0.045, 75);
    }

    fail() {
      this.tone(220, 0.3, 'sawtooth', 0.05, 95);
    }

    win() {
      this.tone(523.25, 0.2, 'triangle', 0.07);
      setTimeout(() => this.tone(659.25, 0.22, 'triangle', 0.07), 80);
      setTimeout(() => this.tone(1046.5, 0.38, 'triangle', 0.07), 170);
    }
  }

  // =========================================================================
  // Game Engine & State Management
  // =========================================================================
  class CryoMetronomeGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = CONFIG.VIRTUAL_WIDTH;
      this.height = CONFIG.VIRTUAL_HEIGHT;

      this.state = GameState.TITLE;
      this.elapsedTime = 0;
      this.beatPhase = 0;
      this.beatPulse = 0;
      this.beatCount = 0;
      this.lastBeatIndex = -1;
      this.lastTimestamp = 0;
      this.fps = 60;
      this.rafId = null;

      this.environment = new CryoVaultEnvironment(this.width, this.height);
      this.sfx = new SoundFX();
      this.emp = new EMPPulseSystem(this.width, this.height);
      this.metronome = new MetronomeCore(this.width * 0.5, this.height * 0.44, 'VALVE', 1);
      this.metronomeA = new MetronomeCore(430, 198, 'VALVE A', 0.68);
      this.metronomeB = new MetronomeCore(850, 198, 'VALVE B', 0.68);
      this.levels = [
        new TutorialLevel(),
        new StorageVaultLevel(),
        new FinalVaultLevel(),
        new DualLaneVaultLevel(),
        new ApexVaultLevel(),
      ];
      this.currentLevel = 1;
      this.level = this.levels[0];
      this.player = new Player(this.level.spawnX, this.level.spawnY);
      this.syncMetronomesForLevel();
      this.transitionAlpha = 0;
      this.wasDualSynced = false;
      this.syncBurst = 0;
      this.lastUsedMetronome = this.metronomeA;
      this.lastEmpState = 'cooldown';

      this.input = {
        left: false,
        right: false,
        jumpPressed: false,
        valveFaster: false,
        valveSlower: false,
        valveBFaster: false,
        valveBSlower: false,
      };

      this.handleResize = this.handleResize.bind(this);
      this.handleKeyDown = this.handleKeyDown.bind(this);
      this.handleKeyUp = this.handleKeyUp.bind(this);
      this.handlePointerDown = this.handlePointerDown.bind(this);
      this.handlePointerMove = this.handlePointerMove.bind(this);
      this.handlePointerUp = this.handlePointerUp.bind(this);
      this.loop = this.loop.bind(this);

      this.init();
    }

    init() {
      this.handleResize();
      window.addEventListener('resize', this.handleResize);
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      this.canvas.addEventListener('pointerdown', this.handlePointerDown);
      window.addEventListener('pointermove', this.handlePointerMove);
      window.addEventListener('pointerup', this.handlePointerUp);
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    setState(nextState) {
      if (this.state === nextState) return;
      this.state = nextState;

      if (nextState === GameState.PLAYING && this.beatCount === 0) {
        this.beatPhase = 0;
        this.lastBeatIndex = -1;
      }
      if (nextState === GameState.TITLE) {
        this.beatPhase = 0;
        this.beatCount = 0;
        this.lastBeatIndex = -1;
        this.currentLevel = 1;
        this.level = this.levels[0];
        this.transitionAlpha = 0;
        this.player.startX = this.level.spawnX;
        this.player.y = this.level.spawnY;
        this.player.reset();
        this.metronome.syncMin = this.level.syncMin;
        this.metronome.syncMax = this.level.syncMax;
        this.metronome.reset();
        this.level.reset();
        this.input.jumpPressed = false;
      }
    }

    getActiveMetronomes() {
      return this.currentLevel >= 2 ? [this.metronomeA, this.metronomeB] : [this.metronome];
    }

    syncMetronomesForLevel() {
      if (this.currentLevel >= 2) {
        this.metronomeA.syncMin = this.level.syncMin;
        this.metronomeA.syncMax = this.level.syncMax;
        this.metronomeB.syncMin = this.currentLevel === 5 ? 0.28 : this.currentLevel >= 3 ? 0.30 : 0.34;
        this.metronomeB.syncMax = this.currentLevel === 5 ? 0.38 : this.currentLevel === 4 ? 0.40 : this.currentLevel === 3 ? 0.42 : 0.48;
        this.emp.cooldownDuration = this.currentLevel === 5 ? 3.8 : this.currentLevel === 4 ? 4.2 : 5.2;
        this.metronomeA.reset();
        this.metronomeB.reset();
      } else {
        this.metronome.syncMin = this.level.syncMin;
        this.metronome.syncMax = this.level.syncMax;
        this.metronome.reset();
      }
    }

    handleResize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    handleKeyDown(e) {
      this.sfx.unlock();
      const key = e.key.toLowerCase();
      if (key === 'm') {
        this.sfx.muted = !this.sfx.muted;
        return;
      }

      if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        this.input.left = true;
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        this.input.right = true;
      } else if (key === 'arrowup' || key === 'w') {
        e.preventDefault();
        if (this.state === GameState.PLAYING && !e.repeat) {
          this.input.jumpPressed = true;
        }
      } else if (key === ' ' || key === 'enter') {
        e.preventDefault();
        if (this.state === GameState.TITLE || this.state === GameState.GAME_OVER) {
          this.setState(GameState.PLAYING);
        } else if (this.state === GameState.LEVEL_COMPLETE) {
          this.advanceLevel();
        } else if (this.state === GameState.PAUSED) {
          this.setState(GameState.PLAYING);
        } else if (this.state === GameState.PLAYING && key === ' ' && !e.repeat) {
          this.input.jumpPressed = true;
        }
      } else if (key === 'q' || key === '-' || key === '[') {
        e.preventDefault();
        this.input.valveFaster = true;
      } else if (key === 'e' || key === '=' || key === ']') {
        e.preventDefault();
        this.input.valveSlower = true;
      } else if (key === 'z' || key === ',') {
        e.preventDefault();
        this.input.valveBFaster = true;
      } else if (key === 'x' || key === '.') {
        e.preventDefault();
        this.input.valveBSlower = true;
      } else if (key === 'p' || key === 'escape') {
        e.preventDefault();
        if (this.state === GameState.PLAYING) {
          this.setState(GameState.PAUSED);
        } else if (this.state === GameState.PAUSED) {
          this.setState(GameState.PLAYING);
        }
      } else if (key === 'r') {
        e.preventDefault();
        this.beatCount = 0;
        this.beatPhase = 0;
        this.lastBeatIndex = -1;
        this.player.reset();
        this.metronome.reset();
        this.setState(GameState.TITLE);
      }
    }

    handleKeyUp(e) {
      const key = e.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') {
        this.input.left = false;
      } else if (key === 'arrowright' || key === 'd') {
        this.input.right = false;
      } else if (key === 'arrowup' || key === 'w' || key === ' ') {
        this.input.jumpPressed = false;
      } else if (key === 'q' || key === '-' || key === '[') {
        this.input.valveFaster = false;
      } else if (key === 'e' || key === '=' || key === ']') {
        this.input.valveSlower = false;
      } else if (key === 'z' || key === ',') {
        this.input.valveBFaster = false;
      } else if (key === 'x' || key === '.') {
        this.input.valveBSlower = false;
      }
    }

    getCanvasPoint(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * this.width,
        y: ((e.clientY - rect.top) / rect.height) * this.height,
      };
    }

    handlePointerDown(e) {
      this.sfx.unlock();
      const pt = this.getCanvasPoint(e);
      if (this.state === GameState.PLAYING) {
        for (const m of this.getActiveMetronomes()) {
          if (!m.isLocked() && m.hitTestWeight(pt.x, pt.y, 34)) {
            m.isDragging = true;
            m.setWeightFromPointer(pt.x, pt.y);
            this.lastUsedMetronome = m;
            return;
          }
        }
      }

      if (this.state === GameState.TITLE) {
        this.setState(GameState.PLAYING);
      } else if (this.state === GameState.GAME_OVER) {
        this.restartCurrentLevel();
      } else if (this.state === GameState.LEVEL_COMPLETE) {
        this.advanceLevel();
      } else if (this.state === GameState.PAUSED) {
        this.setState(GameState.PLAYING);
      }
    }

    restartCurrentLevel() {
      this.beatCount = 0;
      this.player.startX = this.level.spawnX;
      this.player.reset();
      this.player.y = this.level.spawnY;
      this.syncMetronomesForLevel();
      this.level.reset();
      this.emp.reset();
      this.lastEmpState = 'cooldown';
      this.lastUsedMetronome = this.metronomeA;
      this.setState(GameState.PLAYING);
    }

    advanceLevel() {
      const nextIndex = this.currentLevel % this.levels.length;
      this.currentLevel = nextIndex + 1;
      this.level = this.levels[nextIndex];
      this.beatCount = 0;
      this.beatPhase = 0;
      this.lastBeatIndex = -1;
      this.player.startX = this.level.spawnX;
      this.player.reset();
      this.player.y = this.level.spawnY;
      this.syncMetronomesForLevel();
      this.level.reset();
      this.transitionAlpha = 1;
      this.setState(GameState.PLAYING);
    }

    handlePointerMove(e) {
      const pt = this.getCanvasPoint(e);
      for (const m of this.getActiveMetronomes()) {
        if (m.isDragging) {
          m.setWeightFromPointer(pt.x, pt.y);
        }
        m.isHovered = this.state === GameState.PLAYING && m.hitTestWeight(pt.x, pt.y, 34);
      }
    }

    handlePointerUp() {
      for (const m of [this.metronome, this.metronomeA, this.metronomeB]) {
        m.isDragging = false;
      }
    }

    update(dt) {
      if (this.state !== GameState.PAUSED) {
        if (this.state === GameState.PLAYING) {
          const valveSpeed = 0.85;
          const active = this.getActiveMetronomes();
          if (this.input.valveFaster) {
            active[0].nudgeWeight(-valveSpeed * dt);
            this.lastUsedMetronome = active[0];
          }
          if (this.input.valveSlower) {
            active[0].nudgeWeight(valveSpeed * dt);
            this.lastUsedMetronome = active[0];
          }
          if (active[1]) {
            if (this.input.valveBFaster) {
              active[1].nudgeWeight(-valveSpeed * dt);
              this.lastUsedMetronome = active[1];
            }
            if (this.input.valveBSlower) {
              active[1].nudgeWeight(valveSpeed * dt);
              this.lastUsedMetronome = active[1];
            }
          }
        }

        this.elapsedTime += dt;
        const primary = this.getActiveMetronomes()[0];
        const ticked = primary.step(dt);
        this.beatPhase = primary.beatPhase;
        this.beatPulse = primary.beatPulse;
        if (ticked && this.state === GameState.PLAYING) {
          this.beatCount += 1;
          this.sfx.tick(primary.isSynced());
        }

        if (this.currentLevel >= 2) {
          this.metronomeB.step(dt);
          const syncA = this.metronomeA.isSynced();
          const syncB = this.metronomeB.isSynced();
          const dualSynced = syncA && syncB;
          if (dualSynced && !this.wasDualSynced && this.state === GameState.PLAYING) {
            this.syncBurst = 1;
            this.sfx.syncLock();
          }
          this.wasDualSynced = dualSynced;
          this.level.update(
            dt,
            this.metronomeA.beatPhase,
            syncA,
            this.metronomeB.beatPhase,
            syncB,
            this.player
          );
        } else {
          this.wasDualSynced = false;
          this.level.update(dt, this.metronome.beatPhase, this.metronome.isSynced());
        }

        if (this.syncBurst > 0) {
          this.syncBurst = Math.max(0, this.syncBurst - dt * 1.4);
        }

        if (this.state === GameState.PLAYING) {
          if (this.currentLevel >= 2) {
            this.emp.update(dt);
            if (this.emp.state === 'active' && this.lastEmpState !== 'active') {
              const target = this.lastUsedMetronome || this.metronomeA;
              target.lock(3.0);
              this.sfx.empZap();
            }
            this.lastEmpState = this.emp.state;
          }
          const wasGrounded = this.player.grounded;
          this.player.update(dt, this.input, this.level.getPlatforms());
          if (wasGrounded && !this.player.grounded && this.player.vy < 0) {
            this.sfx.jump();
          }
          if (this.level.checkHazard && this.level.checkHazard(this.player)) {
            this.player.spawnFrostPuff(16, 1.3);
            this.sfx.fail();
            this.setState(GameState.GAME_OVER);
          } else if (this.level.checkExit(this.player)) {
            this.level.spawnCompletionBurst();
            this.sfx.win();
            this.setState(GameState.LEVEL_COMPLETE);
          }
        } else if (this.state === GameState.TITLE) {
          this.player.animTime += dt * 2.8;
        }
      }

      if (this.transitionAlpha > 0) {
        this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 1.4);
      }

      // Exponential pulse decay for crisp metronome breathing
      this.beatPulse *= Math.exp(-5.8 * dt);
      this.environment.update(dt, this.elapsedTime, this.state);
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const cx = w * 0.5;
      const cy = h * 0.44;

      // Background cryogenic vault environment
      this.environment.render(ctx, this.elapsedTime, this.beatPulse);

      // Metronome anchor(s)
      if (this.currentLevel >= 2) {
        this.renderDualSyncIndicators(ctx);
        this.metronomeA.render(ctx, this.metronomeA.beatPhase, this.metronomeA.beatPulse, this.state);
        this.metronomeB.render(ctx, this.metronomeB.beatPhase, this.metronomeB.beatPulse, this.state);
      } else {
        this.metronome.render(ctx, this.metronome.beatPhase, this.metronome.beatPulse, this.state);
      }

      // Level moving platform(s), ledges & exit portal
      const anySynced =
        this.currentLevel >= 2
          ? this.metronomeA.isSynced() && this.metronomeB.isSynced()
          : this.metronome.isSynced();
      this.level.render(ctx, this.elapsedTime, this.beatPulse, anySynced);

      // Player character on the vault floor / platforms
      this.player.render(ctx, this.beatPulse);

      // Periodic EMP pulse wave & warning overlay
      if (this.currentLevel >= 2) {
        this.emp.render(ctx);
      }

      // HUD chrome
      this.renderHUD(ctx, w, h);

      // State-specific overlays
      if (this.state === GameState.TITLE) {
        this.renderTitleOverlay(ctx, cx, h);
      } else if (this.state === GameState.PAUSED) {
        this.renderPausedOverlay(ctx, cx, h * 0.5);
      } else if (this.state === GameState.LEVEL_COMPLETE) {
        this.renderLevelCompleteOverlay(ctx, cx, h * 0.5);
      } else if (this.state === GameState.GAME_OVER) {
        this.renderGameOverOverlay(ctx, cx, h * 0.5);
      }

      // Smooth fade-in transition between levels
      if (this.transitionAlpha > 0) {
        ctx.fillStyle = `rgba(3, 8, 16, ${this.transitionAlpha})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    renderDualSyncIndicators(ctx) {
      const mA = this.metronomeA;
      const mB = this.metronomeB;
      const syncA = mA.isSynced();
      const syncB = mB.isSynced();
      const dualSynced = syncA && syncB;

      ctx.save();

      // 1. Subtle energy conduits linking Valve A -> Lift A and Valve B -> Lift B
      const drawConduit = (mx, my, plat, synced, pulse) => {
        ctx.strokeStyle = synced
          ? `rgba(110, 255, 212, ${0.32 + pulse * 0.36})`
          : `rgba(104, 216, 255, ${0.14 + pulse * 0.16})`;
        ctx.lineWidth = synced ? 2 : 1.2;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(mx, my + 82);
        ctx.lineTo(plat.x + plat.w * 0.5, plat.y + plat.h * 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      drawConduit(mA.cx, mA.cy, this.level.liftA, syncA, mA.beatPulse);
      drawConduit(mB.cx, mB.cy, this.level.liftB, syncB, mB.beatPulse);

      // 2. Dual-track rhythm visualizer bar between Valve A and Valve B
      const barX = 520;
      const barW = 240;
      const barY = 92;
      const centerX = barX + barW * 0.5;

      ctx.fillStyle = 'rgba(6, 18, 30, 0.72)';
      ctx.strokeStyle = dualSynced
        ? 'rgba(118, 255, 214, 0.85)'
        : 'rgba(120, 214, 255, 0.25)';
      ctx.lineWidth = dualSynced ? 2 : 1.2;
      ctx.beginPath();
      ctx.roundRect(barX, barY - 12, barW, 24, 12);
      ctx.fill();
      ctx.stroke();

      // Center alignment target tick
      ctx.strokeStyle = dualSynced ? 'rgba(130, 255, 220, 0.9)' : 'rgba(200, 242, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(centerX, barY - 10);
      ctx.lineTo(centerX, barY + 10);
      ctx.stroke();

      // Oscillating beat markers for A and B
      const posA = barX + 18 + ((Math.sin(mA.beatPhase * Math.PI) + 1) * 0.5) * (barW - 36);
      const posB = barX + 18 + ((Math.sin(mB.beatPhase * Math.PI) + 1) * 0.5) * (barW - 36);

      ctx.fillStyle = syncA ? '#80ffda' : '#68d8ff';
      ctx.beginPath();
      ctx.arc(posA, barY - 4, 4 + mA.beatPulse * 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = syncB ? '#80ffda' : '#ffb86b';
      ctx.beginPath();
      ctx.arc(posB, barY + 4, 4 + mB.beatPulse * 2, 0, Math.PI * 2);
      ctx.fill();

      // Expanding shockwave ring on achieving dual sync
      if (this.syncBurst > 0) {
        const radius = 24 + (1 - this.syncBurst) * 140;
        ctx.strokeStyle = `rgba(120, 255, 214, ${this.syncBurst * 0.75})`;
        ctx.lineWidth = 2.5 * this.syncBurst;
        ctx.beginPath();
        ctx.arc(centerX, barY, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    renderHUD(ctx, w, h) {
      ctx.save();
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textBaseline = 'top';

      // Top-left vault telemetry
      ctx.textAlign = 'left';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.fillText(`SECTOR // G1067-RM${String(this.currentLevel).padStart(2, '0')}`, 28, 22);
      ctx.fillStyle = 'rgba(130, 222, 255, 0.85)';
      ctx.fillText('TEMP  -196.4 °C', 28, 40);

      // Subtle tutorial instruction banner during active play
      if (this.state === GameState.PLAYING) {
        ctx.textAlign = 'center';
        if (this.currentLevel >= 2) {
          const lockA = this.metronomeA.isLocked();
          const lockB = this.metronomeB.isLocked();
          const dualSynced = this.metronomeA.isSynced() && this.metronomeB.isSynced();
          if (lockA && !lockB) {
            ctx.fillStyle = 'rgba(255, 184, 120, 0.94)';
            ctx.fillText('VALVE A LOCKED — ADJUST VALVE B [Z/X] OR DRAG', w * 0.5, 28);
          } else if (lockB && !lockA) {
            ctx.fillStyle = 'rgba(255, 184, 120, 0.94)';
            ctx.fillText('VALVE B LOCKED — ADJUST VALVE A [Q/E] OR DRAG', w * 0.5, 28);
          } else {
            ctx.fillStyle = dualSynced ? 'rgba(120, 255, 214, 0.94)' : 'rgba(182, 226, 245, 0.74)';
            ctx.fillText(
              dualSynced
                ? 'DUAL CADENCE SYNCHRONIZED — CROSS TO THE EXIT PORTAL'
                : 'ALIGN VALVE A [Q/E] & VALVE B [Z/X] INTO THEIR MINT BANDS',
              w * 0.5,
              28
            );
          }
        } else {
          const synced = this.metronome.isSynced();
          ctx.fillStyle = synced ? 'rgba(120, 255, 214, 0.88)' : 'rgba(182, 226, 245, 0.72)';
          ctx.fillText(
            synced
              ? 'SYNC LOCKED — RIDE THE PLATFORM TO THE EXIT PORTAL'
              : 'DRAG VALVE [Q/E] INTO THE MINT BAND TO SYNC THE PLATFORM',
            w * 0.5,
            28
          );
        }
      }

      // Top-right state & BPM telemetry
      ctx.textAlign = 'right';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.fillText(`STATE // ${this.state}`, w - 28, 22);
      ctx.fillStyle = 'rgba(130, 222, 255, 0.85)';
      ctx.fillText(`${Math.round(this.metronome.getBPM())} BPM  |  ${Math.round(this.fps)} FPS`, w - 28, 40);

      // Subtle bottom control hint during active play
      if (this.state === GameState.PLAYING) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(182, 226, 245, 0.58)';
        ctx.fillText(
          `CYCLE ${String(this.beatCount).padStart(4, '0')}   ·   [A/D or ←/→] MOVE   ·   [W/↑/SPACE] JUMP   ·   [DRAG or Q/E] VALVE   ·   [P] PAUSE`,
          w * 0.5,
          h - 34
        );
      }

      ctx.restore();
    }

    renderTitleOverlay(ctx, cx, h) {
      ctx.save();
      ctx.textAlign = 'center';

      // Subtle title band positioned cleanly below the central dais
      ctx.font = '700 42px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textPrimary;
      ctx.shadowColor = 'rgba(104, 216, 255, 0.45)';
      ctx.shadowBlur = 18;
      ctx.fillText('G1067: CRYO METRONOME', cx, h * 0.81);
      ctx.shadowBlur = 0;

      ctx.font = '14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(182, 226, 245, 0.72)';
      ctx.fillText('PRESS [SPACE] / [ENTER] OR CLICK TO INITIALIZE', cx, h * 0.875);

      ctx.restore();
    }

    renderPausedOverlay(ctx, cx, cy) {
      ctx.save();
      ctx.fillStyle = 'rgba(3, 8, 16, 0.58)';
      ctx.fillRect(0, 0, this.width, this.height);

      ctx.textAlign = 'center';
      ctx.font = '700 32px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textPrimary;
      ctx.fillText('SYSTEM PAUSED', cx, cy - 12);

      ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.fillText('PRESS [P] / [ESC] / [SPACE] TO RESUME   ·   [R] TITLE', cx, cy + 24);
      ctx.restore();
    }

    renderLevelCompleteOverlay(ctx, cx, cy) {
      ctx.save();
      ctx.fillStyle = 'rgba(3, 8, 16, 0.56)';
      ctx.fillRect(0, 0, this.width, this.height);

      ctx.textAlign = 'center';
      ctx.font = '700 34px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = '#8dffe0';
      ctx.shadowColor = 'rgba(110, 255, 212, 0.45)';
      ctx.shadowBlur = 18;
      const isFinal = this.currentLevel === this.levels.length;
      ctx.fillText(
        isFinal ? 'VAULT G1067 CLEARED' : `ROOM ${String(this.currentLevel).padStart(2, '0')} COMPLETE`,
        cx,
        cy - 22
      );
      ctx.shadowBlur = 0;

      ctx.font = '14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(210, 248, 255, 0.88)';
      ctx.fillText(`CYCLES ${String(this.beatCount).padStart(4, '0')}   ·   CADENCE ${Math.round(this.metronome.getBPM())} BPM`, cx, cy + 12);

      ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.fillText(
        isFinal
          ? 'PRESS [SPACE] / [ENTER] OR CLICK TO REPLAY FROM ROOM 01'
          : 'PRESS [SPACE] / [ENTER] OR CLICK FOR NEXT SECTOR',
        cx,
        cy + 44
      );
      ctx.restore();
    }

    renderGameOverOverlay(ctx, cx, cy) {
      ctx.save();
      ctx.fillStyle = 'rgba(3, 8, 16, 0.66)';
      ctx.fillRect(0, 0, this.width, this.height);

      ctx.textAlign = 'center';
      ctx.font = '700 34px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.amberWarn;
      ctx.fillText('STASIS DESYNC', cx, cy - 12);

      ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.fillText('PRESS [SPACE] / [ENTER] TO RESTART', cx, cy + 24);
      ctx.restore();
    }

    loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = clamp(rawDt, 0, CONFIG.MAX_DT);

      if (rawDt > 0) {
        this.fps = lerp(this.fps, 1 / rawDt, 0.08);
      }

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  // Bootstrap once DOM is ready
  const canvas = document.getElementById('gameCanvas');
  if (canvas) {
    window.__CRYO_METRONOME__ = new CryoMetronomeGame(canvas);
  }
})();
