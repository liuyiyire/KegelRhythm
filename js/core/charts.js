/**
 * Built-in 4-section Eye Exercises (眼保健操) Kegel rhythm tracks
 * + upgraded browser-side Beat/Onset/BPM auto-charter for custom local audio imports.
 *
 * All 4 built-in tracks load their latest user-edited beat timings from:
 *   ./assets/music/ybjc-charts.json
 */

// MIDI note helper (kept exported for AudioEngine compatibility)
export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 4 Eye Exercise sections only (all previous demo tracks removed)
export const BUILTIN_SONGS = [
  {
    id: 'ybjc-sec1',
    title: '第一节 · 眼保健操提肛',
    artist: '原声 0:40-2:00',
    tag: '眼保健操 · 第一节',
    difficulty: '易',
    difficultyLevel: 1,
    bpm: 111,
    style: 'audio',
    audioUrl: './assets/music/ybjc-sec1.mp3',
    description: '第一节眼保健操原声（0:40-2:00），舒缓入拍，适合作为每日热身提肛节律。',
    durationSec: 80.0,
    isCustom: false,
    notes: []
  },
  {
    id: 'ybjc-sec2',
    title: '第二节 · 眼保健操提肛',
    artist: '原声 2:00-3:11',
    tag: '眼保健操 · 第二节',
    difficulty: '中',
    difficultyLevel: 2,
    bpm: 115,
    style: 'audio',
    audioUrl: './assets/music/ybjc-sec2.mp3',
    description: '第二节眼保健操原声（2:00-3:11），节拍明快，夹持与快收交替进行。',
    durationSec: 71.0,
    isCustom: false,
    notes: []
  },
  {
    id: 'ybjc-sec3',
    title: '第三节 · 眼保健操提肛',
    artist: '原声 3:10-4:22',
    tag: '眼保健操 · 第三节',
    difficulty: '中',
    difficultyLevel: 2,
    bpm: 115,
    style: 'audio',
    audioUrl: './assets/music/ybjc-sec3.mp3',
    description: '第三节眼保健操原声（3:10-4:22），节奏连贯，强化盆底肌稳定控力。',
    durationSec: 72.0,
    isCustom: false,
    notes: []
  },
  {
    id: 'ybjc-sec4',
    title: '第四节 · 眼保健操提肛',
    artist: '原声 4:22-5:38',
    tag: '眼保健操 · 第四节',
    difficulty: '难',
    difficultyLevel: 3,
    bpm: 111,
    style: 'audio',
    audioUrl: './assets/music/ybjc-sec4.mp3',
    description: '第四节眼保健操原声（4:22-5:38），收官强化段落，配合长夹触发满额圣光。',
    durationSec: 76.0,
    isCustom: false,
    notes: []
  }
];

/**
 * Loads the latest saved beat charts from ./assets/music/ybjc-charts.json
 * and applies them to the matching songs in-place.
 */
export async function loadSavedYbjcCharts(songsList) {
  try {
    const res = await fetch(`./assets/music/ybjc-charts.json?v=${Date.now()}`, { cache: 'no-cache' });
    if (!res.ok) return false;
    const data = await res.json();
    const tracks = data && data.tracks ? data.tracks : {};
    for (const song of songsList) {
      const saved = tracks[song.id];
      if (!saved) continue;
      if (Array.isArray(saved.notes)) {
        song.notes = saved.notes.map((n, idx) => ({
          id: n.id || `${song.id}_${idx}`,
          type: n.type === 'tap' ? 'tap' : 'hold',
          label: n.label || (n.type === 'tap' ? '收' : '夹'),
          startTime: Number(n.startTime) || 0,
          duration: Number(n.duration) || (n.type === 'tap' ? 0.36 : 1.5),
          endTime: Number(n.endTime) || ((Number(n.startTime) || 0) + (Number(n.duration) || 0.36)),
          section: n.section || song.title
        }));
      }
      if (saved.bpm) song.bpm = Number(saved.bpm) || song.bpm;
      if (saved.durationSec) song.durationSec = Number(saved.durationSec) || song.durationSec;
    }
    return true;
  } catch (err) {
    console.warn('Could not load ybjc-charts.json:', err);
    return false;
  }
}

/**
 * Upgraded Musical Beat/Onset/BPM Auto-Charter for any local audio or extracted video AudioBuffer:
 * 1. Computes 20ms dual-band energy envelopes (low-pass ~180Hz kick drum + mid/full transient energy).
 * 2. Builds an adaptive half-wave rectified onset flux function and skips leading silence automatically.
 * 3. Estimates exact BPM (72..152 BPM) via weighted autocorrelation and locks beat-grid phase offset.
 * 4. Supports `tempoScale` (0.5x gentle / 1x native / 1.5x brisk) and `difficulty` ('易' | '中' | '难')
 *    so users can re-generate rhythm feel instantaneously without re-decoding audio.
 * 5. Outputs normalized `waveformPeaks` (120 bins) for the visual waveform + beat-marker preview bar.
 */
export function generateChartFromAudioBuffer(audioBuffer, fileName, difficultyOrOpts = '中') {
  const opts =
    typeof difficultyOrOpts === 'string'
      ? { difficulty: difficultyOrOpts }
      : (difficultyOrOpts || {});
  const difficulty = ['易', '中', '难'].includes(opts.difficulty) ? opts.difficulty : '中';
  const tempoScale = Number(opts.tempoScale) > 0 ? Number(opts.tempoScale) : 1;
  const sourceKind = opts.sourceKind === 'video' ? 'video' : 'audio';

  const duration = Math.min(audioBuffer.duration, 360); // cap at 6 min
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
  const sr = audioBuffer.sampleRate;

  const hopSec = 0.02;
  const hopSamples = Math.max(64, Math.floor(sr * hopSec));
  const frameCount = Math.max(1, Math.floor((duration * sr) / hopSamples));
  const lowEnergy = new Float32Array(frameCount);
  const fullEnergy = new Float32Array(frameCount);

  const lpAlpha = Math.min(0.95, (2 * Math.PI * 180) / (sr + 2 * Math.PI * 180));
  let lpState = 0;

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSamples;
    let sumFull = 0;
    let sumLow = 0;
    let count = 0;
    for (let i = 0; i < hopSamples; i += 2) {
      const idx = start + i;
      if (idx >= ch0.length) break;
      const sample = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
      lpState += lpAlpha * 2 * (sample - lpState);
      sumFull += sample * sample;
      sumLow += lpState * lpState;
      count++;
    }
    fullEnergy[f] = Math.sqrt(sumFull / Math.max(1, count));
    lowEnergy[f] = Math.sqrt(sumLow / Math.max(1, count));
  }

  // Build 120-bin normalized waveform preview peaks
  const peakBins = 120;
  const waveformPeaks = new Array(peakBins).fill(0);
  let maxPeak = 0.0001;
  for (let b = 0; b < peakBins; b++) {
    const fStart = Math.floor((b / peakBins) * frameCount);
    const fEnd = Math.max(fStart + 1, Math.floor(((b + 1) / peakBins) * frameCount));
    let binMax = 0;
    for (let f = fStart; f < Math.min(frameCount, fEnd); f++) {
      if (fullEnergy[f] > binMax) binMax = fullEnergy[f];
    }
    waveformPeaks[b] = binMax;
    if (binMax > maxPeak) maxPeak = binMax;
  }
  for (let b = 0; b < peakBins; b++) {
    waveformPeaks[b] = Math.round((waveformPeaks[b] / maxPeak) * 1000) / 1000;
  }

  const rawOnset = new Float32Array(frameCount);
  for (let f = 1; f < frameCount; f++) {
    const dLow = Math.max(0, lowEnergy[f] - lowEnergy[f - 1]);
    const dFull = Math.max(0, fullEnergy[f] - fullEnergy[f - 1]);
    rawOnset[f] = dLow * 1.7 + dFull * 0.68;
  }

  const onset = new Float32Array(frameCount);
  const winRad = 16;
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const lo = Math.max(0, f - winRad);
    const hi = Math.min(frameCount - 1, f + winRad);
    for (let k = lo; k <= hi; k++) sum += rawOnset[k];
    const localMean = sum / (hi - lo + 1);
    onset[f] = Math.max(0, rawOnset[f] - localMean * 1.1);
  }

  const minLag = Math.floor(60 / 152 / hopSec);
  const maxLag = Math.ceil(60 / 72 / hopSec);
  const sampleLimit = Math.min(frameCount, Math.floor(96 / hopSec));
  let bestLag = Math.round(60 / 108 / hopSec);
  let bestScore = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let corr2 = 0;
    const end = sampleLimit - lag * 2;
    if (end <= 10) continue;
    for (let f = 0; f < end; f++) {
      const v = onset[f];
      if (v <= 0) continue;
      corr += v * onset[f + lag];
      corr2 += v * onset[f + lag * 2];
    }
    const candBpm = 60 / (lag * hopSec);
    const prior = Math.exp(-0.5 * Math.pow((candBpm - 108) / 28, 2));
    const score = (corr + corr2 * 0.55) * (0.72 + 0.28 * prior);
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  const detectedBpm = Math.max(72, Math.min(152, Math.round(60 / (bestLag * hopSec))));
  const effectiveBpm = Math.max(48, Math.min(180, Math.round(detectedBpm * tempoScale)));
  const beatSec = 60 / effectiveBpm;

  const phaseSteps = 24;
  let bestPhase = 0;
  let bestPhaseScore = -1;
  for (let p = 0; p < phaseSteps; p++) {
    const phase = (p / phaseSteps) * beatSec;
    let s = 0;
    for (let t = phase; t < Math.min(duration, 90); t += beatSec) {
      const f = Math.round(t / hopSec);
      if (f >= 1 && f < frameCount - 1) {
        s += onset[f] + 0.5 * (onset[f - 1] + onset[f + 1]);
      }
    }
    if (s > bestPhaseScore) {
      bestPhaseScore = s;
      bestPhase = phase;
    }
  }

  // Compute global average energy & active-music energy threshold
  let avgFull = 0;
  let activeSum = 0;
  let activeCount = 0;
  for (let f = 0; f < frameCount; f++) avgFull += fullEnergy[f];
  avgFull = frameCount > 0 ? avgFull / frameCount : 0.1;
  for (let f = 0; f < frameCount; f++) {
    if (fullEnergy[f] > avgFull * 0.35) {
      activeSum += fullEnergy[f];
      activeCount++;
    }
  }
  const refEnergy = activeCount > 0 ? activeSum / activeCount : Math.max(avgFull, 0.001);

  // Detect first non-silent music onset so intros don't spawn empty beats
  let musicStartSec = 1.6;
  for (let f = Math.floor(0.6 / hopSec); f < frameCount; f++) {
    if (fullEnergy[f] >= refEnergy * 0.28) {
      musicStartSec = Math.max(1.4, f * hopSec + 0.35);
      break;
    }
  }

  const sampleBarStats = (startT, endT) => {
    const f0 = Math.max(0, Math.floor(startT / hopSec));
    const f1 = Math.min(frameCount - 1, Math.floor(endT / hopSec));
    if (f1 <= f0) return { energy: refEnergy, onsetDensity: 0 };
    let eSum = 0;
    let onsetPeaks = 0;
    for (let f = f0; f <= f1; f++) {
      eSum += fullEnergy[f];
      if (f > f0 && f < f1 && onset[f] > onset[f - 1] && onset[f] >= onset[f + 1] && onset[f] > refEnergy * 0.16) {
        onsetPeaks++;
      }
    }
    return {
      energy: eSum / (f1 - f0 + 1),
      onsetDensity: onsetPeaks / Math.max(0.5, endT - startT)
    };
  };

  const snapToOnset = (gridT) => {
    const centerF = Math.round(gridT / hopSec);
    let bestF = centerF;
    let bestVal = onset[centerF] || 0;
    for (let d = -3; d <= 3; d++) {
      const f = centerF + d;
      if (f >= 0 && f < frameCount && onset[f] > bestVal * 1.12) {
        bestVal = onset[f];
        bestF = f;
      }
    }
    return Math.round(bestF * hopSec * 1000) / 1000;
  };

  const cfg = {
    '易': { holdBeats: [3, 4], restBeats: 3, tapRate: 0.26, minRestSec: 1.35 },
    '中': { holdBeats: [3, 5], restBeats: 2, tapRate: 0.42, minRestSec: 0.95 },
    '难': { holdBeats: [4, 6], restBeats: 2, tapRate: 0.56, minRestSec: 0.72 }
  }[difficulty];

  let beatIdx = Math.ceil((musicStartSec - bestPhase) / beatSec);
  const notes = [];
  let phraseCounter = 0;

  while (true) {
    const gridT = bestPhase + beatIdx * beatSec;
    if (gridT >= duration - 1.6) break;

    const stats = sampleBarStats(gridT, Math.min(duration, gridT + beatSec * 4));
    const energyRatio = refEnergy > 0.0001 ? stats.energy / refEnergy : 1;

    if (energyRatio < 0.2) {
      beatIdx += 2;
      continue;
    }

    const isChorus = energyRatio >= 1.1;
    const isPercussiveBar = stats.onsetDensity >= 1.85;
    const chooseTapBurst =
      !isChorus &&
      (isPercussiveBar || phraseCounter % 3 === 1) &&
      (((phraseCounter * 23 + (isPercussiveBar ? 17 : 0)) % 100) / 100 < cfg.tapRate + 0.32);

    if (chooseTapBurst) {
      const burstCount = difficulty === '难' ? 4 : difficulty === '中' ? 3 : 2;
      const stepBeats = difficulty === '易' ? 2 : 1;
      for (let b = 0; b < burstCount; b++) {
        const tapGridT = bestPhase + (beatIdx + b * stepBeats) * beatSec;
        if (tapGridT >= duration - 1.3) break;
        const startTime = snapToOnset(tapGridT);
        if (notes.length > 0 && startTime < notes[notes.length - 1].endTime + 0.22) continue;
        notes.push({
          id: `c_${notes.length}`,
          type: 'tap',
          label: '收',
          startTime,
          duration: 0.36,
          endTime: Math.round((startTime + 0.36) * 1000) / 1000,
          section: isPercussiveBar ? '鼓点快收' : '主歌快收'
        });
      }
      const restBeats = Math.max(cfg.restBeats, Math.ceil(cfg.minRestSec / beatSec));
      beatIdx += burstCount * stepBeats + restBeats;
    } else {
      const holdBeats = isChorus ? cfg.holdBeats[1] : cfg.holdBeats[0];
      const startTime = snapToOnset(gridT);
      if (notes.length > 0 && startTime < notes[notes.length - 1].endTime + cfg.minRestSec * 0.6) {
        beatIdx += 1;
        continue;
      }
      const rawDur = Math.max(0.85, Math.min(4.8, holdBeats * beatSec));
      const dur = Math.min(rawDur, duration - 1.2 - startTime);
      if (dur < 0.72) break;

      notes.push({
        id: `c_${notes.length}`,
        type: 'hold',
        label: '夹',
        startTime,
        duration: Math.round(dur * 1000) / 1000,
        endTime: Math.round((startTime + dur) * 1000) / 1000,
        section: isChorus ? '副歌长夹' : '平稳夹持'
      });

      const restBeats = Math.max(cfg.restBeats, Math.ceil(cfg.minRestSec / beatSec));
      beatIdx += holdBeats + restBeats;
    }
    phraseCounter++;
  }

  // Fallback for very short or ultra-quiet clips: guarantee at least a few rhythmic cues
  if (notes.length === 0 && duration >= 4) {
    for (let t = 1.4; t < duration - 1.5; t += Math.max(2.4, beatSec * 4)) {
      const dur = Math.min(1.6, duration - 1.0 - t);
      if (dur < 0.6) break;
      notes.push({
        id: `c_${notes.length}`,
        type: 'hold',
        label: '夹',
        startTime: Math.round(t * 1000) / 1000,
        duration: Math.round(dur * 1000) / 1000,
        endTime: Math.round((t + dur) * 1000) / 1000,
        section: '基础节律'
      });
    }
  }

  const holdCount = notes.filter((n) => n.type === 'hold').length;
  const tapCount = notes.filter((n) => n.type === 'tap').length;
  const cleanTitle = (fileName || '本地音轨').replace(/\.[^/.]+$/, '').slice(0, 22);
  const srcTag = sourceKind === 'video' ? '视频抽音轨' : '本地音频';

  return {
    id: opts.existingId || `custom_${Date.now()}`,
    title: cleanTitle || '本地音轨',
    artist: `${srcTag} · ${effectiveBpm} BPM`,
    tag: '自选导入 · 智能扒谱',
    difficulty,
    difficultyLevel: difficulty === '易' ? 1 : difficulty === '难' ? 3 : 2,
    tempoScale,
    bpm: effectiveBpm,
    detectedBpm,
    style: 'custom',
    sourceKind,
    description: `${srcTag}，自动识别 ${effectiveBpm} BPM，生成 ${holdCount} 次长夹 + ${tapCount} 次快收。`,
    notes,
    waveformPeaks,
    durationSec: duration,
    createdAt: opts.createdAt || Date.now(),
    isCustom: true,
    sourceBlob: opts.sourceBlob || null,
    audioBuffer
  };
}
