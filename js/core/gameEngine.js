/**
 * Pure rhythm game state & judgement engine.
 * Zero DOM dependencies so it can be reused directly in mini-programs / native shells.
 */

const STORAGE_KEY = 'kegel_rhythm_stats_v1';

// Judgement timing windows (in seconds)
const WINDOW_PERFECT = 0.14;
const WINDOW_GOOD = 0.28;
const MISS_THRESHOLD = 0.32;

export class GameEngine {
  constructor() {
    this.state = 'idle'; // 'idle' | 'playing' | 'paused' | 'finished'
    this.mode = 'guide'; // 'guide' (自动跟练模式，默认) | 'play' (交互按键打分模式)
    this.song = null;
    this.notes = [];

    this.currentTime = 0;
    this.isPressed = false;
    this.squeezeIntensity = 0; // smoothed 0..1 for visual contraction
    this.clampHoldTime = 0;    // continuous hold duration (seconds)
    this.glowCharge = 0;       // steepening K-line glow curve (0..1)

    // Scoring & stats
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.perfectCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this.completedSqueezes = 0;
    this.totalHoldSeconds = 0;

    // Active feedback
    this.activeHoldNote = null;
    this.lastJudgement = null; // { text, subtext, time }
    this.bursts = []; // visual hit burst events consumed by renderer
    this.beatPulse = 0;

    // Callbacks for SFX / haptics / UI
    this.onEvent = null;

    // Language ('zh' | 'en') synced from main UI
    this.lang = 'zh';

    this.stats = this._loadStats();
  }

  _loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {
      // ignore storage failure
    }
    return {
      totalSessions: 0,
      totalSqueezes: 0,
      totalHoldSeconds: 0,
      streakDays: 0,
      lastPracticeDate: null,
      bestScores: {}
    };
  }

  _saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.stats));
    } catch (_) {
      // ignore storage failure
    }
  }

  loadSong(song) {
    this.song = song;
    this.resetRun();
  }

  setMode(mode) {
    this.mode = mode === 'guide' ? 'guide' : 'play';
  }

  resetRun() {
    this.state = 'idle';
    this.currentTime = 0;
    this.isPressed = false;
    this.squeezeIntensity = 0;
    this.clampHoldTime = 0;
    this.glowCharge = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.perfectCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this.completedSqueezes = 0;
    this.totalHoldSeconds = 0;
    this.activeHoldNote = null;
    this.lastJudgement = null;
    this.bursts = [];

    this.notes = (this.song ? this.song.notes : []).map((n) => ({
      ...n,
      status: 'upcoming', // 'upcoming' | 'holding' | 'completed' | 'missed'
      holdProgress: 0,    // 0..1
      heldDuration: 0,
      guideTriggered: false,
      guideReleased: false
    }));
  }

  start() {
    if (!this.song) return;
    this.resetRun();
    this.state = 'playing';
  }

  pause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.isPressed = false;
    }
  }

  resume() {
    if (this.state === 'paused') {
      this.state = 'playing';
    }
  }

  pressDown() {
    if (this.state !== 'playing') return;
    if (this.isPressed) return;
    this.isPressed = true;

    if (this.mode === 'guide') return;

    this._emit('clampStart', {});

    // Find closest upcoming note within judgement window
    let candidate = null;
    let bestDelta = Infinity;
    for (const note of this.notes) {
      if (note.status !== 'upcoming') continue;
      const delta = Math.abs(note.startTime - this.currentTime);
      if (delta <= WINDOW_GOOD && delta < bestDelta) {
        bestDelta = delta;
        candidate = note;
      }
    }

    if (candidate) {
      const quality = bestDelta <= WINDOW_PERFECT ? 'PERFECT' : 'GOOD';
      this._registerHit(candidate, quality);
    } else {
      // Allow catching an already-passed hold note mid-way if player starts late
      for (const note of this.notes) {
        if (
          note.type === 'hold' &&
          note.status === 'upcoming' &&
          this.currentTime > note.startTime &&
          this.currentTime < note.endTime - 0.15
        ) {
          this._registerHit(note, 'GOOD');
          break;
        }
      }
    }
  }

  pressUp() {
    if (!this.isPressed) return;
    this.isPressed = false;

    if (this.mode === 'guide') return;

    this._emit('clampEnd', {});

    // Check active hold note release
    if (this.activeHoldNote && this.activeHoldNote.status === 'holding') {
      const note = this.activeHoldNote;
      const remaining = note.endTime - this.currentTime;
      if (remaining <= 0.28 || note.holdProgress >= 0.78) {
        this._completeHold(note);
      } else {
        // Released too early
        note.status = 'missed';
        this.activeHoldNote = null;
        this._registerMiss('松早了');
      }
    }
  }

  _registerHit(note, quality) {
    if (quality === 'PERFECT') {
      this.perfectCount++;
      this.score += 300 + Math.min(this.combo, 30) * 10;
    } else {
      this.goodCount++;
      this.score += 180 + Math.min(this.combo, 30) * 5;
    }

    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    if (note.type === 'tap') {
      note.status = 'completed';
      note.holdProgress = 1;
      this.completedSqueezes++;
      this.totalHoldSeconds += 0.35;
      this._pushFeedback(quality, '精准快收');
      this._emit('hit', { quality, type: 'tap' });
    } else {
      note.status = 'holding';
      this.activeHoldNote = note;
      this._pushFeedback(quality, '保持夹紧');
      this._emit('hit', { quality, type: 'hold' });
    }

    this.bursts.push({
      time: this.currentTime,
      intensity: quality === 'PERFECT' ? 1 : 0.7
    });
  }

  _completeHold(note) {
    note.status = 'completed';
    note.holdProgress = 1;
    this.activeHoldNote = null;
    this.completedSqueezes++;
    this.score += 200;
    this._pushFeedback('PERFECT', '放松一下');
    this.bursts.push({ time: this.currentTime, intensity: 1.0 });
    this._emit('holdComplete', { note });
  }

  _registerMiss(reason = '错过节拍') {
    this.missCount++;
    this.combo = 0;
    this._pushFeedback('MISS', reason);
    this._emit('miss', { reason });
  }

  _pushFeedback(text, subtext = '') {
    this.lastJudgement = {
      text,
      subtext,
      time: this.currentTime
    };
  }

  _emit(type, payload) {
    if (typeof this.onEvent === 'function') {
      this.onEvent(type, payload);
    }
  }

  update(currentTime, dt) {
    if (this.state !== 'playing' || !this.song) return;

    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.currentTime = currentTime;

    // Beat pulse (0..1) synced to song BPM
    const secPerBeat = 60 / (this.song.bpm || 90);
    const beatPhase = ((currentTime % secPerBeat) + secPerBeat) % secPerBeat / secPerBeat;
    this.beatPulse = Math.pow(1 - beatPhase, 3);

    // Track whether a note is currently inside the judgement target (for guide mode & prompts)
    let guideSqueezing = false;

    for (const note of this.notes) {
      if (this.mode === 'guide') {
        if (currentTime >= note.startTime && currentTime <= note.endTime) {
          guideSqueezing = true;
          if (!note.guideTriggered) {
            note.guideTriggered = true;
            note.status = note.type === 'hold' ? 'holding' : 'completed';
            this.completedSqueezes++;
            this.combo++;
            if (this.combo > this.maxCombo) this.maxCombo = this.combo;
            this.perfectCount++;
            this.score += 300;
            this.bursts.push({ time: currentTime, intensity: 0.9 });
            this._emit('guideCue', { isSqueeze: true, isTap: note.type === 'tap' });
          }
          if (note.type === 'hold') {
            note.holdProgress = Math.min(1, (currentTime - note.startTime) / note.duration);
            this.totalHoldSeconds += clampedDt;
          }
        } else if (currentTime > note.endTime && note.guideTriggered && !note.guideReleased) {
          note.guideReleased = true;
          note.status = 'completed';
          note.holdProgress = 1;
          this._emit('guideCue', { isSqueeze: false, isTap: note.type === 'tap' });
        }
        continue;
      }

      // Interactive play mode
      if (note.status === 'holding') {
        if (this.isPressed) {
          const prog = Math.min(1, Math.max(0, (currentTime - note.startTime) / note.duration));
          note.holdProgress = prog;
          note.heldDuration += clampedDt;
          this.totalHoldSeconds += clampedDt;
          this.score += Math.round(clampedDt * 140);

          if (currentTime >= note.endTime) {
            this._completeHold(note);
          }
        }
      } else if (note.status === 'upcoming') {
        if (currentTime > note.startTime + MISS_THRESHOLD) {
          note.status = 'missed';
          this._registerMiss('错过节拍');
        }
      }
    }

    // Smooth visual squeeze intensity
    const targetSqueeze = this.mode === 'guide' ? (guideSqueezing ? 1 : 0) : (this.isPressed ? 1 : 0);
    this.squeezeIntensity += (targetSqueeze - this.squeezeIntensity) * Math.min(1, clampedDt * 16);

    // Steepening K-line glow curve driven by continuous clamping duration:
    // Short taps (~0.3-0.5s) barely glow; sustained holds surge steeply up to peak at ~2.2s
    if (targetSqueeze > 0.5) {
      this.clampHoldTime = Math.min(2.6, this.clampHoldTime + clampedDt);
    } else {
      this.clampHoldTime = Math.max(0, this.clampHoldTime - clampedDt * 5.0);
    }
    const holdRatio = Math.min(1, this.clampHoldTime / 2.2);
    const kLineCurve = Math.pow(holdRatio, 2.75);
    this.glowCharge = kLineCurve * this.squeezeIntensity;

    // Prune old visual bursts
    this.bursts = this.bursts.filter((b) => currentTime - b.time < 0.55);

    // Check finish condition
    const lastEnd = this.notes.length > 0
      ? this.notes[this.notes.length - 1].endTime + 1.5
      : this.song.durationSec;
    const finishTime = Math.max(lastEnd, this.song.durationSec);

    if (currentTime >= finishTime) {
      this._finishSession();
    }
  }

  _finishSession() {
    this.state = 'finished';
    this.isPressed = false;

    // Update persistent check-in stats
    const today = new Date().toISOString().slice(0, 10);
    if (this.stats.lastPracticeDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      this.stats.streakDays = this.stats.lastPracticeDate === yesterday
        ? this.stats.streakDays + 1
        : 1;
      this.stats.lastPracticeDate = today;
    }

    this.stats.totalSessions += 1;
    this.stats.totalSqueezes += this.completedSqueezes;
    this.stats.totalHoldSeconds = Math.round((this.stats.totalHoldSeconds + this.totalHoldSeconds) * 10) / 10;

    if (this.song && !this.song.isCustom) {
      const prev = this.stats.bestScores[this.song.id] || 0;
      if (this.score > prev) {
        this.stats.bestScores[this.song.id] = this.score;
      }
    }
    this._saveStats();
    this._emit('finish', this.getSummary());
  }

  getAccuracy() {
    const judged = this.perfectCount + this.goodCount + this.missCount;
    if (judged === 0) return 100;
    return Math.round(((this.perfectCount + this.goodCount * 0.65) / judged) * 100);
  }

  /**
   * Computes "击败 XX% 的网友" live metric (mimicking the reference top-right indicator)
   */
  getBeatPercent() {
    const total = this.notes.length || 1;
    const doneRatio = (this.perfectCount + this.goodCount) / total;
    const acc = this.getAccuracy() / 100;
    const raw = Math.round(doneRatio * acc * 96 + (this.combo > 0 ? 3 : 0));
    return Math.min(99, Math.max(0, raw));
  }

  /**
   * Computes current bottom big status cue word (like "准备" / "夹紧" / "放松")
   */
  getPromptState(langOverride = null) {
    const lang = langOverride || this.lang || 'zh';
    const isGuide = this.mode === 'guide';
    const holdingActive = this.isPressed || isGuide;

    const DICT = {
      zh: {
        idle: { text: '准备提肛', blessing: '科学提肛 · 健康南方', sub: isGuide ? '点击开始提肛 · 随莲花合拢「夹」盛开「放」' : '点击莲花或按空格开始提肛 · 按住合拢，松开盛开' },
        paused: { text: '暂停提肛', blessing: '合理安排 · 劳逸结合', sub: '调匀呼吸，点击继续自主提肛' },
        finished: { text: '提肛达标', blessing: '人人参与 · 人人收获', sub: '本次居民自主提肛记录已生成' },
        countdown: { blessing: '健康南方 · 从我提起', sub: '莲花盛开 · 准备提肛' },
        ready: { text: '准备提肛', blessing: '科学提肛 · 健康南方', sub: '深呼吸 · 进入提肛节奏' },
        tap: { text: '快收提肛', blessing: '健康南方 · 从我提起', sub: '莲花快合 · 轻快向上提拉' },
        holdOn: { text: '提肛夹紧', blessing: '科学提肛 · 稳住上提', sub: '莲花合拢 · 盆底肌向上稳住' },
        holdWait: { text: '提肛·夹', blessing: '从我提起 · 按住合拢', sub: '按住让莲花合拢夹紧' },
        relax: { text: '放松', blessing: '人人参与 · 人人收获', sub: '莲花盛开 · 自然放松呼吸' }
      },
      en: {
        idle: { text: 'PREPARE ANAL LIFTING', blessing: 'Scientific Anal Lifting · Healthy South', sub: isGuide ? 'Click start anal lifting · Follow lotus close "CLAMP" & open "RELEASE"' : 'Click lotus or press Space · Hold to clamp, release to bloom' },
        paused: { text: 'ANAL LIFTING PAUSED', blessing: 'Reasonable Arrangement · Rest Well', sub: 'Adjust breathing, click to continue self-training' },
        finished: { text: 'ANAL LIFTING QUALIFIED', blessing: 'Everyone Participates · Everyone Harvests', sub: 'Personal resident anal lifting archive generated' },
        countdown: { blessing: 'Healthy South · Lift Up From Me', sub: 'Lotus blooming · Prepare anal lifting' },
        ready: { text: 'PREPARE ANAL LIFTING', blessing: 'Scientific Anal Lifting · Healthy South', sub: 'Deep breath · Enter anal lifting rhythm' },
        tap: { text: 'QUICK ANAL LIFT', blessing: 'Healthy South · Lift Up From Me', sub: 'Lotus quick close · Lift swiftly upward' },
        holdOn: { text: 'KEEP ANAL CLAMPED', blessing: 'Scientific Anal Lifting · Hold Upward', sub: 'Lotus closing · Hold pelvic floor upward steadily' },
        holdWait: { text: 'CLAMP ANAL', blessing: 'Lift From Me · Hold To Close', sub: 'Hold down to close lotus tightly' },
        relax: { text: 'RELAXATION', blessing: 'Everyone Participates · Everyone Harvests', sub: 'Lotus blooming · Relax naturally and breathe' }
      },
      ja: {
        idle: { text: '肛門引き締め準備', blessing: '科学的肛門引き締め · 健康南方', sub: isGuide ? '開始をクリック · 蓮の花の開閉に合わせて引き締め' : '蓮をクリックまたはSpace長押しで引き締め' },
        paused: { text: '一時停止中', blessing: '体調に合わせ · 適度に休憩', sub: '呼吸を整えて自主訓練を再開してください' },
        finished: { text: '訓練基準達成', blessing: '全員参加 · 全員収穫', sub: '住民個人肛門引き締め記録を生成しました' },
        countdown: { blessing: '健康南方 · 私から引き締める', sub: '蓮の花開花 · 引き締め準備' },
        ready: { text: '肛門引き締め準備', blessing: '科学的肛門引き締め · 健康南方', sub: '深呼吸 · 音楽リズムに合わせる' },
        tap: { text: '素早く引き締め', blessing: '健康南方 · 私から引き締める', sub: '蓮が素早く閉じる · 上へ引き上げる' },
        holdOn: { text: '肛門引き締め維持', blessing: '科学的肛門引き締め · 上へキープ', sub: '蓮が閉じて発光中 · 骨盤底筋を維持' },
        holdWait: { text: '引き締め·長押し', blessing: '私から引き締める · 長押し閉花', sub: '長押しして蓮をきつく閉じる' },
        relax: { text: 'リラックス', blessing: '全員参加 · 全員収穫', sub: '蓮の花が開く · 自然に呼吸して弛緩' }
      },
      th: {
        idle: { text: 'เตรียมขมิบก้น', blessing: 'ขมิบก้นอย่างมีหลักวิทยาศาสตร์ · ภาคใต้แข็งแรง', sub: isGuide ? 'คลิกเริ่มขมิบ · ขมิบตามดอกบัวหุบและคลายตามบาน' : 'กดค้างที่ดอกบัวหรือปุ่ม Space เพื่อขมิบก้น' },
        paused: { text: 'หยุดฝึกชั่วคราว', blessing: 'จัดสรรเวลาให้เหมาะสม', sub: 'ปรับลมหายใจแล้วคลิกฝึกต่อได้ทันที' },
        finished: { text: 'ผ่านเกณฑ์ฝึกขมิบ', blessing: 'ทุกคนมีส่วนร่วม · ทุกคนได้รับผลดี', sub: 'บันทึกประวัติการฝึกขมิบก้นส่วนบุคคลแล้ว' },
        countdown: { blessing: 'ภาคใต้สุขภาพดี · เริ่มขมิบที่ตัวฉัน', sub: 'ดอกบัวบาน · เตรียมตัวขมิบก้น' },
        ready: { text: 'เตรียมขมิบก้น', blessing: 'ขมิบก้นอย่างมีหลักวิทยาศาสตร์', sub: 'หายใจเข้าลึกๆ · เตรียมเข้าจังหวะดนตรี' },
        tap: { text: 'ขมิบเร็ว!', blessing: 'ภาคใต้สุขภาพดี · เริ่มขมิบที่ตัวฉัน', sub: 'ดอกบัวหุบเร็ว · ยกกล้ามเนื้อขึ้นทันที' },
        holdOn: { text: 'ขมิบก้นค้างไว้', blessing: 'ขมิบก้นอย่างมีหลักวิทยาศาสตร์ · ยกค้างไว้', sub: 'ดอกบัวหุบเปล่งแสง · เกร็งอุ้งเชิงกรานค้างไว้' },
        holdWait: { text: 'กดค้างขมิบ', blessing: 'เริ่มขมิบที่ตัวฉัน · กดค้างให้หุบ', sub: 'กดค้างเพื่อให้ดอกบัวหุบแน่น' },
        relax: { text: 'ผ่อนคลาย', blessing: 'ทุกคนมีส่วนร่วม · ทุกคนได้รับผลดี', sub: 'ดอกบัวบาน · ผ่อนคลายและหายใจตามสบาย' }
      }
    };

    const t = DICT[lang] || DICT.zh;
    if (this.state === 'idle') return { ...t.idle, active: false };
    if (this.state === 'paused') return { ...t.paused, active: false };
    if (this.state === 'finished') return { ...t.finished, active: true };

    const firstNote = this.notes[0];
    if (firstNote && this.currentTime < firstNote.startTime - 0.35) {
      const remain = Math.ceil(firstNote.startTime - this.currentTime);
      if (remain <= 3 && remain >= 1) {
        return { text: `${remain}`, active: false, blessing: t.countdown.blessing, sub: t.countdown.sub };
      }
      return { ...t.ready, active: false };
    }

    const activeNote = this.notes.find(
      (n) =>
        (n.status === 'holding') ||
        (this.currentTime >= n.startTime - 0.12 && this.currentTime <= n.endTime)
    );

    if (activeNote) {
      if (activeNote.type === 'tap') return { ...t.tap, active: true };
      return holdingActive ? { ...t.holdOn, active: true } : { ...t.holdWait, active: true };
    }

    return { ...t.relax, active: false };
  }

  getProgress() {
    if (!this.song || !this.song.durationSec) return 0;
    return Math.min(1, Math.max(0, this.currentTime / this.song.durationSec));
  }

  getSummary() {
    const acc = this.getAccuracy();
    let grade = 'C';
    if (acc >= 94 && this.missCount <= 1) grade = 'S';
    else if (acc >= 85) grade = 'A';
    else if (acc >= 70) grade = 'B';

    return {
      songTitle: this.song ? this.song.title : '',
      difficulty: this.song ? this.song.difficulty : '中',
      score: this.score,
      accuracy: acc,
      grade,
      maxCombo: this.maxCombo,
      perfect: this.perfectCount,
      good: this.goodCount,
      miss: this.missCount,
      completedSqueezes: this.completedSqueezes,
      totalHoldSeconds: Math.round(this.totalHoldSeconds * 10) / 10,
      beatPercent: this.getBeatPercent(),
      streakDays: this.stats.streakDays,
      totalSessions: this.stats.totalSessions
    };
  }
}
