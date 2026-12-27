/**
 * Built-in songs, procedural musical arrangements, and Kegel rhythm charts.
 * Pure data module (no DOM dependencies, portable to mini-programs).
 *
 * Note types:
 * - 'hold': Sustained contraction ("夹"), has startBeat and durationBeats.
 * - 'tap':  Quick pulse contraction ("收"), has startBeat (short duration).
 */

// MIDI note helper -> frequency in Hz
export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates deterministic note list from structured exercise patterns
 * so each song has musical phrasing (intro -> verse -> chorus -> cooldown).
 */
function buildChart(bpm, sections) {
  const secPerBeat = 60 / bpm;
  const notes = [];
  let cursorBeat = 0;

  for (const sec of sections) {
    const startSecBeat = cursorBeat;
    for (let rep = 0; rep < (sec.repeat || 1); rep++) {
      for (const step of sec.pattern) {
        if (step.type === 'hold' || step.type === 'tap') {
          const startBeat = cursorBeat;
          const durBeats = step.type === 'hold' ? step.beats : 0.45;
          notes.push({
            id: `n_${notes.length}`,
            type: step.type,
            label: step.label || (step.type === 'hold' ? '夹' : '收'),
            startBeat,
            durationBeats: durBeats,
            startTime: startBeat * secPerBeat,
            duration: durBeats * secPerBeat,
            endTime: (startBeat + durBeats) * secPerBeat,
            section: sec.name || ''
          });
        }
        cursorBeat += step.advance;
      }
    }
    sec._startBeat = startSecBeat;
    sec._endBeat = cursorBeat;
  }

  return {
    notes,
    totalBeats: cursorBeat + 4,
    durationSec: (cursorBeat + 4) * secPerBeat
  };
}

// Song definitions
const RAW_SONGS = [
  {
    id: 'monochrome-ballad',
    title: '黑白独白',
    artist: '极简钢琴 · 舒缓跟练',
    tag: '音律跟练 · 每日打卡',
    difficulty: '中',
    difficultyLevel: 2,
    bpm: 92,
    style: 'ballad',
    description: '抒情慢板钢琴节拍，长夹与短收交替，最贴合日常提肛节律。',
    // Am - F - C - G (classic emotive ballad progression)
    chords: [
      [57, 60, 64, 69],
      [53, 57, 60, 65],
      [48, 55, 60, 64],
      [55, 59, 62, 67]
    ],
    melody: [
      72, 71, 69, 64, 67, 69, 72, 71,
      69, 67, 65, 64, 62, 64, 67, 64
    ],
    sections: [
      {
        name: '准备',
        repeat: 1,
        pattern: [{ type: 'rest', advance: 4 }]
      },
      {
        name: '热身 · 轻夹',
        repeat: 2,
        pattern: [
          { type: 'hold', beats: 2.0, advance: 4, label: '夹' },
          { type: 'hold', beats: 2.0, advance: 4, label: '夹' }
        ]
      },
      {
        name: '主歌 · 律动',
        repeat: 2,
        pattern: [
          { type: 'hold', beats: 2.5, advance: 4, label: '夹' },
          { type: 'tap', advance: 1.5, label: '收' },
          { type: 'tap', advance: 2.5, label: '收' },
          { type: 'hold', beats: 3.0, advance: 4, label: '夹' },
          { type: 'hold', beats: 1.5, advance: 4, label: '夹' }
        ]
      },
      {
        name: '副歌 · 进阶强化',
        repeat: 2,
        pattern: [
          { type: 'hold', beats: 3.5, advance: 5, label: '夹' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 2, label: '收' },
          { type: 'hold', beats: 4.0, advance: 6, label: '夹' },
          { type: 'tap', advance: 1, label: '收' }
        ]
      },
      {
        name: '收尾 · 舒缓',
        repeat: 1,
        pattern: [
          { type: 'hold', beats: 3.0, advance: 5, label: '夹' },
          { type: 'hold', beats: 4.0, advance: 6, label: '夹' }
        ]
      }
    ]
  },
  {
    id: 'moonlight-breath',
    title: '月光呼吸',
    artist: '新手入门 · 柔和节拍',
    tag: '音律跟练 · 新手推荐',
    difficulty: '易',
    difficultyLevel: 1,
    bpm: 80,
    style: 'lofi',
    description: '温柔的 Lo-Fi 电钢节奏，动作舒缓、放松间隙充足，适合初学者。',
    // Cmaj7 - Am7 - Fmaj7 - G6
    chords: [
      [48, 55, 59, 64],
      [57, 60, 64, 67],
      [53, 57, 60, 64],
      [55, 59, 62, 64]
    ],
    melody: [
      64, 67, 71, 67, 64, 62, 60, 64,
      65, 69, 72, 69, 67, 64, 62, 60
    ],
    sections: [
      {
        name: '准备',
        repeat: 1,
        pattern: [{ type: 'rest', advance: 4 }]
      },
      {
        name: '基础夹持',
        repeat: 3,
        pattern: [
          { type: 'hold', beats: 2.0, advance: 4, label: '夹' },
          { type: 'hold', beats: 2.0, advance: 4, label: '夹' }
        ]
      },
      {
        name: '耐力保持',
        repeat: 2,
        pattern: [
          { type: 'hold', beats: 3.0, advance: 5, label: '夹' },
          { type: 'hold', beats: 3.0, advance: 5, label: '夹' },
          { type: 'tap', advance: 2, label: '收' }
        ]
      },
      {
        name: '放松收尾',
        repeat: 1,
        pattern: [
          { type: 'hold', beats: 2.5, advance: 5, label: '夹' },
          { type: 'hold', beats: 2.5, advance: 5, label: '夹' }
        ]
      }
    ]
  },
  {
    id: 'pulse-grid',
    title: '灰阶脉动',
    artist: '极简电子 · 快慢交替',
    tag: '音律跟练 · 进阶挑战',
    difficulty: '难',
    difficultyLevel: 3,
    bpm: 112,
    style: 'minimal',
    description: '高密度极简电子节拍，快收连击与深度长夹交替，强化爆发与耐力。',
    // Dm - Bb - F - C
    chords: [
      [50, 57, 60, 65],
      [46, 53, 58, 62],
      [53, 57, 60, 65],
      [48, 55, 60, 64]
    ],
    melody: [
      62, 65, 69, 65, 70, 69, 65, 62,
      65, 69, 72, 69, 67, 64, 60, 64
    ],
    sections: [
      {
        name: '准备',
        repeat: 1,
        pattern: [{ type: 'rest', advance: 4 }]
      },
      {
        name: '节拍唤醒',
        repeat: 2,
        pattern: [
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'hold', beats: 2.0, advance: 4, label: '夹' },
          { type: 'tap', advance: 2, label: '收' }
        ]
      },
      {
        name: '高频连击',
        repeat: 2,
        pattern: [
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 2, label: '收' },
          { type: 'hold', beats: 3.5, advance: 5, label: '夹' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'hold', beats: 2.5, advance: 4, label: '夹' }
        ]
      },
      {
        name: '巅峰持久',
        repeat: 2,
        pattern: [
          { type: 'hold', beats: 5.0, advance: 7, label: '夹' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'tap', advance: 1, label: '收' },
          { type: 'hold', beats: 4.0, advance: 6, label: '夹' }
        ]
      },
      {
        name: '缓释',
        repeat: 1,
        pattern: [
          { type: 'hold', beats: 3.0, advance: 5, label: '夹' }
        ]
      }
    ]
  },
  {
    id: 'deep-zen',
    title: '静夜长持',
    artist: '氛围冥想 · 耐力专练',
    tag: '音律跟练 · 耐力模式',
    difficulty: '易',
    difficultyLevel: 1,
    bpm: 72,
    style: 'ambient',
    description: '深沉空灵的极简长音，专注 4~6 秒深度提肛与等长完全放松。',
    // Em9 - Cmaj7 - G - Dsus4
    chords: [
      [52, 59, 62, 66],
      [48, 55, 59, 64],
      [55, 59, 62, 67],
      [50, 57, 62, 67]
    ],
    melody: [
      66, 64, 62, 59, 64, 62, 59, 55,
      67, 66, 62, 59, 62, 64, 66, 62
    ],
    sections: [
      {
        name: '深呼吸准备',
        repeat: 1,
        pattern: [{ type: 'rest', advance: 4 }]
      },
      {
        name: '深度耐力',
        repeat: 5,
        pattern: [
          { type: 'hold', beats: 4.5, advance: 8, label: '夹' }
        ]
      },
      {
        name: '终末保持',
        repeat: 1,
        pattern: [
          { type: 'hold', beats: 6.0, advance: 9, label: '夹' }
        ]
      }
    ]
  }
];

// Curated audio tracks with offline millisecond-accurate beat-locked charts
const CURATED_AUDIO_SONGS = [
  {
    id: 'ybjc-clip',
    title: 'YBJC 精选段',
    artist: '原声截取 · 0:40-2:00 锁拍',
    tag: '默认推荐 · 精准锁拍',
    difficulty: '中',
    difficultyLevel: 2,
    bpm: 111,
    style: 'audio',
    audioUrl: './assets/music/ybjc-clip.mp3',
    description: '提取自 ybjc.mp4 0:40-2:00 精华段落（111 BPM），鼓点起音精准锁拍，高潮长夹配合圣光曲线。',
    durationSec: 80.0,
    isCustom: false,
    notes: [
      { id: 'yb_0', type: 'hold', label: '夹', startTime: 2.82, duration: 1.622, endTime: 4.442, section: '主歌夹持' },
      { id: 'yb_1', type: 'tap', label: '收', startTime: 5.56, duration: 0.36, endTime: 5.92, section: '鼓点快收' },
      { id: 'yb_2', type: 'tap', label: '收', startTime: 6.08, duration: 0.36, endTime: 6.44, section: '鼓点快收' },
      { id: 'yb_3', type: 'hold', label: '夹', startTime: 7.7, duration: 2.162, endTime: 9.862, section: '副歌长夹' },
      { id: 'yb_4', type: 'hold', label: '夹', startTime: 10.98, duration: 1.622, endTime: 12.602, section: '主歌夹持' },
      { id: 'yb_5', type: 'hold', label: '夹', startTime: 13.64, duration: 2.162, endTime: 15.802, section: '副歌长夹' },
      { id: 'yb_6', type: 'hold', label: '夹', startTime: 16.92, duration: 1.622, endTime: 18.542, section: '主歌夹持' },
      { id: 'yb_7', type: 'hold', label: '夹', startTime: 19.64, duration: 1.622, endTime: 21.262, section: '主歌夹持' },
      { id: 'yb_8', type: 'hold', label: '夹', startTime: 22.3, duration: 2.162, endTime: 24.462, section: '副歌长夹' },
      { id: 'yb_9', type: 'hold', label: '夹', startTime: 25.52, duration: 1.622, endTime: 27.142, section: '主歌夹持' },
      { id: 'yb_10', type: 'hold', label: '夹', startTime: 28.24, duration: 2.162, endTime: 30.402, section: '副歌长夹' },
      { id: 'yb_11', type: 'hold', label: '夹', startTime: 31.52, duration: 2.162, endTime: 33.682, section: '副歌长夹' },
      { id: 'yb_12', type: 'hold', label: '夹', startTime: 34.76, duration: 2.162, endTime: 36.922, section: '副歌长夹' },
      { id: 'yb_13', type: 'hold', label: '夹', startTime: 37.98, duration: 2.162, endTime: 40.142, section: '副歌长夹' },
      { id: 'yb_14', type: 'tap', label: '收', startTime: 41.24, duration: 0.36, endTime: 41.6, section: '鼓点快收' },
      { id: 'yb_15', type: 'tap', label: '收', startTime: 41.76, duration: 0.36, endTime: 42.12, section: '鼓点快收' },
      { id: 'yb_16', type: 'hold', label: '夹', startTime: 43.34, duration: 1.622, endTime: 44.962, section: '主歌夹持' },
      { id: 'yb_17', type: 'hold', label: '夹', startTime: 46.12, duration: 1.622, endTime: 47.742, section: '主歌夹持' },
      { id: 'yb_18', type: 'hold', label: '夹', startTime: 48.76, duration: 2.162, endTime: 50.922, section: '副歌长夹' },
      { id: 'yb_19', type: 'hold', label: '夹', startTime: 51.98, duration: 1.622, endTime: 53.602, section: '主歌夹持' },
      { id: 'yb_20', type: 'hold', label: '夹', startTime: 54.72, duration: 1.622, endTime: 56.342, section: '主歌夹持' },
      { id: 'yb_21', type: 'hold', label: '夹', startTime: 57.4, duration: 2.162, endTime: 59.562, section: '副歌长夹' },
      { id: 'yb_22', type: 'hold', label: '夹', startTime: 60.72, duration: 1.622, endTime: 62.342, section: '主歌夹持' },
      { id: 'yb_23', type: 'hold', label: '夹', startTime: 63.36, duration: 2.162, endTime: 65.522, section: '副歌长夹' },
      { id: 'yb_24', type: 'hold', label: '夹', startTime: 66.58, duration: 2.162, endTime: 68.742, section: '副歌长夹' },
      { id: 'yb_25', type: 'hold', label: '夹', startTime: 69.86, duration: 2.162, endTime: 72.022, section: '副歌长夹' },
      { id: 'yb_26', type: 'hold', label: '夹', startTime: 73.06, duration: 1.622, endTime: 74.682, section: '主歌夹持' }
    ]
  },
  {
    id: 'southern-lotus-disco',
    title: '南方荷塘晨光律动',
    artist: '原创古筝合成器 · 精编鼓点',
    tag: '官方原声 · 精准锁拍',
    difficulty: '中',
    difficultyLevel: 2,
    bpm: 103,
    style: 'audio',
    audioUrl: './assets/music/southern-lotus-disco.mp3',
    description: '103 BPM 荷塘晨光合成器舞曲，主歌快收踩鼓点、副歌 2.3 秒长夹触发满额圣光。',
    durationSec: 60.03,
    isCustom: false,
    notes: [
      { id: 'ld_0', type: 'hold', label: '夹', startTime: 2.76, duration: 1.748, endTime: 4.508, section: '主歌夹持' },
      { id: 'ld_1', type: 'tap', label: '收', startTime: 5.66, duration: 0.36, endTime: 6.02, section: '鼓点快收' },
      { id: 'ld_2', type: 'tap', label: '收', startTime: 6.24, duration: 0.36, endTime: 6.6, section: '鼓点快收' },
      { id: 'ld_3', type: 'hold', label: '夹', startTime: 7.96, duration: 1.748, endTime: 9.708, section: '主歌夹持' },
      { id: 'ld_4', type: 'hold', label: '夹', startTime: 10.86, duration: 1.748, endTime: 12.608, section: '主歌夹持' },
      { id: 'ld_5', type: 'tap', label: '收', startTime: 13.74, duration: 0.36, endTime: 14.1, section: '鼓点快收' },
      { id: 'ld_6', type: 'tap', label: '收', startTime: 14.32, duration: 0.36, endTime: 14.68, section: '鼓点快收' },
      { id: 'ld_7', type: 'hold', label: '夹', startTime: 16.12, duration: 1.748, endTime: 17.868, section: '主歌夹持' },
      { id: 'ld_8', type: 'hold', label: '夹', startTime: 19.06, duration: 2.33, endTime: 21.39, section: '副歌长夹' },
      { id: 'ld_9', type: 'hold', label: '夹', startTime: 22.54, duration: 2.33, endTime: 24.87, section: '副歌长夹' },
      { id: 'ld_10', type: 'hold', label: '夹', startTime: 26.0, duration: 2.33, endTime: 28.33, section: '副歌长夹' },
      { id: 'ld_11', type: 'hold', label: '夹', startTime: 29.48, duration: 2.33, endTime: 31.81, section: '副歌长夹' },
      { id: 'ld_12', type: 'hold', label: '夹', startTime: 33.0, duration: 2.33, endTime: 35.33, section: '副歌长夹' },
      { id: 'ld_13', type: 'hold', label: '夹', startTime: 36.52, duration: 2.33, endTime: 38.85, section: '副歌长夹' },
      { id: 'ld_14', type: 'hold', label: '夹', startTime: 40.0, duration: 2.33, endTime: 42.33, section: '副歌长夹' },
      { id: 'ld_15', type: 'hold', label: '夹', startTime: 43.5, duration: 2.33, endTime: 45.83, section: '副歌长夹' },
      { id: 'ld_16', type: 'hold', label: '夹', startTime: 47.04, duration: 2.33, endTime: 49.37, section: '副歌长夹' },
      { id: 'ld_17', type: 'hold', label: '夹', startTime: 50.52, duration: 2.33, endTime: 52.85, section: '副歌长夹' },
      { id: 'ld_18', type: 'hold', label: '夹', startTime: 53.98, duration: 2.33, endTime: 56.31, section: '副歌长夹' }
    ]
  },
  {
    id: 'southern-radio-march',
    title: '南方全民广播节拍操',
    artist: '原创电声铜管 · 进阶卡点',
    tag: '官方原声 · 高能强化',
    difficulty: '难',
    difficultyLevel: 3,
    bpm: 115,
    style: 'audio',
    audioUrl: './assets/music/southern-radio-march.mp3',
    description: '115 BPM 复古广播体操电子进行曲，三连军鼓快收搭配 3.1 秒高潮长夹，酣畅练透。',
    durationSec: 60.03,
    isCustom: false,
    notes: [
      { id: 'rm_0', type: 'hold', label: '夹', startTime: 2.88, duration: 3.13, endTime: 6.01, section: '副歌长夹' },
      { id: 'rm_1', type: 'tap', label: '收', startTime: 7.06, duration: 0.36, endTime: 7.42, section: '鼓点快收' },
      { id: 'rm_2', type: 'tap', label: '收', startTime: 7.58, duration: 0.36, endTime: 7.94, section: '鼓点快收' },
      { id: 'rm_3', type: 'tap', label: '收', startTime: 8.1, duration: 0.36, endTime: 8.46, section: '鼓点快收' },
      { id: 'rm_4', type: 'hold', label: '夹', startTime: 9.66, duration: 2.087, endTime: 11.747, section: '主歌夹持' },
      { id: 'rm_5', type: 'hold', label: '夹', startTime: 12.8, duration: 2.087, endTime: 14.887, section: '主歌夹持' },
      { id: 'rm_6', type: 'tap', label: '收', startTime: 15.92, duration: 0.36, endTime: 16.28, section: '鼓点快收' },
      { id: 'rm_7', type: 'tap', label: '收', startTime: 16.44, duration: 0.36, endTime: 16.8, section: '鼓点快收' },
      { id: 'rm_8', type: 'tap', label: '收', startTime: 16.96, duration: 0.36, endTime: 17.32, section: '鼓点快收' },
      { id: 'rm_9', type: 'hold', label: '夹', startTime: 18.54, duration: 2.087, endTime: 20.627, section: '主歌夹持' },
      { id: 'rm_10', type: 'hold', label: '夹', startTime: 21.66, duration: 2.087, endTime: 23.747, section: '主歌夹持' },
      { id: 'rm_11', type: 'tap', label: '收', startTime: 24.84, duration: 0.36, endTime: 25.2, section: '鼓点快收' },
      { id: 'rm_12', type: 'tap', label: '收', startTime: 25.36, duration: 0.36, endTime: 25.72, section: '鼓点快收' },
      { id: 'rm_13', type: 'tap', label: '收', startTime: 25.88, duration: 0.36, endTime: 26.24, section: '鼓点快收' },
      { id: 'rm_14', type: 'hold', label: '夹', startTime: 27.44, duration: 2.087, endTime: 29.527, section: '主歌夹持' },
      { id: 'rm_15', type: 'hold', label: '夹', startTime: 30.54, duration: 3.13, endTime: 33.67, section: '副歌长夹' },
      { id: 'rm_16', type: 'tap', label: '收', startTime: 34.7, duration: 0.36, endTime: 35.06, section: '鼓点快收' },
      { id: 'rm_17', type: 'tap', label: '收', startTime: 35.2, duration: 0.36, endTime: 35.56, section: '鼓点快收' },
      { id: 'rm_18', type: 'tap', label: '收', startTime: 35.72, duration: 0.36, endTime: 36.08, section: '鼓点快收' },
      { id: 'rm_19', type: 'hold', label: '夹', startTime: 37.28, duration: 2.087, endTime: 39.367, section: '主歌夹持' },
      { id: 'rm_20', type: 'hold', label: '夹', startTime: 40.4, duration: 2.087, endTime: 42.487, section: '主歌夹持' },
      { id: 'rm_21', type: 'hold', label: '夹', startTime: 43.54, duration: 3.13, endTime: 46.67, section: '副歌长夹' },
      { id: 'rm_22', type: 'hold', label: '夹', startTime: 47.74, duration: 3.13, endTime: 50.87, section: '副歌长夹' },
      { id: 'rm_23', type: 'hold', label: '夹', startTime: 51.9, duration: 3.13, endTime: 55.03, section: '副歌长夹' },
      { id: 'rm_24', type: 'tap', label: '收', startTime: 56.1, duration: 0.36, endTime: 56.46, section: '鼓点快收' },
      { id: 'rm_25', type: 'tap', label: '收', startTime: 56.62, duration: 0.36, endTime: 56.98, section: '鼓点快收' },
      { id: 'rm_26', type: 'tap', label: '收', startTime: 57.14, duration: 0.36, endTime: 57.5, section: '鼓点快收' }
    ]
  }
];

export const BUILTIN_SONGS = [
  ...CURATED_AUDIO_SONGS,
  ...RAW_SONGS.map((song) => {
    const built = buildChart(song.bpm, song.sections);
    return {
      ...song,
      notes: built.notes,
      totalBeats: built.totalBeats,
      durationSec: built.durationSec,
      isCustom: false
    };
  })
];

/**
 * Upgraded Musical Beat/Onset/BPM Auto-Charter for any local AudioBuffer:
 * 1. Computes 20ms dual-band energy envelopes (low-pass ~180Hz kick drum + full-band snare/energy).
 * 2. Builds an adaptive half-wave rectified onset flux function.
 * 3. Estimates exact BPM (76..148 BPM) via weighted autocorrelation and locks beat-grid phase offset.
 * 4. Segments 4-beat bars into high-energy chorus sections (sustained holds for steep K-line glow)
 *    vs rhythmic verse/percussive sections (crisp beat-snapped taps & medium holds).
 */
export function generateChartFromAudioBuffer(audioBuffer, fileName, difficulty = '中') {
  const duration = Math.min(audioBuffer.duration, 300); // cap at 5 min
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
  const sr = audioBuffer.sampleRate;

  // Step 1: 20ms hop (50 Hz) dual-band energy envelope (low-pass kick ~180Hz + full band)
  const hopSec = 0.02;
  const hopSamples = Math.max(64, Math.floor(sr * hopSec));
  const frameCount = Math.floor((duration * sr) / hopSamples);
  const lowEnergy = new Float32Array(frameCount);
  const fullEnergy = new Float32Array(frameCount);

  // 1-pole low-pass coefficient for ~180 Hz kick/bass isolation
  const lpAlpha = Math.min(0.95, (2 * Math.PI * 180) / (sr + 2 * Math.PI * 180));
  let lpState = 0;

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSamples;
    let sumFull = 0;
    let sumLow = 0;
    let count = 0;
    for (let i = 0; i < hopSamples; i += 2) {
      const idx = start + i;
      const sample = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
      lpState += lpAlpha * 2 * (sample - lpState);
      sumFull += sample * sample;
      sumLow += lpState * lpState;
      count++;
    }
    fullEnergy[f] = Math.sqrt(sumFull / Math.max(1, count));
    lowEnergy[f] = Math.sqrt(sumLow / Math.max(1, count));
  }

  // Step 2: Half-wave rectified onset flux + local adaptive baseline subtraction
  const rawOnset = new Float32Array(frameCount);
  for (let f = 1; f < frameCount; f++) {
    const dLow = Math.max(0, lowEnergy[f] - lowEnergy[f - 1]);
    const dFull = Math.max(0, fullEnergy[f] - fullEnergy[f - 1]);
    rawOnset[f] = dLow * 1.65 + dFull * 0.65;
  }

  const onset = new Float32Array(frameCount);
  const winRad = 16; // +/- 320ms adaptive mean
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const lo = Math.max(0, f - winRad);
    const hi = Math.min(frameCount - 1, f + winRad);
    for (let k = lo; k <= hi; k++) sum += rawOnset[k];
    const localMean = sum / (hi - lo + 1);
    onset[f] = Math.max(0, rawOnset[f] - localMean * 1.12);
  }

  // Step 3: Weighted autocorrelation BPM detection in [76, 148] BPM
  const minLag = Math.floor(60 / 148 / hopSec);
  const maxLag = Math.ceil(60 / 76 / hopSec);
  const sampleLimit = Math.min(frameCount, Math.floor(90 / hopSec));
  let bestLag = Math.round(60 / 104 / hopSec);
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
    const prior = Math.exp(-0.5 * Math.pow((candBpm - 108) / 26, 2));
    const score = (corr + corr2 * 0.55) * (0.72 + 0.28 * prior);
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  const detectedBpm = Math.max(76, Math.min(148, Math.round(60 / (bestLag * hopSec))));
  const beatSec = 60 / detectedBpm;

  // Step 4: Lock beat-grid phase offset (0 .. beatSec) maximizing onset hits on beats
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

  let avgFull = 0;
  for (let f = 0; f < frameCount; f++) avgFull += fullEnergy[f];
  avgFull = frameCount > 0 ? avgFull / frameCount : 0.1;

  const sampleBarEnergy = (startT, endT) => {
    const f0 = Math.max(0, Math.floor(startT / hopSec));
    const f1 = Math.min(frameCount - 1, Math.floor(endT / hopSec));
    if (f1 <= f0) return avgFull;
    let s = 0;
    for (let f = f0; f <= f1; f++) s += fullEnergy[f];
    return s / (f1 - f0 + 1);
  };

  const snapToOnset = (gridT) => {
    const centerF = Math.round(gridT / hopSec);
    let bestF = centerF;
    let bestVal = onset[centerF] || 0;
    for (let d = -2; d <= 2; d++) {
      const f = centerF + d;
      if (f >= 0 && f < frameCount && onset[f] > bestVal * 1.15) {
        bestVal = onset[f];
        bestF = f;
      }
    }
    return Math.round(bestF * hopSec * 1000) / 1000;
  };

  // Step 5: Place beat-locked holds & quick pulses following musical energy & Kegel safety pacing
  const cfg = {
    '易': { holdBeats: [3, 4], restBeats: 3, tapRate: 0.22, minRestSec: 1.4 },
    '中': { holdBeats: [3, 4], restBeats: 2, tapRate: 0.36, minRestSec: 1.05 },
    '难': { holdBeats: [4, 6], restBeats: 2, tapRate: 0.48, minRestSec: 0.78 }
  }[difficulty] || { holdBeats: [3, 4], restBeats: 2, tapRate: 0.36, minRestSec: 1.05 };

  let beatIdx = Math.ceil((2.2 - bestPhase) / beatSec);
  const notes = [];
  let phraseCounter = 0;

  while (true) {
    const gridT = bestPhase + beatIdx * beatSec;
    if (gridT >= duration - 2.0) break;

    const barE = sampleBarEnergy(gridT, Math.min(duration, gridT + beatSec * 4));
    const energyRatio = avgFull > 0.0001 ? barE / avgFull : 1;

    if (energyRatio < 0.22) {
      beatIdx += 2;
      continue;
    }

    const isChorus = energyRatio >= 1.12;
    const isPercussive = !isChorus && (phraseCounter % 3 === 1 || (energyRatio < 0.92 && phraseCounter % 2 === 1));

    if (isPercussive && ((phraseCounter * 19) % 100) / 100 < cfg.tapRate + 0.35) {
      const burstCount = difficulty === '难' ? 3 : 2;
      const stepBeats = difficulty === '易' ? 2 : 1;
      for (let b = 0; b < burstCount; b++) {
        const tapGridT = bestPhase + (beatIdx + b * stepBeats) * beatSec;
        if (tapGridT >= duration - 1.6) break;
        const startTime = snapToOnset(tapGridT);
        notes.push({
          id: `c_${notes.length}`,
          type: 'tap',
          label: '收',
          startTime,
          duration: 0.36,
          endTime: Math.round((startTime + 0.36) * 1000) / 1000,
          section: isChorus ? '高潮鼓点' : '主歌快收'
        });
      }
      beatIdx += burstCount * stepBeats + cfg.restBeats;
    } else {
      const holdBeats = isChorus ? cfg.holdBeats[1] : cfg.holdBeats[0];
      const startTime = snapToOnset(gridT);
      const rawDur = holdBeats * beatSec;
      const dur = Math.min(rawDur, duration - 1.5 - startTime);
      if (dur < 0.75) break;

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

  const cleanTitle = fileName.replace(/\.[^/.]+$/, '').slice(0, 22);

  return {
    id: `custom_${Date.now()}`,
    title: cleanTitle || '本地音乐',
    artist: `本地音频 · 鼓点锁拍 ${detectedBpm} BPM`,
    tag: '自定义导入 · 智能扒谱',
    difficulty,
    difficultyLevel: difficulty === '易' ? 1 : difficulty === '难' ? 3 : 2,
    bpm: detectedBpm,
    style: 'custom',
    description: `已自动检测 ${detectedBpm} BPM 与鼓点起音，副歌自动安排长夹、鼓点自动对齐快收。`,
    notes,
    durationSec: duration,
    isCustom: true,
    audioBuffer
  };
}
