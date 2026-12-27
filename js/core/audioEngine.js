/**
 * Sample-accurate Web Audio API engine.
 * - Synthesizes warm, musical background tracks synchronized to chart BPM.
 * - Supports custom imported AudioBuffer playback.
 * - Provides subtle tactile audio cues for squeeze, release, perfect/miss, and countdown.
 */
import { midiToFreq } from './charts.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.analyser = null;
    this.freqData = null;

    this.muted = false;
    this.sfxEnabled = true;

    this.isPlaying = false;
    this.isPaused = false;
    this.song = null;

    // Timing reference
    this.startCtxTime = 0;
    this.pausedElapsed = 0;

    // Custom or built-in MP3/WAV buffer source & decode cache
    this.bufferSource = null;
    this.urlBufferCache = new Map();

    // Lookahead scheduler for built-in synth tracks
    this.schedulerTimer = null;
    this.nextStepIndex = 0;
    this.stepSubdivision = 2; // eighth notes (2 steps per beat)
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.72;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.55 : 0;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  async decodeAudioFile(file) {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer);
  }

  async loadAudioUrl(url) {
    if (!url) return null;
    if (this.urlBufferCache.has(url)) {
      return this.urlBufferCache.get(url);
    }
    const ctx = this.ensureContext();
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch audio: ${url}`);
    const arrayBuffer = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.urlBufferCache.set(url, decoded);
    return decoded;
  }

  async ensureSongLoaded(song) {
    if (!song || song.audioBuffer || !song.audioUrl) return song;
    song.audioBuffer = await this.loadAudioUrl(song.audioUrl);
    if (!song.durationSec && song.audioBuffer) {
      song.durationSec = song.audioBuffer.duration;
    }
    return song;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = enabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.55 : 0, this.ctx.currentTime, 0.02);
    }
  }

  start(song, offsetSec = 0) {
    this.stop();
    const ctx = this.ensureContext();

    this.song = song;
    this.isPlaying = true;
    this.isPaused = false;
    this.pausedElapsed = offsetSec;

    // Small lead-in buffer (80ms) for clean scheduling
    const leadIn = 0.08;
    this.startCtxTime = ctx.currentTime + leadIn - offsetSec;

    if (song.audioBuffer) {
      this.bufferSource = ctx.createBufferSource();
      this.bufferSource.buffer = song.audioBuffer;
      this.bufferSource.connect(this.musicGain);
      const startOffset = Math.max(0, offsetSec);
      this.bufferSource.start(ctx.currentTime + leadIn, startOffset);
    } else {
      const secPerStep = 60 / song.bpm / this.stepSubdivision;
      this.nextStepIndex = Math.max(0, Math.floor(offsetSec / secPerStep));
      this._scheduleSynth();
      this.schedulerTimer = setInterval(() => this._scheduleSynth(), 40);
    }
  }

  pause() {
    if (!this.isPlaying || this.isPaused) return;
    this.pausedElapsed = this.getCurrentTime();
    this.isPaused = true;
    this._stopPlaybackNodes();
  }

  resume() {
    if (!this.isPlaying || !this.isPaused || !this.song) return;
    this.start(this.song, this.pausedElapsed);
  }

  stop() {
    this.isPlaying = false;
    this.isPaused = false;
    this.pausedElapsed = 0;
    this._stopPlaybackNodes();
  }

  _stopPlaybackNodes() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch (_) {
        // ignore if already stopped
      }
      this.bufferSource = null;
    }
  }

  getCurrentTime() {
    if (!this.isPlaying) return 0;
    if (this.isPaused) return this.pausedElapsed;
    if (!this.ctx) return 0;
    return this.ctx.currentTime - this.startCtxTime;
  }

  /**
   * Returns normalized [0..1] live spectrum array for stairway rhythm visualization.
   */
  getSpectrum(barCount = 32) {
    const out = new Float32Array(barCount);
    if (!this.analyser || !this.freqData || !this.isPlaying || this.isPaused) {
      return out;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const usableBins = Math.min(this.freqData.length, 44);
    for (let i = 0; i < barCount; i++) {
      const binIdx = Math.floor((i / barCount) * usableBins);
      out[i] = this.freqData[binIdx] / 255;
    }
    return out;
  }

  _scheduleSynth() {
    if (!this.isPlaying || this.isPaused || !this.song || !this.ctx) return;

    const lookAheadSec = 0.22;
    const secPerBeat = 60 / this.song.bpm;
    const secPerStep = secPerBeat / this.stepSubdivision;
    const totalSteps = Math.ceil(this.song.totalBeats * this.stepSubdivision);

    while (this.nextStepIndex < totalSteps) {
      const stepTime = this.startCtxTime + this.nextStepIndex * secPerStep;
      if (stepTime > this.ctx.currentTime + lookAheadSec) {
        break;
      }
      if (stepTime >= this.ctx.currentTime - 0.05) {
        this._triggerSynthStep(this.nextStepIndex, Math.max(stepTime, this.ctx.currentTime), secPerBeat);
      }
      this.nextStepIndex++;
    }
  }

  _triggerSynthStep(stepIdx, time, secPerBeat) {
    const song = this.song;
    const beatInBar = Math.floor(stepIdx / this.stepSubdivision) % 4;
    const isDownbeat = stepIdx % this.stepSubdivision === 0;
    const barIdx = Math.floor(stepIdx / (this.stepSubdivision * 4));
    const chord = song.chords[barIdx % song.chords.length];
    const style = song.style;

    // 1. Chord pad / piano on beat 0 of every bar (and gentle re-strike on beat 2 for ballad)
    if (isDownbeat && beatInBar === 0) {
      this._playChord(chord, time, secPerBeat * 3.8, style);
      this._playBass(chord[0] - 12, time, secPerBeat * 3.6, style);
    } else if (isDownbeat && beatInBar === 2 && (style === 'ballad' || style === 'lofi')) {
      this._playChord(chord.slice(1), time, secPerBeat * 1.9, style, 0.55);
    }

    // 2. Gentle melodic plucks / piano notes
    const melIdx = stepIdx % song.melody.length;
    const playMelody =
      (style === 'ballad' && (stepIdx % 2 === 0 || stepIdx % 8 === 5)) ||
      (style === 'lofi' && (stepIdx % 4 === 0 || stepIdx % 8 === 6)) ||
      (style === 'minimal' && (stepIdx % 2 === 0)) ||
      (style === 'ambient' && (stepIdx % 4 === 0));

    if (playMelody && barIdx >= 1) {
      const noteMidi = song.melody[melIdx];
      this._playMelodyNote(noteMidi, time, secPerBeat * (style === 'ambient' ? 1.8 : 0.9), style);
    }

    // 3. Soft rhythmic percussion for steady pulse
    if (style === 'minimal') {
      if (isDownbeat) this._playKick(time, 0.24);
      if (!isDownbeat) this._playHat(time, 0.06);
      if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) this._playClick(time, 0.08);
    } else if (style === 'ballad') {
      if (isDownbeat && beatInBar === 0) this._playKick(time, 0.16);
      if (isDownbeat && beatInBar === 2) this._playClick(time, 0.06);
      if (isDownbeat) this._playHat(time, 0.03);
    } else if (style === 'lofi') {
      if (isDownbeat && (beatInBar === 0 || beatInBar === 2)) this._playKick(time, 0.14);
      if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) this._playClick(time, 0.045);
    } else if (style === 'ambient') {
      if (isDownbeat && beatInBar === 0) this._playClick(time, 0.035);
    }
  }

  _playChord(midiNotes, time, dur, style, velScale = 1) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(style === 'minimal' ? 1200 : 1600, time);
    filter.frequency.exponentialRampToValueAtTime(520, time + dur);
    filter.connect(this.musicGain);

    const perVoiceGain = (style === 'ambient' ? 0.065 : 0.055) * velScale;

    for (const midi of midiNotes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === 'ambient' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), time);

      const attack = style === 'ambient' ? 0.18 : 0.025;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(perVoiceGain, time + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      osc.connect(gain);
      gain.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    }
  }

  _playBass(midi, time, dur, style) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    const vol = style === 'minimal' ? 0.19 : 0.14;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  _playMelodyNote(midi, time, dur, style) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    const freq = midiToFreq(midi);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, time);

    const hGain = ctx.createGain();
    hGain.gain.value = style === 'minimal' ? 0.14 : 0.08;

    const peak = style === 'ambient' ? 0.075 : 0.095;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain);
    harmonic.connect(hGain);
    hGain.connect(gain);
    gain.connect(this.musicGain);

    osc.start(time);
    harmonic.start(time);
    osc.stop(time + dur + 0.04);
    harmonic.stop(time + dur + 0.04);
  }

  _playKick(time, volume) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  _playClick(time, volume) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, time);
    osc.frequency.exponentialRampToValueAtTime(340, time + 0.03);

    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  _playHat(time, volume) {
    const ctx = this.ctx;
    const bufferSize = Math.floor(ctx.sampleRate * 0.03);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    noise.start(time);
  }

  // --- Gameplay tactile SFX ---

  playSqueezeHit(quality = 'PERFECT') {
    if (!this.sfxEnabled || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const baseFreq = quality === 'PERFECT' ? 660 : quality === 'GOOD' ? 520 : 210;
    osc.type = quality === 'MISS' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    if (quality !== 'MISS') {
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.08);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(quality === 'MISS' ? 0.06 : 0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playHoldComplete() {
    if (!this.sfxEnabled || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [784, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);

      gain.gain.setValueAtTime(0.001, now + i * 0.045);
      gain.gain.linearRampToValueAtTime(0.09, now + i * 0.045 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.045 + 0.16);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.18);
    });
  }

  playGuideCue(isSqueeze) {
    if (!this.sfxEnabled || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isSqueeze ? 587 : 392, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }
}
