/**
 * Real-time front-camera Soft-Face Sky Filter (云端柔光面容滤镜).
 * - Runs 100% locally on device (WebRTC getUserMedia + MediaPipe FaceLandmarker).
 * - Strict face-presence visibility state machine:
 *     * No face detected yet -> completely hidden (opacity = 0, returns null)
 *     * Face detected -> slowly, organically fades IN into the clouds (~1.2s)
 *     * Face lost (> 450ms grace) -> smoothly fades OUT back into the sky (~0.9s)
 * - iPhone / iOS Safari friendly: explicit playsinline + webkit-playsinline + autoplay attributes
 *   and designed to start cleanly on the user's "Start" tap gesture on iOS.
 */

const MEDIAPIPE_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MEDIAPIPE_WASM = `${MEDIAPIPE_CDN}/wasm`;
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// Core inner-face landmarks (eyes, brows, nose, mouth) used to center & stabilize the soft oval
const FACE_CENTER_INDICES = [33, 133, 362, 263, 1, 4, 61, 291, 13, 14, 105, 334];

const LOST_GRACE_MS = 450;   // Brief tolerance before starting fade-out
const FADE_IN_RATE = 0.82;   // ~1.2s slow dreamy fade-in once face is detected
const FADE_OUT_RATE = 1.15;  // ~0.87s smooth fade-out once face is lost

export function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export class FaceSkyFilter {
  constructor() {
    this.active = false;
    this.loading = false;
    this.modelReady = false;
    this.modelFailed = false;

    // Default ON preference; user can explicitly toggle OFF
    this.preferredEnabled = true;
    this.userDisabled = false;

    this.stream = null;
    this.video = null;
    this.landmarker = null;
    this.nativeDetector = null;
    this.nativeDetectBusy = false;
    this.lastVideoTime = -1;

    // Face-presence & smooth fade-in / fade-out state
    this.faceDetected = false;
    this.hasLockedOnce = false;
    this.lastFaceSeenMs = 0;
    this.lastUpdateMs = 0;
    this.faceOpacity = 0;

    // Smoothed crop window in mirrored video space
    this.smoothCrop = { cx: 0.5, cy: 0.48, size: 0.52, roll: 0 };

    // Offscreen compositing buffers
    this.bufSize = 280;
    this.outCanvas = document.createElement('canvas');
    this.outCanvas.width = this.bufSize;
    this.outCanvas.height = this.bufSize;
    this.outCtx = this.outCanvas.getContext('2d');

    // Pre-bake the soft radial oval alpha mask once
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = this.bufSize;
    this.maskCanvas.height = this.bufSize;
    this._buildSoftFaceMask();

    this.onStatusChange = null;
  }

  _buildSoftFaceMask() {
    const S = this.bufSize;
    const ctx = this.maskCanvas.getContext('2d');
    ctx.clearRect(0, 0, S, S);

    ctx.save();
    ctx.translate(S * 0.5, S * 0.5);
    ctx.scale(0.92, 1.06);

    const r = S * 0.43;
    const grad = ctx.createRadialGradient(0, 0, r * 0.18, 0, 0, r);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.46, 'rgba(255, 255, 255, 0.90)');
    grad.addColorStop(0.74, 'rgba(255, 255, 255, 0.36)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _emitStatus(status, message) {
    if (typeof this.onStatusChange === 'function') {
      this.onStatusChange(status, message);
    }
  }

  async start({ silent = false } = {}) {
    if (this.active || this.loading) return true;
    this.userDisabled = false;
    this.loading = true;
    if (!silent) {
      this._emitStatus('loading', '正在开启前置摄像头并加载人脸识别...');
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.loading = false;
      if (!silent) {
        this._emitStatus('error', '当前浏览器不支持摄像头访问');
      }
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });

      this.video = document.createElement('video');
      this.video.srcObject = this.stream;
      this.video.playsInline = true;
      this.video.muted = true;
      this.video.autoplay = true;
      this.video.setAttribute('playsinline', '');
      this.video.setAttribute('webkit-playsinline', '');
      this.video.setAttribute('autoplay', '');
      this.video.setAttribute('muted', '');
      await this.video.play();

      this.active = true;
      this.loading = false;
      this.faceDetected = false;
      this.hasLockedOnce = false;
      this.faceOpacity = 0;
      this.lastFaceSeenMs = 0;
      this.lastVideoTime = -1;

      this._emitStatus('active', silent ? '' : '摄像头已开启 · 识别到人脸后将在天空中显现');

      // Load face landmark detector (required for strict face-presence fade-in/out)
      if (!this.modelReady && !this.modelFailed) {
        this._initLandmarker();
      }
      return true;
    } catch (err) {
      this.loading = false;
      this.active = false;
      if (!silent) {
        const msg =
          err && err.name === 'NotAllowedError'
            ? '摄像头权限未允许，可在浏览器设置中开启'
            : '未能打开摄像头，请检查设备是否可用';
        this._emitStatus('error', msg);
      }
      return false;
    }
  }

  stop(manual = true) {
    if (manual) {
      this.userDisabled = true;
    }
    this.active = false;
    this.loading = false;
    this.faceDetected = false;
    this.hasLockedOnce = false;
    this.faceOpacity = 0;
    this.lastFaceSeenMs = 0;
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }
    this.lastVideoTime = -1;
    this._emitStatus('off', manual ? '已关闭云端柔光面容' : '');
  }

  async _initLandmarker() {
    try {
      const vision = await import(/* @vite-ignore */ MEDIAPIPE_CDN);
      const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);

      try {
        this.landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45
        });
      } catch (_) {
        this.landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numFaces: 1
        });
      }
      this.modelReady = true;
    } catch (_) {
      this.modelFailed = true;
      // Fallback to native browser FaceDetector API if available
      if (typeof window !== 'undefined' && 'FaceDetector' in window) {
        try {
          this.nativeDetector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
        } catch (_) {
          this.nativeDetector = null;
        }
      }
    }
  }

  _applyDetectedCrop(cx, cy, targetSize, roll) {
    if (!this.hasLockedOnce) {
      // Snap immediately on first lock so face fades in cleanly centered without sliding
      this.smoothCrop.cx = cx;
      this.smoothCrop.cy = cy;
      this.smoothCrop.size = targetSize;
      this.smoothCrop.roll = roll;
      this.hasLockedOnce = true;
    } else {
      this.smoothCrop.cx += (cx - this.smoothCrop.cx) * 0.24;
      this.smoothCrop.cy += (cy - this.smoothCrop.cy) * 0.24;
      this.smoothCrop.size += (targetSize - this.smoothCrop.size) * 0.22;
      this.smoothCrop.roll += (roll - this.smoothCrop.roll) * 0.18;
    }
  }

  _runNativeFaceDetect(vw, vh, nowMs) {
    if (!this.nativeDetector || this.nativeDetectBusy || !this.video) return;
    this.nativeDetectBusy = true;
    this.nativeDetector
      .detect(this.video)
      .then((faces) => {
        const f = faces && faces[0];
        if (f && f.boundingBox) {
          const b = f.boundingBox;
          const cx = 1 - (b.x + b.width * 0.5) / vw;
          const cy = (b.y + b.height * 0.5) / vh;
          const targetSize = Math.max(0.28, Math.min(0.88, (Math.max(b.width, b.height) * 1.45) / Math.min(vw, vh)));
          this._applyDetectedCrop(cx, cy, targetSize, 0);
          this.faceDetected = true;
          this.lastFaceSeenMs = nowMs;
        } else {
          this.faceDetected = false;
        }
      })
      .catch(() => {
        this.faceDetected = false;
      })
      .finally(() => {
        this.nativeDetectBusy = false;
      });
  }

  /**
   * Updates face tracking & fade-in/out opacity.
   * Returns null when no face is visible (opacity === 0), or { canvas, opacity } when fading/visible.
   */
  updateAndGetFrame(nowMs) {
    const dt = this.lastUpdateMs > 0 ? Math.min(0.1, Math.max(0, (nowMs - this.lastUpdateMs) / 1000)) : 0.016;
    this.lastUpdateMs = nowMs;

    if (!this.active || !this.video || this.video.readyState < 2) {
      this.faceOpacity = Math.max(0, this.faceOpacity - dt * FADE_OUT_RATE);
      return this.faceOpacity > 0.005 ? { canvas: this.outCanvas, opacity: this.faceOpacity } : null;
    }

    const vw = this.video.videoWidth || 640;
    const vh = this.video.videoHeight || 480;
    const S = this.bufSize;

    // Strict face detection: only mark detected when MediaPipe (or native FaceDetector) sees a face
    if (this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      if (this.landmarker) {
        try {
          const res = this.landmarker.detectForVideo(this.video, nowMs);
          const landmarks = res && res.faceLandmarks && res.faceLandmarks[0];
          if (landmarks) {
            let minX = 1, maxX = 0, minY = 1, maxY = 0;
            for (const idx of FACE_CENTER_INDICES) {
              const pt = landmarks[idx];
              if (!pt) continue;
              const mx = 1 - pt.x;
              const my = pt.y;
              if (mx < minX) minX = mx;
              if (mx > maxX) maxX = mx;
              if (my < minY) minY = my;
              if (my > maxY) maxY = my;
            }

            const cx = (minX + maxX) * 0.5;
            const cy = (minY + maxY) * 0.5;
            const spanPx = Math.max((maxX - minX) * vw, (maxY - minY) * vh);
            const targetSize = Math.max(0.28, Math.min(0.88, (spanPx * 1.95) / Math.min(vw, vh)));

            const le = landmarks[33];
            const re = landmarks[263];
            let roll = 0;
            if (le && re) {
              const dx = (1 - re.x - (1 - le.x)) * vw;
              const dy = (re.y - le.y) * vh;
              roll = Math.max(-0.4, Math.min(0.4, Math.atan2(dy, dx)));
            }

            this._applyDetectedCrop(cx, cy, targetSize, roll);
            this.faceDetected = true;
            this.lastFaceSeenMs = nowMs;
          } else {
            this.faceDetected = false;
          }
        } catch (_) {
          // ignore transient tracking frame errors
        }
      } else if (this.nativeDetector) {
        this._runNativeFaceDetect(vw, vh, nowMs);
      } else {
        // Model still loading or unavailable: strictly stay hidden until a real face is detected
        this.faceDetected = false;
      }
    }

    // Smooth fade-in when face is present (or within brief grace period), smooth fade-out when lost
    const isPresent = this.faceDetected || (this.lastFaceSeenMs > 0 && nowMs - this.lastFaceSeenMs <= LOST_GRACE_MS);
    if (isPresent) {
      this.faceOpacity = Math.min(1, this.faceOpacity + dt * FADE_IN_RATE);
    } else {
      this.faceOpacity = Math.max(0, this.faceOpacity - dt * FADE_OUT_RATE);
      if (this.faceOpacity <= 0.005) {
        this.hasLockedOnce = false;
        return null;
      }
    }

    if (this.faceOpacity <= 0.005) {
      return null;
    }

    const octx = this.outCtx;
    octx.clearRect(0, 0, S, S);

    const cropSidePx = this.smoothCrop.size * Math.min(vw, vh);
    const scaleToBuf = S / cropSidePx;
    const srcCenterX = (1 - this.smoothCrop.cx) * vw;
    const srcCenterY = this.smoothCrop.cy * vh;

    // 1. Draw mirrored, gently brightened face
    octx.save();
    octx.translate(S * 0.5, S * 0.5);
    octx.rotate(-this.smoothCrop.roll);
    octx.scale(-scaleToBuf, scaleToBuf);
    octx.filter = 'brightness(1.09) contrast(1.04) saturate(0.92)';
    octx.drawImage(this.video, -srcCenterX, -srcCenterY, vw, vh);
    octx.restore();

    // 2. Apply soft radial oval feather mask
    octx.save();
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(this.maskCanvas, 0, 0);
    octx.restore();

    // 3. Soft heavenly sky-blue outer rim tint so it melts cleanly into the clouds
    octx.save();
    octx.globalCompositeOperation = 'source-atop';
    const skyTint = octx.createRadialGradient(S * 0.5, S * 0.5, S * 0.16, S * 0.5, S * 0.5, S * 0.48);
    skyTint.addColorStop(0, 'rgba(255, 255, 255, 0.03)');
    skyTint.addColorStop(0.68, 'rgba(188, 228, 255, 0.18)');
    skyTint.addColorStop(1, 'rgba(135, 206, 255, 0.46)');
    octx.fillStyle = skyTint;
    octx.fillRect(0, 0, S, S);
    octx.restore();

    return { canvas: this.outCanvas, opacity: this.faceOpacity };
  }
}
