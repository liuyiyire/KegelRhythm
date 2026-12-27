/**
 * Canvas 2D renderer for KegelRhythm — Heavenly Sky, Winding Rhythm Stairway & Articulated Lotus.
 * - Background: uploaded sunlit sky & clouds (assets/sky-bg.jpg) + animated sunbeams & light motes.
 * - Track: 3D perspective winding heavenly stairway transformed into a live rhythm-visualizer ribbon.
 * - Kegel feedback: multi-layered articulated pink-white lotus that smoothly blooms open (relax)
 *   and closes tightly upward into a glowing bud (squeeze / 提肛).
 */

export class CanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 390;
    this.height = 844;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Load pure sunlit sky & clouds background
    this.bgImage = new Image();
    this.bgLoaded = false;
    this.bgImage.onload = () => {
      this.bgLoaded = true;
    };
    this.bgImage.src = `./assets/sky-bg.jpg?v=${Date.now()}`;

    // Optional photorealistic lotus sprite sheet (assets/lotus-frames.png + lotus-frames.json)
    // Automatically takes over from the procedural lotus once generated!
    this.lotusSheet = null;
    this.lotusSheetMeta = null;
    this._loadLotusSpriteSheet();

    // Ambient floating celestial light motes
    this.motes = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      r: 1.2 + (i % 4) * 0.75,
      speed: 0.012 + (i % 5) * 0.005,
      phase: i * 1.3
    }));

    // Ascending lotus-petal sparkles emitted on squeeze & hits
    this.sparkles = [];
    this.lastSparkleSec = 0;

    // Lookahead window in seconds along the winding stairway
    this.lookAheadSec = 3.0;

    this.metrics = {};
    this.resize(canvas.clientWidth || 390, canvas.clientHeight || 844);
  }

  async _loadLotusSpriteSheet() {
    try {
      const res = await fetch('./assets/lotus-frames.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const meta = await res.json();
      if (!meta || !meta.frameCount || !meta.frameWidth || !meta.frameHeight) return;

      const img = new Image();
      img.onload = () => {
        this.lotusSheet = img;
        this.lotusSheetMeta = meta;
      };
      img.src = `./assets/lotus-frames.png?v=${Date.now()}`;
    } catch (_) {
      // Sprite sheet not present yet; gracefully fall back to articulated procedural lotus
    }
  }

  resize(cssWidth, cssHeight) {
    this.width = Math.max(300, cssWidth);
    this.height = Math.max(360, cssHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    const centerX = this.width * 0.5;
    const sunX = this.width * 0.5;
    const sunY = this.height * 0.21;
    const lotusX = this.width * 0.5;
    const lotusY = this.height * 0.615;

    this.metrics = {
      centerX,
      sunX,
      sunY,
      lotusX,
      lotusY,
      lotusScale: Math.min(1.12, Math.max(0.82, this.width / 385)),
      baseHalfWidth: Math.min(64, Math.max(46, this.width * 0.148))
    };
  }

  /**
   * Maps normalized time-ahead ratio (t in [0, 1]) along the winding 3D stairway:
   *   t = 0 -> foreground right at the Lotus target (lotusX, lotusY)
   *   t = 1 -> distant vanishing point entering the glowing sun
   * Uses perspective foreshortening so notes accelerate naturally as they approach!
   */
  _stairSample(t) {
    const w = this.width;
    const h = this.height;
    const m = this.metrics;

    // Perspective depth projection (maps linear time t -> visual screen curve param p)
    const clampedT = Math.max(-0.18, Math.min(1.06, t));
    const depth = Math.max(0.01, 1 + clampedT * 2.95);
    const persp = 1 / depth; // 1.0 at t=0 -> ~0.253 at t=1
    // Normalized curve parameter p in [0, 1] where 0=near lotus, 1=at sun
    const p = (1 - persp) / (1 - 1 / 3.95);

    // Cubic Bezier S-curve descending gracefully from the upper rainbow beam to the floating lotus
    const p0x = m.lotusX;
    const p0y = m.lotusY + 4;
    const p1x = w * 0.20;
    const p1y = h * 0.56;
    const p2x = w * 0.22;
    const p2y = h * 0.34;
    const p3x = w * 0.50;
    const p3y = m.sunY + h * 0.02;

    const u = 1 - p;
    const u2 = u * u;
    const u3 = u2 * u;
    const p2 = p * p;
    const p3 = p2 * p;

    const x = u3 * p0x + 3 * u2 * p * p1x + 3 * u * p2 * p2x + p3 * p3x;
    const y = u3 * p0y + 3 * u2 * p * p1y + 3 * u * p2 * p2y + p3 * p3y;

    // Half-width shrinks cleanly with perspective depth
    const halfWidth = m.baseHalfWidth * Math.pow(persp, 1.38);
    // Riser vertical drop height shrinks with perspective
    const riserH = Math.max(1.2, 17 * Math.pow(persp, 1.6));

    return { x, y, halfWidth, riserH, persp, p };
  }

  render(engine, nowSec, spectrum = null, skyFaceCanvas = null) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    this._drawHeavenlyBackground(ctx, engine, nowSec);
    if (skyFaceCanvas) {
      this._drawSkyFace(ctx, engine, nowSec, skyFaceCanvas);
    }
    this._drawWindingStairway(ctx, engine, nowSec, spectrum);
    this._drawCurvedNotes(ctx, engine, nowSec);
    this._drawTargetHalo(ctx, engine, nowSec);
    if (this.lotusSheet && this.lotusSheetMeta) {
      this._drawSpriteSheetLotus(ctx, engine, nowSec);
    } else {
      this._drawArticulatedLotus(ctx, engine, nowSec);
    }
    this._drawSparkles(ctx, engine, nowSec);
    this._drawJudgementPop(ctx, engine);

    ctx.restore();
  }

  /**
   * Composites the feathered front-camera eyes/nose/mouth into the upper-right sky & clouds
   * with smooth fade-in on face detection and smooth fade-out when tracking is lost.
   */
  _drawSkyFace(ctx, engine, nowSec, skyFace) {
    const skyFaceCanvas = skyFace && skyFace.canvas ? skyFace.canvas : skyFace;
    const rawOpacity = skyFace && typeof skyFace.opacity === 'number' ? skyFace.opacity : 1;
    if (!skyFaceCanvas || rawOpacity <= 0.005) return;

    // Smooth cubic ease for organic emergence / disappearance in the clouds
    const fade = rawOpacity * rawOpacity * (3 - 2 * rawOpacity);

    const { width, height } = this;
    const sq = engine.squeezeIntensity;
    const pulse = engine.beatPulse;

    // Upper-right sky position — cleanly framed above the clouds & right of the sweeping stairway
    const size = Math.min(205, Math.max(150, width * 0.48));
    const cx = width * 0.77;
    const cy = height * 0.305 + Math.sin(nowSec * 1.45) * 4.5 - sq * 5;
    const scale = (0.94 + fade * 0.06) * (1 + pulse * 0.02 + sq * 0.035);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // 1. Soft heavenly cloud halo behind floating facial features
    const halo = ctx.createRadialGradient(0, 0, size * 0.08, 0, 0, size * 0.58);
    halo.addColorStop(0, `rgba(255, 255, 255, ${((0.32 + sq * 0.2) * fade).toFixed(3)})`);
    halo.addColorStop(0.55, `rgba(218, 240, 255, ${((0.16 + sq * 0.1) * fade).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.58, 0, Math.PI * 2);
    ctx.fill();

    // 2. Main feathered eyes/nose/mouth cutout melted translucently into the sky
    ctx.save();
    ctx.globalAlpha = (0.80 + sq * 0.10) * fade;
    ctx.drawImage(skyFaceCanvas, -size / 2, -size / 2, size, size);
    ctx.restore();

    // 3. Subtle backlit sun-screen pass so features glow softly like clouds
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = (0.20 + sq * 0.12) * fade;
    ctx.drawImage(skyFaceCanvas, -size / 2, -size / 2, size, size);
    ctx.restore();

    // 4. Wispy foreground cloud mist grazing the bottom edge so it feels nestled inside the sky
    const mist = ctx.createRadialGradient(0, size * 0.32, 6, 0, size * 0.32, size * 0.42);
    mist.addColorStop(0, `rgba(255, 255, 255, ${(0.36 * fade).toFixed(3)})`);
    mist.addColorStop(0.65, `rgba(240, 249, 255, ${(0.12 * fade).toFixed(3)})`);
    mist.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.arc(0, size * 0.32, size * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ==================== 1. HEAVENLY SKY & SUN BACKGROUND ====================

  _drawHeavenlyBackground(ctx, engine, nowSec) {
    const { width, height, metrics } = this;

    if (this.bgLoaded && this.bgImage.naturalWidth > 0) {
      // Cover-fit sky-bg.jpg seamlessly
      const imgRatio = this.bgImage.naturalWidth / this.bgImage.naturalHeight;
      const viewRatio = width / height;
      let drawW = width;
      let drawH = height;
      let offsetX = 0;
      let offsetY = 0;

      if (viewRatio > imgRatio) {
        drawH = width / imgRatio;
        offsetY = (height - drawH) * 0.35;
      } else {
        drawW = height * imgRatio;
        offsetX = (width - drawW) * 0.5;
      }
      ctx.drawImage(this.bgImage, offsetX, offsetY, drawW, drawH);
    } else {
      // Crisp fallback blue sky + clouds gradient while image loads
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#1382f6');
      sky.addColorStop(0.45, '#6fc2ff');
      sky.addColorStop(0.8, '#daf1ff');
      sky.addColorStop(1, '#ffffff');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
    }

    // Living prismatic rainbow beam shining down from clouds onto the floating lotus
    const sq = engine.squeezeIntensity;
    const pulse = engine.beatPulse;
    const beamTopX = metrics.sunX;
    const beamTopY = height * 0.16;
    const beamBotY = metrics.lotusY + 34 * metrics.lotusScale;
    const halfSpread = width * (0.28 + sq * 0.06 + pulse * 0.02);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rainbowGrad = ctx.createLinearGradient(
      beamTopX - halfSpread,
      beamBotY,
      beamTopX + halfSpread,
      beamBotY
    );
    rainbowGrad.addColorStop(0, 'rgba(72, 230, 145, 0)');
    rainbowGrad.addColorStop(0.18, `rgba(92, 236, 152, ${(0.18 + sq * 0.12).toFixed(3)})`);
    rainbowGrad.addColorStop(0.38, `rgba(255, 245, 130, ${(0.22 + sq * 0.14).toFixed(3)})`);
    rainbowGrad.addColorStop(0.54, `rgba(170, 238, 255, ${(0.22 + sq * 0.12).toFixed(3)})`);
    rainbowGrad.addColorStop(0.72, `rgba(255, 175, 235, ${(0.20 + sq * 0.14).toFixed(3)})`);
    rainbowGrad.addColorStop(0.88, `rgba(110, 145, 255, ${(0.16 + sq * 0.10).toFixed(3)})`);
    rainbowGrad.addColorStop(1, 'rgba(110, 145, 255, 0)');

    ctx.beginPath();
    ctx.moveTo(beamTopX, beamTopY);
    ctx.lineTo(beamTopX - halfSpread, beamBotY);
    ctx.lineTo(beamTopX + halfSpread, beamBotY);
    ctx.closePath();
    ctx.fillStyle = rainbowGrad;
    ctx.fill();
    ctx.restore();

    // Soft floating heavenly sparkles drifting upward inside the rainbow light
    for (let idx = 0; idx < this.motes.length; idx++) {
      const m = this.motes[idx];
      const yPos = ((m.y - nowSec * m.speed) % 1 + 1) % 1;
      const xPos = m.x + Math.sin(nowSec * 0.8 + m.phase) * 0.02;
      const twinkle = 0.30 + 0.52 * (0.5 + 0.5 * Math.sin(nowSec * 2.4 + m.phase));
      ctx.beginPath();
      ctx.arc(xPos * width, yPos * height, m.r * 1.1, 0, Math.PI * 2);
      ctx.fillStyle = idx % 3 === 0
        ? `rgba(255, 252, 190, ${twinkle.toFixed(3)})`
        : idx % 3 === 1
          ? `rgba(255, 205, 240, ${twinkle.toFixed(3)})`
          : `rgba(255, 255, 255, ${twinkle.toFixed(3)})`;
      ctx.fill();
    }
  }

  // ==================== 2. WINDING 3D STAIRWAY RHYTHM RIBBON ====================

  _drawWindingStairway(ctx, engine, nowSec, spectrum) {
    const stepCount = 46;
    const bpm = (engine.song && engine.song.bpm) || 92;
    const beatsPerSec = bpm / 60;
    const scrollPhase = engine.state === 'playing'
      ? (engine.currentTime * beatsPerSec * 2) % 1
      : (nowSec * 0.55) % 1;

    // 2A. Soft luminous ribbon glow behind the winding stairway
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const s = this._stairSample(i / 40);
      const x = s.x - s.halfWidth * 1.16;
      if (i === 0) ctx.moveTo(x, s.y);
      else ctx.lineTo(x, s.y);
    }
    for (let i = 40; i >= 0; i--) {
      const s = this._stairSample(i / 40);
      ctx.lineTo(s.x + s.halfWidth * 1.16, s.y);
    }
    ctx.closePath();
    const ribbonGlow = ctx.createLinearGradient(0, this.metrics.sunY, 0, this.metrics.lotusY);
    ribbonGlow.addColorStop(0, 'rgba(255, 248, 175, 0.48)');
    ribbonGlow.addColorStop(0.5, `rgba(176, 246, 255, ${0.26 + engine.squeezeIntensity * 0.14})`);
    ribbonGlow.addColorStop(1, 'rgba(255, 190, 232, 0.34)');
    ctx.fillStyle = ribbonGlow;
    ctx.fill();
    ctx.restore();

    // 2B. Draw 3D stair steps from far (sun) -> near (lotus) for correct painter's order
    for (let i = stepCount; i >= 0; i--) {
      const tFar = (i + 1 - scrollPhase) / stepCount;
      const tNear = (i - scrollPhase) / stepCount;
      if (tNear < -0.04 || tFar > 1.03) continue;

      const sFar = this._stairSample(Math.min(1, Math.max(-0.04, tFar)));
      const sNear = this._stairSample(Math.min(1, Math.max(-0.04, tNear)));

      // Live audio visualizer energy for this step
      let energy = 0;
      if (spectrum && spectrum.length > 0) {
        const specIdx = Math.min(spectrum.length - 1, Math.floor((1 - Math.max(0, tNear)) * spectrum.length));
        energy = spectrum[specIdx] || 0;
      } else {
        // Gentle idle breathing ripple along the ribbon
        energy = 0.16 + 0.14 * Math.sin(nowSec * 3.2 - i * 0.35);
      }

      const eqExpand = 1 + energy * 0.18 + engine.beatPulse * 0.04;
      const wFar = sFar.halfWidth * eqExpand;
      const wNear = sNear.halfWidth * eqExpand;

      // Subtle rhythm elevation bounce
      const liftY = energy * 3.5 * sNear.persp;
      const fadeFar = Math.min(1, Math.max(0, (1.03 - tNear) * 5.2));
      const fadeNear = Math.min(1, Math.max(0, (tNear + 0.05) * 10));
      const alpha = fadeFar * fadeNear * 0.68;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Step front vertical riser (pond jade-teal sheen)
      const riserGrad = ctx.createLinearGradient(
        sNear.x - wNear,
        sNear.y - liftY,
        sNear.x + wNear,
        sNear.y + sNear.riserH - liftY
      );
      const highlightBoost = Math.round(energy * 26);
      riserGrad.addColorStop(0, `rgb(${112 + highlightBoost}, ${186 + highlightBoost}, ${196 + Math.min(45, highlightBoost)})`);
      riserGrad.addColorStop(0.45, `rgb(${182 + Math.min(48, highlightBoost)}, ${226 + Math.min(28, highlightBoost)}, 222)`);
      riserGrad.addColorStop(1, `rgb(${132 + highlightBoost}, ${198 + highlightBoost}, ${194 + Math.min(42, highlightBoost)})`);

      ctx.beginPath();
      ctx.moveTo(sNear.x - wNear, sNear.y - liftY);
      ctx.lineTo(sNear.x + wNear, sNear.y - liftY);
      ctx.lineTo(sNear.x + wNear, sNear.y + sNear.riserH - liftY);
      ctx.lineTo(sNear.x - wNear, sNear.y + sNear.riserH - liftY);
      ctx.closePath();
      ctx.fillStyle = riserGrad;
      ctx.fill();

      // Step top warm sunlit golden-cream tread
      const treadGrad = ctx.createLinearGradient(
        sFar.x - wFar,
        sFar.y - liftY,
        sNear.x + wNear,
        sNear.y - liftY
      );
      treadGrad.addColorStop(0, 'rgba(255, 252, 224, 0.94)');
      treadGrad.addColorStop(0.5, '#fffef4');
      treadGrad.addColorStop(1, energy > 0.45 ? '#ffe0f4' : '#f4fffb');

      ctx.beginPath();
      ctx.moveTo(sFar.x - wFar, sFar.y - liftY);
      ctx.lineTo(sFar.x + wFar, sFar.y - liftY);
      ctx.lineTo(sNear.x + wNear, sNear.y - liftY);
      ctx.lineTo(sNear.x - wNear, sNear.y - liftY);
      ctx.closePath();
      ctx.fillStyle = treadGrad;
      ctx.fill();

      // Crisp golden-white front lip edge of each stair
      ctx.beginPath();
      ctx.moveTo(sNear.x - wNear, sNear.y - liftY);
      ctx.lineTo(sNear.x + wNear, sNear.y - liftY);
      ctx.strokeStyle = energy > 0.4
        ? `rgba(255, 232, 84, ${0.65 + energy * 0.35})`
        : 'rgba(255, 248, 198, 0.88)';
      ctx.lineWidth = Math.max(0.7, 1.5 * sNear.persp);
      ctx.stroke();

      // Side rhythm-equalizer golden light bars flanking every other stair step
      if (energy > 0.14 && i % 2 === 0 && sNear.persp > 0.3) {
        const barLen = (4 + energy * 24) * sNear.persp;
        const barAlpha = Math.min(0.9, energy * 0.9);
        ctx.strokeStyle = `rgba(255, 242, 110, ${barAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, 2.6 * sNear.persp);
        ctx.lineCap = 'round';
        ctx.beginPath();
        // Left visualizer whisker
        ctx.moveTo(sNear.x - wNear - 3 * sNear.persp, sNear.y - liftY);
        ctx.lineTo(sNear.x - wNear - 3 * sNear.persp - barLen, sNear.y - liftY);
        // Right visualizer whisker
        ctx.moveTo(sNear.x + wNear + 3 * sNear.persp, sNear.y - liftY);
        ctx.lineTo(sNear.x + wNear + 3 * sNear.persp + barLen, sNear.y - liftY);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  // ==================== 3. CURVED RHYTHM NOTES ON THE STAIRWAY ====================

  _drawCurvedNotes(ctx, engine, nowSec) {
    if (!engine.notes || engine.notes.length === 0) return;

    const now = engine.currentTime;
    const lookAhead = this.lookAheadSec;

    // Sort far-to-near so nearer notes overlap farther ones naturally
    const visibleNotes = [];
    for (const note of engine.notes) {
      if (note.status === 'completed' && note.type === 'tap') continue;
      const headT = (note.startTime - now) / lookAhead;
      const tailT = (note.endTime - now) / lookAhead;
      if (tailT < -0.06 || headT > 1.02) continue;
      visibleNotes.push({ note, headT, tailT });
    }
    visibleNotes.sort((a, b) => b.headT - a.headT);

    for (const { note, headT, tailT } of visibleNotes) {
      const isHolding = note.status === 'holding';
      const isMissed = note.status === 'missed';
      const isCompleted = note.status === 'completed';

      let startT = headT;
      if (isHolding || (isCompleted && note.type === 'hold')) {
        startT = Math.max(0, startT);
      }
      const endT = Math.min(1.0, tailT);
      if (isCompleted && endT <= 0.01) continue;

      ctx.save();
      if (isMissed) ctx.globalAlpha = 0.3;

      if (note.type === 'hold') {
        const clampedStart = Math.max(-0.04, Math.min(1, startT));
        const clampedEnd = Math.max(clampedStart + 0.015, Math.min(1, endT));

        // Sample points along the winding stair ribbon from start to end
        const segs = Math.max(8, Math.ceil((clampedEnd - clampedStart) * 38));
        const leftPts = [];
        const rightPts = [];

        for (let i = 0; i <= segs; i++) {
          const t = clampedStart + ((clampedEnd - clampedStart) * i) / segs;
          const s = this._stairSample(t);
          const w = s.halfWidth * (isHolding ? 0.88 : 0.80);
          leftPts.push({ x: s.x - w, y: s.y - 2 * s.persp });
          rightPts.push({ x: s.x + w, y: s.y - 2 * s.persp });
        }

        // Draw luminous lotus-pink & pearl-gold curved hold ribbon hugging the stairway!
        ctx.beginPath();
        ctx.moveTo(leftPts[0].x, leftPts[0].y);
        for (let i = 1; i < leftPts.length; i++) {
          ctx.lineTo(leftPts[i].x, leftPts[i].y);
        }
        for (let i = rightPts.length - 1; i >= 0; i--) {
          ctx.lineTo(rightPts[i].x, rightPts[i].y);
        }
        ctx.closePath();

        const firstSample = this._stairSample(clampedStart);
        const lastSample = this._stairSample(clampedEnd);
        const ribGrad = ctx.createLinearGradient(
          lastSample.x,
          lastSample.y,
          firstSample.x,
          firstSample.y
        );
        if (isHolding) {
          ribGrad.addColorStop(0, 'rgba(255, 242, 118, 0.85)');
          ribGrad.addColorStop(0.45, 'rgba(255, 62, 166, 0.94)');
          ribGrad.addColorStop(1, 'rgba(228, 12, 92, 0.98)');
        } else {
          ribGrad.addColorStop(0, 'rgba(255, 236, 152, 0.78)');
          ribGrad.addColorStop(0.5, 'rgba(255, 96, 184, 0.88)');
          ribGrad.addColorStop(1, 'rgba(232, 26, 126, 0.95)');
        }

        ctx.save();
        ctx.shadowColor = isHolding ? 'rgba(255, 232, 66, 0.92)' : 'rgba(255, 58, 166, 0.65)';
        ctx.shadowBlur = isHolding ? 20 : 12;
        ctx.fillStyle = ribGrad;
        ctx.fill();
        ctx.restore();

        // Luminous golden-yellow edge piping along both sides of the ribbon
        ctx.strokeStyle = isHolding ? 'rgba(255, 248, 92, 0.98)' : 'rgba(255, 240, 130, 0.88)';
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Leading cap pill ("夹" / "CLAMP" / "締" / "ขมิบ")
        if (clampedStart < 0.92) {
          const holdLabels = { zh: note.label || '夹', en: 'CLAMP', ja: '締', th: 'ขมิบ' };
          this._drawNoteCap(ctx, firstSample, holdLabels[engine.lang] || '夹', isHolding, false);
        }
      } else {
        // Quick Pulse ("收" / "LIFT" / "収" / "ยก")
        if (startT >= -0.05 && startT <= 0.96) {
          const s = this._stairSample(startT);
          const tapLabels = { zh: note.label || '收', en: 'LIFT', ja: '収', th: 'ยก' };
          this._drawNoteCap(ctx, s, tapLabels[engine.lang] || '收', false, true);
        }
      }

      ctx.restore();
    }

    // Emit soft ascending light sparkles while holding a note
    if (engine.state === 'playing' && (engine.isPressed || engine.squeezeIntensity > 0.55)) {
      if (nowSec - this.lastSparkleSec > 0.085) {
        this.lastSparkleSec = nowSec;
        const m = this.metrics;
        this.sparkles.push({
          x: m.lotusX + (Math.random() - 0.5) * 90,
          y: m.lotusY - 8 + (Math.random() - 0.5) * 24,
          vx: (Math.random() - 0.5) * 18,
          vy: -42 - Math.random() * 48,
          r: 1.8 + Math.random() * 2.8,
          born: nowSec,
          life: 0.9 + Math.random() * 0.55,
          pink: Math.random() > 0.45
        });
      }
    }
  }

  _drawNoteCap(ctx, sample, label, isHolding, isTap) {
    // Unboxed glowing rainbow-aura note marker (no modern rounded pill button)
    const scale = Math.max(0.28, sample.persp);
    const radius = Math.max(11, (isTap ? 18 : 22) * Math.pow(scale, 0.85));
    const cx = sample.x;
    const cy = sample.y - 2 * scale;

    ctx.save();
    const aura = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius * 1.45);
    if (isTap) {
      aura.addColorStop(0, 'rgba(255, 255, 220, 0.96)');
      aura.addColorStop(0.55, 'rgba(255, 230, 92, 0.72)');
      aura.addColorStop(1, 'rgba(255, 230, 92, 0)');
    } else if (isHolding) {
      aura.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      aura.addColorStop(0.5, 'rgba(255, 128, 212, 0.82)');
      aura.addColorStop(1, 'rgba(255, 128, 212, 0)');
    } else {
      aura.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      aura.addColorStop(0.52, 'rgba(255, 168, 225, 0.74)');
      aura.addColorStop(1, 'rgba(180, 224, 255, 0)');
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2);
    ctx.fill();

    if (scale > 0.34) {
      const fontSize = Math.max(13, Math.round(22 * Math.pow(scale, 0.82)));
      ctx.font = `900 ${fontSize}px "STKaiti", "KaiTi", "Songti SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2.6, 4.2 * scale);
      ctx.strokeStyle = isTap ? '#ffffff' : '#fff038';
      ctx.strokeText(label, cx, cy + 0.5);
      ctx.fillStyle = isTap ? '#0e26e8' : '#dc0a0a';
      ctx.fillText(label, cx, cy + 0.5);
    }
    ctx.restore();
  }

  // ==================== 4. TARGET HALO & HOLD PROGRESS RING ====================

  _drawTargetHalo(ctx, engine, nowSec) {
    const m = this.metrics;
    const cx = m.lotusX;
    const cy = m.lotusY;
    const sq = engine.squeezeIntensity;
    const pulse = engine.beatPulse;
    const ringR = 80 * m.lotusScale * (1 - sq * 0.08 + pulse * 0.025);

    // Soft radiant aura behind the lotus
    const aura = ctx.createRadialGradient(cx, cy - sq * 8, 8, cx, cy - sq * 8, ringR * 1.55);
    aura.addColorStop(0, `rgba(255, 245, 210, ${0.42 + sq * 0.34})`);
    aura.addColorStop(0.5, `rgba(255, 198, 224, ${0.26 + sq * 0.24})`);
    aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy - sq * 8, ringR * 1.55, 0, Math.PI * 2);
    ctx.fill();

    // Expanding hit burst ripples
    for (const burst of engine.bursts) {
      const age = engine.currentTime - burst.time;
      const t = Math.min(1, Math.max(0, age / 0.58));
      const r = ringR + t * 52;
      const alpha = (1 - t) * 0.72 * burst.intensity;

      ctx.beginPath();
      ctx.arc(cx, cy - sq * 8, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 232, 245, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.6 * (1 - t) + 0.6;
      ctx.stroke();
    }

    // Subtle circular pure-white guide halo around the lotus
    ctx.beginPath();
    ctx.arc(cx, cy - sq * 6, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.52 + sq * 0.42})`;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Hold progress luminous pure-white & pastel iridescent arc wrapping around the closing lotus
    let arcProgress = 0;
    if (engine.activeHoldNote && engine.activeHoldNote.status === 'holding') {
      arcProgress = engine.activeHoldNote.holdProgress;
    } else if (engine.mode === 'guide') {
      const holdingGuide = engine.notes.find((n) => n.status === 'holding');
      if (holdingGuide) arcProgress = holdingGuide.holdProgress;
    } else if (engine.state === 'idle') {
      arcProgress = 0.26 + 0.08 * Math.sin(nowSec * 1.7);
    }

    if (arcProgress > 0.005) {
      ctx.save();
      const arcGrad = ctx.createLinearGradient(cx - ringR, cy - ringR, cx + ringR, cy + ringR);
      arcGrad.addColorStop(0, '#ffffff');
      arcGrad.addColorStop(0.28, '#d4f5ff');
      arcGrad.addColorStop(0.55, '#ffd8f5');
      arcGrad.addColorStop(0.8, '#dcffe8');
      arcGrad.addColorStop(1, '#ffffff');
      ctx.shadowColor = 'rgba(255, 255, 255, 0.96)';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(cx, cy - sq * 6, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * arcProgress);
      ctx.strokeStyle = arcGrad;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }
  }

  // ==================== 5A. PHOTOREALISTIC SPRITE-SHEET LOTUS ====================

  /**
   * Renders the photorealistic lotus blooming/closing sequence from assets/lotus-frames.png.
   * Uses smooth dual-frame cross-fade interpolation between adjacent frames so 6-8 frames
   * animate like silky 60fps video synced to pelvic floor contraction.
   */
  _drawSpriteSheetLotus(ctx, engine, nowSec) {
    const m = this.metrics;
    const meta = this.lotusSheetMeta;
    const sq = Math.max(0, Math.min(1, engine.squeezeIntensity));
    const close = sq * sq * (3 - 2 * sq);

    const exactIdx = close * (meta.frameCount - 1);
    const idxA = Math.floor(exactIdx);
    const idxB = Math.min(meta.frameCount - 1, idxA + 1);
    const blend = exactIdx - idxA;

    const floatY = Math.sin(nowSec * 2.0) * 2.5;
    const liftY = -close * 14;
    const drawSize = 258 * m.lotusScale * (1 + engine.beatPulse * 0.024);
    const fw = meta.frameWidth;
    const fh = meta.frameHeight;

    const drawCurrentLotus = (size, alphaScale) => {
      ctx.globalAlpha = (idxA === idxB ? 1 : 1 - blend * 0.55) * alphaScale;
      ctx.drawImage(
        this.lotusSheet,
        idxA * fw, 0, fw, fh,
        -size / 2, -size * 0.58, size, size
      );
      if (idxB !== idxA && blend > 0.01) {
        ctx.globalAlpha = blend * alphaScale;
        ctx.drawImage(
          this.lotusSheet,
          idxB * fw, 0, fw, fh,
          -size / 2, -size * 0.58, size, size
        );
      }
    };

    ctx.save();
    ctx.translate(m.lotusX, m.lotusY + floatY + liftY);

    // 1. Soft sunlit cloud cushion glow beneath the floating lotus (pure sky backdrop)
    const cloudBaseY = drawSize * 0.28;
    const shimmer = ctx.createRadialGradient(0, cloudBaseY, 6, 0, cloudBaseY, drawSize * 0.52);
    shimmer.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    shimmer.addColorStop(0.55, 'rgba(220, 240, 255, 0.32)');
    shimmer.addColorStop(1, 'rgba(220, 240, 255, 0)');
    ctx.fillStyle = shimmer;
    ctx.beginPath();
    ctx.ellipse(0, cloudBaseY, drawSize * 0.52, drawSize * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Pure White & Soft Pastel Iridescent Rainbow GLOW driven by steepening K-line hold curve (85% peak brightness)
    const rawCharge = Math.max(0, Math.min(1, engine.glowCharge || 0));
    const glowIntensity = rawCharge * 0.85;
    const pulseWave = 0.5 + 0.5 * Math.sin(nowSec * 6.5);

    if (glowIntensity > 0.025) {
      // Soft rotating pure-white + faint pastel rainbow prismatic rays behind the lotus
      const pastelColors = [
        [255, 210, 238], // soft rose pink
        [255, 244, 198], // faint warm cream
        [198, 252, 224], // pale mint
        [192, 238, 255], // sky aqua
        [222, 206, 255], // soft lavender
        [255, 255, 255]  // pure white
      ];
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(0, -10);
      ctx.rotate(nowSec * 0.32);
      const rayCount = 12;
      const rayLen = drawSize * (0.58 + glowIntensity * 0.50 + pulseWave * 0.05);
      for (let i = 0; i < rayCount; i++) {
        const [r, g, b] = pastelColors[i % pastelColors.length];
        ctx.save();
        ctx.rotate((i / rayCount) * Math.PI * 2);
        const rayGrad = ctx.createLinearGradient(0, 0, rayLen, 0);
        rayGrad.addColorStop(0, `rgba(255, 255, 255, ${(glowIntensity * 0.48).toFixed(3)})`);
        rayGrad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(glowIntensity * 0.25).toFixed(3)})`);
        rayGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(rayLen, -15 - glowIntensity * 8);
        ctx.lineTo(rayLen, 15 + glowIntensity * 8);
        ctx.lineTo(0, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Pure white core + faint iridescent pastel rainbow halo behind the lotus (85% peak brightness)
    const haloR = drawSize * (0.56 + glowIntensity * 0.42 + pulseWave * glowIntensity * 0.04);
    const baseGlow = ctx.createRadialGradient(0, -8, 10, 0, -8, haloR);
    baseGlow.addColorStop(0, `rgba(255, 255, 255, ${(0.56 + glowIntensity * 0.29).toFixed(3)})`);
    baseGlow.addColorStop(0.36, `rgba(255, 255, 255, ${(0.20 + glowIntensity * 0.42).toFixed(3)})`);
    baseGlow.addColorStop(0.58, `rgba(196, 240, 255, ${(0.06 + glowIntensity * 0.24).toFixed(3)})`);
    baseGlow.addColorStop(0.78, `rgba(246, 206, 255, ${(0.04 + glowIntensity * 0.19).toFixed(3)})`);
    baseGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = baseGlow;
    ctx.beginPath();
    ctx.arc(0, -8, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Delicate faint pastel rainbow ring shimmer around the closing lotus
    if (glowIntensity > 0.06) {
      const ringRadius = drawSize * (0.37 + glowIntensity * 0.13);
      const iridGrad = ctx.createLinearGradient(-ringRadius, -ringRadius, ringRadius, ringRadius);
      iridGrad.addColorStop(0, `rgba(255, 198, 236, ${(glowIntensity * 0.36).toFixed(3)})`);
      iridGrad.addColorStop(0.25, `rgba(255, 246, 188, ${(glowIntensity * 0.30).toFixed(3)})`);
      iridGrad.addColorStop(0.5, `rgba(186, 252, 224, ${(glowIntensity * 0.32).toFixed(3)})`);
      iridGrad.addColorStop(0.75, `rgba(186, 232, 255, ${(glowIntensity * 0.36).toFixed(3)})`);
      iridGrad.addColorStop(1, `rgba(222, 198, 255, ${(glowIntensity * 0.36).toFixed(3)})`);
      ctx.strokeStyle = iridGrad;
      ctx.lineWidth = 3.5 + glowIntensity * 4.5;
      ctx.filter = 'blur(5px)';
      ctx.beginPath();
      ctx.arc(0, -8, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.filter = 'none';
    }
    ctx.restore();

    // 3. Ascending stacked translucent ghost-lotus echoes rising into the rainbow beam!
    const ghosts = [
      { dy: -drawSize * (0.48 + close * 0.16), sc: 0.58, alpha: 0.17 + glowIntensity * 0.14 },
      { dy: -drawSize * (0.27 + close * 0.10), sc: 0.76, alpha: 0.30 + glowIntensity * 0.18 }
    ];
    for (const g of ghosts) {
      ctx.save();
      ctx.translate(0, g.dy + Math.sin(nowSec * 2.0 + g.dy) * 2);
      ctx.filter = glowIntensity > 0.08
        ? `brightness(${(1.18 + glowIntensity * 0.18).toFixed(2)}) drop-shadow(0 0 ${(10 * glowIntensity).toFixed(1)}px rgba(255,255,255,0.78))`
        : 'brightness(1.2) saturate(0.86) blur(0.6px)';
      drawCurrentLotus(drawSize * g.sc, g.alpha);
      ctx.filter = 'none';
      ctx.restore();
    }

    // 4. Main foreground photorealistic lotus with steepening pure-white + faint iridescent glow (85% peak)
    if (glowIntensity > 0.03) {
      const whiteBlur = (6 + glowIntensity * 22 + pulseWave * glowIntensity * 4).toFixed(1);
      const iridBlur = (4 + glowIntensity * 14).toFixed(1);
      const whiteAlpha = Math.min(0.82, 0.25 + glowIntensity * 0.68).toFixed(2);
      const iridAlpha = Math.min(0.56, glowIntensity * 0.65).toFixed(2);
      ctx.filter = `saturate(${(1.2 + glowIntensity * 0.15).toFixed(2)}) brightness(${(1.04 + glowIntensity * 0.15).toFixed(2)}) drop-shadow(0 0 ${whiteBlur}px rgba(255, 255, 255, ${whiteAlpha})) drop-shadow(0 0 ${iridBlur}px rgba(206, 232, 255, ${iridAlpha}))`;
    } else {
      ctx.filter = 'saturate(1.2) brightness(1.04)';
    }
    drawCurrentLotus(drawSize, 1.0);
    ctx.filter = 'none';

    ctx.restore();
  }

  // ==================== 5B. ARTICULATED BLOOMING & CLOSING LOTUS (FALLBACK) ====================

  /**
   * Draws a lush pink-white lotus matching reference image 3.
   * squeeze = 0 -> wide blooming lotus (放松盛开), golden yellow stamens exposed.
   * squeeze = 1 -> petals fold upward & inward tightly into a glowing lotus bud (夹紧闭合).
   */
  _drawArticulatedLotus(ctx, engine, nowSec) {
    const m = this.metrics;
    const sq = Math.max(0, Math.min(1, engine.squeezeIntensity));
    // Smooth cubic ease for organic botanical motion
    const close = sq * sq * (3 - 2 * sq);
    const open = 1 - close;

    const floatY = Math.sin(nowSec * 2.0) * 2.5;
    const liftY = -close * 13; // subtle upward pelvic lift ("提")
    const scale = m.lotusScale * (1 + engine.beatPulse * 0.025);

    ctx.save();
    ctx.translate(m.lotusX, m.lotusY + 12 + floatY + liftY);
    ctx.scale(scale, scale);

    // --- Layer 1: Back upper pale rose-lilac petals (7 petals) ---
    const backPetals = [
      { openAng: -0.78, closeAng: -0.22, len: 64, wid: 20, alpha: 0.78 },
      { openAng: -0.52, closeAng: -0.14, len: 70, wid: 21, alpha: 0.84 },
      { openAng: -0.26, closeAng: -0.07, len: 74, wid: 22, alpha: 0.88 },
      { openAng: 0.0,   closeAng: 0.0,   len: 77, wid: 23, alpha: 0.92 },
      { openAng: 0.26,  closeAng: 0.07,  len: 74, wid: 22, alpha: 0.88 },
      { openAng: 0.52,  closeAng: 0.14,  len: 70, wid: 21, alpha: 0.84 },
      { openAng: 0.78,  closeAng: 0.22,  len: 64, wid: 20, alpha: 0.78 }
    ];
    for (const p of backPetals) {
      const ang = this._lerp(p.openAng, p.closeAng, close);
      const len = p.len * this._lerp(0.95, 1.12, close);
      const wid = p.wid * this._lerp(1.0, 0.82, close);
      this._drawLotusPetal(ctx, 0, -6, ang, len, wid, 'back', p.alpha);
    }

    // --- Layer 2: Golden yellow stamens (visible when blooming, tucked in when closing) ---
    const stamenVisibility = Math.max(0.05, open * 1.15 - 0.1);
    if (stamenVisibility > 0.05) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, stamenVisibility);
      const stamenSpread = this._lerp(30, 8, close);
      const stamenH = this._lerp(24, 34, close);

      // Soft golden center glow
      const glow = ctx.createRadialGradient(0, -18, 2, 0, -18, 28);
      glow.addColorStop(0, 'rgba(255, 240, 120, 0.9)');
      glow.addColorStop(0.6, 'rgba(255, 214, 92, 0.35)');
      glow.addColorStop(1, 'rgba(255, 214, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -18, 28, 0, Math.PI * 2);
      ctx.fill();

      // Delicate individual golden yellow stamen filaments
      const filamentCount = 24;
      for (let i = 0; i < filamentCount; i++) {
        const norm = (i / (filamentCount - 1)) * 2 - 1; // -1..1
        const baseX = norm * stamenSpread * 0.55;
        const tipX = norm * stamenSpread;
        const tipY = -14 - stamenH * (0.68 + 0.32 * (1 - Math.abs(norm)));

        ctx.beginPath();
        ctx.moveTo(baseX, -8);
        ctx.quadraticCurveTo(baseX * 1.1, tipY * 0.55, tipX, tipY);
        ctx.strokeStyle = i % 2 === 0 ? '#ffe44d' : '#ffcf2b';
        ctx.lineWidth = 1.45;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Tiny bright pollen anther dot at filament tip
        ctx.beginPath();
        ctx.arc(tipX, tipY, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff59d';
        ctx.fill();
      }
      ctx.restore();
    }

    // --- Layer 3: Mid wide sweeping side petals (6 dramatic articulating petals) ---
    const midPetals = [
      { openAng: -1.32, closeAng: -0.34, len: 86, wid: 26, yOff: 0 },
      { openAng: 1.32,  closeAng: 0.34,  len: 86, wid: 26, yOff: 0 },
      { openAng: -0.98, closeAng: -0.24, len: 80, wid: 25, yOff: -3 },
      { openAng: 0.98,  closeAng: 0.24,  len: 80, wid: 25, yOff: -3 },
      { openAng: -0.58, closeAng: -0.14, len: 72, wid: 25, yOff: -4 },
      { openAng: 0.58,  closeAng: 0.14,  len: 72, wid: 25, yOff: -4 }
    ];
    for (const p of midPetals) {
      const ang = this._lerp(p.openAng, p.closeAng, close);
      const len = p.len * this._lerp(1.0, 1.06, close);
      const wid = p.wid * this._lerp(1.0, 0.86, close);
      this._drawLotusPetal(ctx, 0, p.yOff, ang, len, wid, 'mid', 0.96);
    }

    // --- Layer 4: Outer drooping lower petals (blooming wide downward -> lifting up to wrap bud!) ---
    const lowerPetals = [
      { openAng: -2.02, closeAng: -0.46, len: 76, wid: 25 },
      { openAng: 2.02,  closeAng: 0.46,  len: 76, wid: 25 },
      { openAng: -2.48, closeAng: -0.28, len: 68, wid: 24 },
      { openAng: 2.48,  closeAng: 0.28,  len: 68, wid: 24 }
    ];
    for (const p of lowerPetals) {
      const ang = this._lerp(p.openAng, p.closeAng, close);
      const len = p.len * this._lerp(1.0, 1.05, close);
      const wid = p.wid * this._lerp(1.0, 0.82, close);
      this._drawLotusPetal(ctx, 0, 5 - close * 6, ang, len, wid, 'lower', 0.94);
    }

    // --- Layer 5: Front embracing center cup petals (close tightly over center on squeeze) ---
    const frontCup = [
      { openAng: -0.34, closeAng: -0.10, len: 50, wid: 23 },
      { openAng: 0.34,  closeAng: 0.10,  len: 50, wid: 23 },
      { openAng: 0.0,   closeAng: 0.0,   len: 46, wid: 25 }
    ];
    for (const p of frontCup) {
      const ang = this._lerp(p.openAng, p.closeAng, close);
      const len = p.len * this._lerp(0.92, 1.48, close);
      const wid = p.wid * this._lerp(1.05, 0.84, close);
      this._drawLotusPetal(ctx, 0, 4 - close * 5, ang, len, wid, 'front', 0.98);
    }

    // Luminous bud-tip glow when tightly squeezed
    if (close > 0.25) {
      const tipGlow = ctx.createRadialGradient(0, -56, 2, 0, -56, 36 * close);
      tipGlow.addColorStop(0, `rgba(255, 255, 255, ${(close * 0.72).toFixed(3)})`);
      tipGlow.addColorStop(0.5, `rgba(255, 196, 224, ${(close * 0.42).toFixed(3)})`);
      tipGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(0, -56, 36 * close, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Renders a single translucent pink-white lotus petal with pointed tip and subtle veins.
   * Angle 0 points straight UP (0, -len).
   */
  _drawLotusPetal(ctx, ox, oy, angle, length, halfWidth, layerType, alpha = 1) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;

    // Classic pointed lotus petal silhouette
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(
      -halfWidth * 1.15, -length * 0.28,
      -halfWidth * 0.88, -length * 0.76,
      0, -length
    );
    ctx.bezierCurveTo(
      halfWidth * 0.88, -length * 0.76,
      halfWidth * 1.15, -length * 0.28,
      0, 0
    );
    ctx.closePath();

    // Rich rose-pink to pearl-white gradient modeled on uploaded lotus.png
    const grad = ctx.createLinearGradient(0, 0, 0, -length);
    if (layerType === 'back') {
      grad.addColorStop(0, '#f08db6');
      grad.addColorStop(0.45, '#fbd6e6');
      grad.addColorStop(1, '#f8eef8');
    } else if (layerType === 'lower') {
      grad.addColorStop(0, '#ee6fa3');
      grad.addColorStop(0.42, '#f9b7d4');
      grad.addColorStop(0.82, '#fde4ef');
      grad.addColorStop(1, '#fff6fb');
    } else if (layerType === 'front') {
      grad.addColorStop(0, '#ec6d9f');
      grad.addColorStop(0.35, '#f8b3d0');
      grad.addColorStop(0.75, '#fee4ef');
      grad.addColorStop(1, '#ff99c2');
    } else {
      grad.addColorStop(0, '#ef74a7');
      grad.addColorStop(0.38, '#f8b4d1');
      grad.addColorStop(0.78, '#fde4ef');
      grad.addColorStop(1, '#ffffff');
    }

    ctx.fillStyle = grad;
    ctx.fill();

    // Soft rose-pink outline & delicate translucent white rim
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Subtle botanical petal vein lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -length * 0.86);
    ctx.moveTo(-halfWidth * 0.25, -length * 0.14);
    ctx.quadraticCurveTo(-halfWidth * 0.38, -length * 0.5, -halfWidth * 0.08, -length * 0.8);
    ctx.moveTo(halfWidth * 0.25, -length * 0.14);
    ctx.quadraticCurveTo(halfWidth * 0.38, -length * 0.5, halfWidth * 0.08, -length * 0.8);
    ctx.stroke();

    ctx.restore();
  }

  // ==================== 6. ASCENDING SPARKLES & JUDGEMENT TEXT ====================

  _drawSparkles(ctx, engine, nowSec) {
    this.sparkles = this.sparkles.filter((s) => nowSec - s.born < s.life);
    for (const s of this.sparkles) {
      const age = nowSec - s.born;
      const t = age / s.life;
      const x = s.x + s.vx * age + Math.sin(age * 5) * 4;
      const y = s.y + s.vy * age;
      const alpha = (1 - t) * 0.85;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.pink ? '#ffc4df' : '#ffffff';
      ctx.shadowColor = s.pink ? 'rgba(255, 130, 185, 0.7)' : 'rgba(255, 255, 255, 0.9)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x, y, s.r * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawJudgementPop(ctx, engine) {
    const j = engine.lastJudgement;
    if (!j || engine.state !== 'playing') return;

    const age = engine.currentTime - j.time;
    if (age < 0 || age > 0.85) return;

    const m = this.metrics;
    const fade = age < 0.12 ? age / 0.12 : 1 - (age - 0.12) / 0.73;
    const lift = age * 26;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const y = m.lotusY - 88 * m.lotusScale - lift;
    const isMiss = j.text === 'MISS';
    const lang = engine.lang || 'zh';
    const JUDGE_MAP = {
      zh: { PERFECT: '大吉 · 完美', GOOD: '顺心 · 良好', MISS: '错过', combo: (c) => `${c} 连击吉祥`, font: '900 21px "STKaiti", "KaiTi", serif', cFont: '900 15px "STKaiti", "KaiTi", serif' },
      en: { PERFECT: 'EXCELLENT!', GOOD: 'QUALIFIED', MISS: 'MISSED', combo: (c) => `${c} CONTINUOUS COMBO`, font: '900 19px "Times New Roman", serif', cFont: '900 14px "Times New Roman", serif' },
      ja: { PERFECT: '最優秀・合格!', GOOD: '良好・合格', MISS: 'ミス', combo: (c) => `${c} 連続達成`, font: '900 19px "Yu Gothic", "MS PGothic", sans-serif', cFont: '900 14px "Yu Gothic", sans-serif' },
      th: { PERFECT: 'ยอดเยี่ยม!', GOOD: 'ผ่านเกณฑ์', MISS: 'พลาดจังหวะ', combo: (c) => `ต่อเนื่อง ${c} ครั้ง`, font: '900 19px "Leelawadee UI", "Tahoma", sans-serif', cFont: '900 14px "Leelawadee UI", sans-serif' }
    };
    const jm = JUDGE_MAP[lang] || JUDGE_MAP.zh;
    const displayLabel = jm[j.text] || j.text;

    ctx.font = jm.font;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = isMiss ? '#ffffff' : '#fff038';
    ctx.strokeText(displayLabel, m.lotusX, y);
    ctx.fillStyle = isMiss ? '#3e5e78' : '#e00808';
    ctx.fillText(displayLabel, m.lotusX, y);

    if (engine.combo >= 2 && !isMiss) {
      ctx.font = jm.cFont;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      const comboText = jm.combo(engine.combo);
      ctx.strokeText(comboText, m.lotusX, y + 23);
      ctx.fillStyle = '#0e28e6';
      ctx.fillText(comboText, m.lotusX, y + 23);
    }

    ctx.restore();
  }

  _lerp(a, b, t) {
    return a + (b - a) * t;
  }

  _roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
}
