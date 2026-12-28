/**
 * Main UI controller for KegelRhythm web prototype.
 * Connects AudioEngine, GameEngine, CanvasRenderer, 4-language Gov i18n,
 * and live clamp-triggered Holy Glow + Language Flip/Overlay.
 */
import { BUILTIN_SONGS, loadSavedYbjcCharts, generateChartFromAudioBuffer } from './core/charts.js';
import { AudioEngine } from './core/audioEngine.js';
import { GameEngine } from './core/gameEngine.js';
import { FaceSkyFilter, isIOSDevice } from './core/faceSkyFilter.js';
import { CanvasRenderer } from './renderer/canvasRenderer.js';
import { I18N } from './core/i18n.js';

const canvas = document.getElementById('gameCanvas');
const appShell = document.getElementById('appShell');
const govStage = document.getElementById('govStage');
const touchZone = document.getElementById('touchZone');

// HUD & Gov Portal elements
const hudTag = document.getElementById('hudTag');
const policyMeta = document.getElementById('policyMeta');
const govSeal = document.getElementById('govSeal');
const platformName = document.getElementById('platformName');
const platformVersion = document.getElementById('platformVersion');
const moduleLabel = document.getElementById('moduleLabel');
const moduleName = document.getElementById('moduleName');
const tickerBadge = document.getElementById('tickerBadge');
const tickerTrack = document.getElementById('tickerTrack');
const stageHeroTitle = document.getElementById('stageHeroTitle');

const hudSongTitle = document.getElementById('hudSongTitle');
const hudSongArtist = document.getElementById('hudSongArtist');
const hudDiffLabel = document.getElementById('hudDiffLabel');
const hudDifficulty = document.getElementById('hudDifficulty');
const progressFill = document.getElementById('progressFill');
const beatPrefix = document.getElementById('beatPrefix');
const beatPercent = document.getElementById('beatPercent');
const beatSuffix = document.getElementById('beatSuffix');
const hudHoldLabel = document.getElementById('hudHoldLabel');
const hudHoldSec = document.getElementById('hudHoldSec');
const hudModeChip = document.getElementById('hudModeChip');
const hudScoreLabel = document.getElementById('hudScoreLabel');
const hudScore = document.getElementById('hudScore');
const hudScoreChip = document.getElementById('hudScoreChip');
const promptMain = document.getElementById('promptMain');
const promptBlessing = document.getElementById('promptBlessing');
const promptSub = document.getElementById('promptSub');
const streakPill = document.getElementById('streakPill');
const sloganBar = document.getElementById('sloganBar');
const sloganText = document.getElementById('sloganText');
const startCtaText = document.getElementById('startCtaText');
const footerCopyright = document.getElementById('footerCopyright');

// Language switcher buttons (中 | EN | 日 | ไทย)
const langButtons = Array.from(document.querySelectorAll('.lang-switch-btn[data-lang]'));

// Sky face camera controls & toast
const btnCamera = document.getElementById('btnCamera');
const btnEnableSkyFace = document.getElementById('btnEnableSkyFace');
const skyActiveControls = document.getElementById('skyActiveControls');
const btnDisableSkyFace = document.getElementById('btnDisableSkyFace');
const toastMsg = document.getElementById('toastMsg');

// Buttons & modals
const btnStartCta = document.getElementById('btnStartCta');
const btnSongs = document.getElementById('btnSongs');
const btnCloseSongs = document.getElementById('btnCloseSongs');
const btnMode = document.getElementById('btnMode');
const modeBadge = document.getElementById('modeBadge');
const btnMute = document.getElementById('btnMute');
const iconSoundOn = document.getElementById('iconSoundOn');
const iconSoundOff = document.getElementById('iconSoundOff');
const btnPause = document.getElementById('btnPause');
const iconPause = document.getElementById('iconPause');
const iconPlay = document.getElementById('iconPlay');
const btnRestart = document.getElementById('btnRestart');
const btnProjectInfo = document.getElementById('btnProjectInfo');
const btnFooterInfo = document.getElementById('btnFooterInfo');
const infoModal = document.getElementById('infoModal');
const btnCloseInfo = document.getElementById('btnCloseInfo');

// Info modal elements
const infoEyebrow = document.getElementById('infoEyebrow');
const infoTitle = document.getElementById('infoTitle');
const govInfoTable = document.getElementById('govInfoTable');
const infoSloganHeading = document.getElementById('infoSloganHeading');
const infoSloganList = document.getElementById('infoSloganList');
const infoNoticeHeading = document.getElementById('infoNoticeHeading');
const infoNoticeList = document.getElementById('infoNoticeList');
const infoCopyright = document.getElementById('infoCopyright');

// Song / Pause / Result modal elements
const songModal = document.getElementById('songModal');
const songModalEyebrow = document.getElementById('songModalEyebrow');
const songModalTitle = document.getElementById('songModalTitle');
const songModalDesc = document.getElementById('songModalDesc');
const songListEl = document.getElementById('songList');
const importTitle = document.getElementById('importTitle');
const importDesc = document.getElementById('importDesc');
const audioFileInput = document.getElementById('audioFileInput');
const importDifficulty = document.getElementById('importDifficulty');
const importBtnLabel = document.getElementById('importBtnLabel');

const pauseModal = document.getElementById('pauseModal');
const pauseEyebrow = document.getElementById('pauseEyebrow');
const pauseTitle = document.getElementById('pauseTitle');
const pauseSub = document.getElementById('pauseSub');
const btnResume = document.getElementById('btnResume');
const btnPauseRestart = document.getElementById('btnPauseRestart');
const btnPauseSongs = document.getElementById('btnPauseSongs');

const resultModal = document.getElementById('resultModal');
const resEyebrow = document.getElementById('resEyebrow');
const resSongTitle = document.getElementById('resSongTitle');
const resBeatText = document.getElementById('resBeatText');
const resGrade = document.getElementById('resGrade');
const resLblSqueezes = document.getElementById('resLblSqueezes');
const resLblHold = document.getElementById('resLblHold');
const resLblAcc = document.getElementById('resLblAcc');
const resLblCombo = document.getElementById('resLblCombo');
const resLblPerfect = document.getElementById('resLblPerfect');
const resLblGood = document.getElementById('resLblGood');
const resLblMiss = document.getElementById('resLblMiss');
const resSqueezes = document.getElementById('resSqueezes');
const resHoldSec = document.getElementById('resHoldSec');
const resAccuracy = document.getElementById('resAccuracy');
const resMaxCombo = document.getElementById('resMaxCombo');
const resPerfect = document.getElementById('resPerfect');
const resGood = document.getElementById('resGood');
const resMiss = document.getElementById('resMiss');
const resArchiveNote = document.getElementById('resArchiveNote');
const btnPlayAgain = document.getElementById('btnPlayAgain');
const btnResultSongs = document.getElementById('btnResultSongs');

// Instantiate subsystems
const audio = new AudioEngine();
const engine = new GameEngine();
const faceFilter = new FaceSkyFilter();
const renderer = new CanvasRenderer(canvas);

const songs = [...BUILTIN_SONGS];
let currentSong = songs[0];
let activePointerId = null;
let lastFrameMs = performance.now();
let toastTimer = null;

// Language state: baseLang is user's chosen language; activeLang flips during lotus clamp!
let baseLang = 'zh';
let activeLang = 'zh';
let isClampGlowing = false;
let sloganIdx = 0;

function getPack(lang = activeLang) {
  return I18N[lang] || I18N.zh;
}

function renderSlogan() {
  const pack = getPack();
  if (sloganText) {
    sloganText.textContent = pack.slogans[sloganIdx % pack.slogans.length];
  }
}

function rotateSlogan() {
  sloganIdx = (sloganIdx + 1) % 5;
  renderSlogan();
}

setInterval(rotateSlogan, 4800);
if (sloganBar) {
  sloganBar.addEventListener('click', rotateSlogan);
}

function showToast(text, durationMs = 2400) {
  if (!text) return;
  toastMsg.textContent = text;
  toastMsg.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMsg.classList.add('hidden');
  }, durationMs);
}

function syncCameraUI() {
  const isOn = faceFilter.active;
  btnCamera.classList.toggle('is-on', isOn);
  btnEnableSkyFace.classList.toggle('hidden', isOn);
  skyActiveControls.classList.toggle('hidden', !isOn);
}

faceFilter.onStatusChange = (status, message) => {
  syncCameraUI();
  if (message) {
    showToast(message, status === 'error' ? 3600 : 2200);
  }
};

async function toggleCamera() {
  if (faceFilter.active) {
    faceFilter.stop(true);
  } else {
    await faceFilter.start({ silent: false });
  }
  syncCameraUI();
}

/**
 * Default-ON camera startup strategy:
 * - On iPhone / iOS Safari: triggers cleanly inside the user's "Start" tap gesture so Safari allows getUserMedia.
 * - On Desktop / Android: auto-starts silently on load if permission is already granted, or activates on first Start.
 */
function ensureDefaultCameraOnStart() {
  if (faceFilter.active || faceFilter.loading || faceFilter.userDisabled) return;
  // Trigger synchronously inside the user gesture for iOS Safari compatibility
  faceFilter.start({ silent: true }).then(() => syncCameraUI());
}

async function tryAutoCameraOnLoad() {
  if (isIOSDevice() || faceFilter.userDisabled) return;
  try {
    if (navigator.permissions && navigator.permissions.query) {
      const perm = await navigator.permissions.query({ name: 'camera' });
      if (perm.state === 'granted') {
        await faceFilter.start({ silent: true });
        syncCameraUI();
      }
    }
  } catch (_) {
    // Permissions API unsupported; will auto-start cleanly on first Start tap
  }
}

function vibrate(ms) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch (_) {
      // ignore unsupported vibration
    }
  }
}

function getSongDisplay(song, lang = activeLang) {
  const pack = getPack(lang);
  const tr = pack.songs && pack.songs[song.id];
  return {
    title: tr ? tr.title : song.title,
    artist: tr ? tr.artist : song.artist,
    desc: tr ? tr.desc : song.description,
    difficulty: (pack.diffMap && pack.diffMap[song.difficulty]) || song.difficulty
  };
}

function syncSongHud() {
  const disp = getSongDisplay(currentSong);
  hudSongTitle.textContent = disp.title;
  hudSongArtist.textContent = disp.artist;
  hudDifficulty.textContent = disp.difficulty;
}

function syncLangButtons() {
  for (const btn of langButtons) {
    const l = btn.dataset.lang;
    btn.classList.toggle('is-active', l === activeLang);
  }
}

function applyDisplayLanguage(lang, { skipTickerReset = false } = {}) {
  if (!I18N[lang]) lang = 'zh';
  activeLang = lang;
  engine.lang = lang;
  const pack = getPack(lang);

  // Toggle foreign gov-site layout bug classes (Chinese stays pristine!)
  document.body.classList.toggle('lang-buggy', lang !== 'zh');
  document.body.classList.toggle('lang-en', lang === 'en');
  document.body.classList.toggle('lang-ja', lang === 'ja');
  document.body.classList.toggle('lang-th', lang === 'th');

  document.documentElement.lang = pack.htmlLang;
  document.title = pack.pageTitle;
  syncLangButtons();

  // Top 3-tier gov masthead
  if (hudTag) hudTag.textContent = pack.policyName;
  if (policyMeta) policyMeta.innerHTML = pack.policyMeta;
  if (govSeal) govSeal.textContent = pack.seal;
  if (platformName) platformName.textContent = pack.platformName;
  if (platformVersion) platformVersion.textContent = pack.platformVersion;
  if (moduleLabel) moduleLabel.textContent = pack.moduleLabel;
  if (moduleName) moduleName.innerHTML = pack.moduleName;

  // Nav controls
  btnSongs.textContent = pack.navSongs;
  modeBadge.textContent = engine.mode === 'guide' ? pack.navModeGuide : pack.navModePlay;
  btnCamera.textContent = pack.navCamera;
  iconSoundOn.textContent = pack.navSoundOn;
  iconSoundOff.textContent = pack.navSoundOff;
  iconPause.textContent = pack.navPause;
  iconPlay.textContent = pack.navPlay;
  if (btnProjectInfo) btnProjectInfo.textContent = pack.navInfo;

  // System Rolling Notice Marquee
  if (tickerBadge) tickerBadge.textContent = pack.tickerBadge;
  if (tickerTrack && !skipTickerReset) {
    tickerTrack.innerHTML = [
      ...pack.notices.map((n) => `<span class="ticker-item">${n}</span>`),
      ...pack.notices.map((n) => `<span class="ticker-item" aria-hidden="true">${n}</span>`)
    ].join('');
  } else if (tickerTrack) {
    const items = tickerTrack.querySelectorAll('.ticker-item');
    items.forEach((el, i) => {
      el.textContent = pack.notices[i % pack.notices.length];
    });
  }

  // Stage Hero & Telemetry
  if (stageHeroTitle) stageHeroTitle.innerHTML = pack.heroTitleHtml;
  if (hudDiffLabel) hudDiffLabel.textContent = pack.diffLabel;
  if (hudHoldLabel) hudHoldLabel.textContent = pack.holdLabel;
  if (hudScoreLabel) hudScoreLabel.textContent = pack.scoreLabel;
  hudModeChip.textContent = engine.mode === 'guide' ? pack.modeChipGuide : pack.modeChipPlay;
  if (beatPrefix) beatPrefix.textContent = pack.beatPrefix;
  if (beatSuffix) beatSuffix.textContent = pack.beatSuffix;
  btnEnableSkyFace.textContent = pack.skyOn;
  btnDisableSkyFace.textContent = pack.skyOff;
  if (startCtaText) startCtaText.textContent = pack.startCta;

  // Slogan bar & footer
  renderSlogan();
  updateStreakText();
  if (btnFooterInfo) btnFooterInfo.textContent = pack.footerInfo;
  btnRestart.textContent = pack.footerRestart;
  if (footerCopyright) footerCopyright.innerHTML = pack.copyrightHtml;

  // Filing Info Modal
  if (infoEyebrow) infoEyebrow.textContent = pack.infoEyebrow;
  if (infoTitle) infoTitle.textContent = pack.infoTitle;
  if (govInfoTable) {
    govInfoTable.innerHTML = `
      <thead><tr><th>${pack.tableHeaders[0]}</th><th>${pack.tableHeaders[1]}</th></tr></thead>
      <tbody>${pack.tableRows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody>
    `;
  }
  if (infoSloganHeading) infoSloganHeading.textContent = pack.infoSloganHeading;
  if (infoSloganList) {
    infoSloganList.innerHTML = pack.slogans.map((s) => `<li>${s}</li>`).join('');
  }
  if (infoNoticeHeading) infoNoticeHeading.textContent = pack.infoNoticeHeading;
  if (infoNoticeList) {
    infoNoticeList.innerHTML = pack.notices.map((n) => `<li>${n}</li>`).join('');
  }
  if (infoCopyright) infoCopyright.innerHTML = pack.infoCopyrightHtml;

  // Song, Pause & Result Modals
  if (songModalEyebrow) songModalEyebrow.textContent = pack.songModalEyebrow;
  if (songModalTitle) songModalTitle.textContent = pack.songModalTitle;
  if (songModalDesc) songModalDesc.textContent = pack.songModalDesc;
  if (importTitle) importTitle.textContent = pack.importTitle;
  if (importDesc) importDesc.textContent = pack.importDesc;
  importBtnLabel.textContent = pack.importBtn;

  if (pauseEyebrow) pauseEyebrow.textContent = pack.pauseEyebrow;
  if (pauseTitle) pauseTitle.textContent = pack.pauseTitle;
  if (pauseSub) pauseSub.textContent = pack.pauseSub;
  btnResume.textContent = pack.btnResume;
  btnPauseRestart.textContent = pack.btnPauseRestart;
  btnPauseSongs.textContent = pack.btnPauseSongs;

  if (resEyebrow) resEyebrow.textContent = pack.resEyebrow;
  if (resLblSqueezes) resLblSqueezes.textContent = pack.resLblSqueezes;
  if (resLblHold) resLblHold.textContent = pack.resLblHold;
  if (resLblAcc) resLblAcc.textContent = pack.resLblAcc;
  if (resLblCombo) resLblCombo.textContent = pack.resLblCombo;
  if (resLblPerfect) resLblPerfect.textContent = pack.resLblPerfect;
  if (resLblGood) resLblGood.textContent = pack.resLblGood;
  if (resLblMiss) resLblMiss.textContent = pack.resLblMiss;
  if (resArchiveNote) resArchiveNote.textContent = pack.resArchiveNote;
  btnPlayAgain.textContent = pack.btnPlayAgain;
  btnResultSongs.textContent = pack.btnResultSongs;

  syncSongHud();
  renderSongList();
  requestAnimationFrame(handleResize);
}

for (const btn of langButtons) {
  btn.addEventListener('click', () => {
    const lang = btn.dataset.lang;
    if (!I18N[lang]) return;
    baseLang = lang;
    isClampGlowing = false;
    if (govStage) govStage.classList.remove('is-clamping-glow');
    applyDisplayLanguage(baseLang);
    showToast(getPack(baseLang).toastLang);
  });
}

// Engine event bindings (SFX + haptics + session finish)
engine.onEvent = (type, payload) => {
  if (type === 'clampStart') {
    audio.playClampSound(false);
    vibrate(20);
  } else if (type === 'clampEnd') {
    audio.playReleaseSound();
    vibrate(10);
  } else if (type === 'hit') {
    if (payload.quality === 'PERFECT') {
      audio.playSqueezeHit(payload.quality);
    }
    vibrate(payload.type === 'tap' ? 18 : 25);
  } else if (type === 'holdComplete') {
    audio.playHoldComplete();
    vibrate(14);
  } else if (type === 'miss') {
    audio.playSqueezeHit('MISS');
  } else if (type === 'guideCue') {
    audio.playGuideCue(payload.isSqueeze, payload.isTap);
    vibrate(payload.isSqueeze ? 22 : 10);
  } else if (type === 'finish') {
    audio.stop();
    if (isClampGlowing) {
      isClampGlowing = false;
      if (govStage) govStage.classList.remove('is-clamping-glow');
    }
    showResultModal(payload);
  }
};

function selectSong(song, autoStart = false) {
  currentSong = song;
  audio.stop();
  engine.loadSong(song);

  syncSongHud();
  progressFill.style.width = '0%';
  beatPercent.textContent = '0%';
  hudScore.textContent = '0';
  hudHoldSec.textContent = '0.0s';

  updateStartVisibility();
  updatePauseIcon();
  renderSongList();

  if (autoStart) {
    startRun();
  }
}

async function startRun() {
  hideAllModals();
  // Activate AudioContext & default front camera synchronously inside the user gesture (critical for iPhone Safari!)
  audio.ensureContext();
  ensureDefaultCameraOnStart();

  if (currentSong && currentSong.audioUrl && !currentSong.audioBuffer) {
    showToast(activeLang === 'en' ? 'Loading audio track...' : '正在加载配乐音频...', 1800);
    try {
      await audio.ensureSongLoaded(currentSong);
    } catch (err) {
      console.error('Audio load error:', err);
      showToast('音频加载失败，请切换其他曲目');
      return;
    }
  }

  engine.start();
  audio.start(currentSong, 0);
  updateStartVisibility();
  updatePauseIcon();
}

function togglePause() {
  if (engine.state === 'playing') {
    engine.pause();
    audio.pause();
    if (isClampGlowing) {
      isClampGlowing = false;
      if (govStage) govStage.classList.remove('is-clamping-glow');
    }
    pauseModal.classList.remove('hidden');
    pauseModal.setAttribute('aria-hidden', 'false');
    updatePauseIcon();
  } else if (engine.state === 'paused') {
    resumeRun();
  } else if (engine.state === 'idle') {
    startRun();
  }
}

function resumeRun() {
  if (engine.state !== 'paused') return;
  pauseModal.classList.add('hidden');
  pauseModal.setAttribute('aria-hidden', 'true');
  engine.resume();
  audio.resume();
  updatePauseIcon();
}

function hideAllModals() {
  [songModal, pauseModal, resultModal, infoModal].forEach((m) => {
    if (!m) return;
    m.classList.add('hidden');
    m.setAttribute('aria-hidden', 'true');
  });
}

function updateStartVisibility() {
  if (engine.state === 'idle') {
    btnStartCta.classList.remove('hidden');
  } else {
    btnStartCta.classList.add('hidden');
  }
}

function updatePauseIcon() {
  const isPlaying = engine.state === 'playing';
  iconPause.classList.toggle('hidden', !isPlaying);
  iconPlay.classList.toggle('hidden', isPlaying);
}

function updateStreakText() {
  const days = engine.stats.streakDays || 0;
  streakPill.textContent = getPack().streakDays(days);
}

function showResultModal(summary) {
  const pack = getPack();
  const disp = getSongDisplay(currentSong);
  resSongTitle.textContent = `${disp.title} · ${pack.diffLabel}${disp.difficulty}`;
  resBeatText.textContent = pack.resBeat(summary.beatPercent);
  resGrade.textContent = summary.grade;
  resSqueezes.textContent = pack.resSqueezes(summary.completedSqueezes);
  resHoldSec.textContent = pack.resHoldSec(summary.totalHoldSeconds);
  resAccuracy.textContent = `${summary.accuracy}%`;
  resMaxCombo.textContent = `${summary.maxCombo}`;
  resPerfect.textContent = `${summary.perfect}`;
  resGood.textContent = `${summary.good}`;
  resMiss.textContent = `${summary.miss}`;

  updateStreakText();
  resultModal.classList.remove('hidden');
  resultModal.setAttribute('aria-hidden', 'false');
  updatePauseIcon();
}

function renderSongList() {
  const pack = getPack();
  songListEl.innerHTML = '';
  for (const song of songs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `song-item${song.id === currentSong.id ? ' active' : ''}`;

    const mins = Math.floor(song.durationSec / 60);
    const secs = Math.floor(song.durationSec % 60).toString().padStart(2, '0');
    const best = engine.stats.bestScores[song.id];
    const disp = getSongDisplay(song);
    const bestTxt = best ? pack.bestFmt(best) : '';

    btn.innerHTML = `
      <div class="song-item-top">
        <span class="song-item-title">${disp.title}</span>
        <div class="song-item-meta">
          <span>${song.bpm} BPM</span>
          <span>${mins}:${secs}</span>
          <span class="diff-chip">${disp.difficulty}</span>
        </div>
      </div>
      <div class="song-item-desc">${disp.desc}${bestTxt}</div>
    `;

    btn.addEventListener('click', () => {
      selectSong(song, false);
      hideAllModals();
    });
    songListEl.appendChild(btn);
  }
}

// ==================== INPUT HANDLING (Touch / Mouse / Keyboard) ====================

function handlePressStart() {
  if (engine.state === 'idle') {
    startRun();
    return;
  }
  if (engine.state === 'playing') {
    engine.pressDown();
  }
}

function handlePressEnd() {
  engine.pressUp();
}

touchZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (activePointerId !== null) return;
  activePointerId = e.pointerId;
  touchZone.setPointerCapture(e.pointerId);
  handlePressStart();
});

touchZone.addEventListener('pointerup', (e) => {
  if (e.pointerId !== activePointerId) return;
  activePointerId = null;
  handlePressEnd();
});

touchZone.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== activePointerId) return;
  activePointerId = null;
  handlePressEnd();
});

const SQUEEZE_KEYS = new Set(['Space', 'Enter', 'KeyJ', 'KeyK', 'ArrowDown']);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (infoModal && !infoModal.classList.contains('hidden')) {
      hideAllModals();
    } else if (!songModal.classList.contains('hidden')) {
      hideAllModals();
    } else if (engine.state === 'playing' || engine.state === 'paused') {
      togglePause();
    }
    return;
  }

  if (
    !songModal.classList.contains('hidden') ||
    !resultModal.classList.contains('hidden') ||
    !pauseModal.classList.contains('hidden') ||
    (infoModal && !infoModal.classList.contains('hidden'))
  ) {
    return;
  }

  if (SQUEEZE_KEYS.has(e.code)) {
    e.preventDefault();
    if (!e.repeat) {
      handlePressStart();
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (SQUEEZE_KEYS.has(e.code)) {
    e.preventDefault();
    handlePressEnd();
  }
});

window.addEventListener('blur', () => {
  activePointerId = null;
  engine.pressUp();
});

// ==================== BUTTON CONTROLS ====================

function openInfoModal() {
  if (engine.state === 'playing') {
    engine.pause();
    audio.pause();
    updatePauseIcon();
  }
  if (infoModal) {
    infoModal.classList.remove('hidden');
    infoModal.setAttribute('aria-hidden', 'false');
  }
}

if (btnProjectInfo) btnProjectInfo.addEventListener('click', openInfoModal);
if (btnFooterInfo) btnFooterInfo.addEventListener('click', openInfoModal);
if (btnCloseInfo) {
  btnCloseInfo.addEventListener('click', () => {
    infoModal.classList.add('hidden');
    infoModal.setAttribute('aria-hidden', 'true');
    if (engine.state === 'paused') {
      resumeRun();
    }
  });
}

btnStartCta.addEventListener('click', () => startRun());

btnSongs.addEventListener('click', () => {
  if (engine.state === 'playing') {
    engine.pause();
    audio.pause();
    updatePauseIcon();
  }
  renderSongList();
  songModal.classList.remove('hidden');
  songModal.setAttribute('aria-hidden', 'false');
});

btnCloseSongs.addEventListener('click', () => {
  songModal.classList.add('hidden');
  songModal.setAttribute('aria-hidden', 'true');
  if (engine.state === 'paused') {
    resumeRun();
  }
});

btnMode.addEventListener('click', () => {
  const next = engine.mode === 'guide' ? 'play' : 'guide';
  engine.setMode(next);
  const pack = getPack();
  modeBadge.textContent = next === 'guide' ? pack.navModeGuide : pack.navModePlay;
  hudModeChip.textContent = next === 'guide' ? pack.modeChipGuide : pack.modeChipPlay;
  if (hudScoreChip) {
    hudScoreChip.classList.toggle('hidden', next === 'guide');
  }
  showToast(next === 'guide' ? pack.toastGuide : pack.toastPlay);
});

btnCamera.addEventListener('click', () => toggleCamera());
btnEnableSkyFace.addEventListener('click', () => toggleCamera());
btnDisableSkyFace.addEventListener('click', () => {
  faceFilter.stop(true);
  syncCameraUI();
});

btnMute.addEventListener('click', () => {
  const nextMuted = !audio.muted;
  audio.setMuted(nextMuted);
  iconSoundOn.classList.toggle('hidden', nextMuted);
  iconSoundOff.classList.toggle('hidden', !nextMuted);
});

btnPause.addEventListener('click', () => togglePause());
btnResume.addEventListener('click', () => resumeRun());

btnRestart.addEventListener('click', () => startRun());
btnPauseRestart.addEventListener('click', () => startRun());
btnPlayAgain.addEventListener('click', () => startRun());

btnPauseSongs.addEventListener('click', () => {
  pauseModal.classList.add('hidden');
  renderSongList();
  songModal.classList.remove('hidden');
  songModal.setAttribute('aria-hidden', 'false');
});

btnResultSongs.addEventListener('click', () => {
  resultModal.classList.add('hidden');
  renderSongList();
  songModal.classList.remove('hidden');
  songModal.setAttribute('aria-hidden', 'false');
});

audioFileInput.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  importBtnLabel.textContent = 'Parsing audio & generating chart...';
  try {
    const buffer = await audio.decodeAudioFile(file);
    const customSong = generateChartFromAudioBuffer(buffer, file.name, importDifficulty.value);
    songs.unshift(customSong);
    selectSong(customSong, true);
  } catch (err) {
    console.error('Audio decode error:', err);
    importBtnLabel.textContent = 'Decode failed (MP3 / WAV / OGG)';
    setTimeout(() => {
      importBtnLabel.textContent = getPack().importBtn;
    }, 2400);
    return;
  } finally {
    audioFileInput.value = '';
  }
  importBtnLabel.textContent = getPack().importBtn;
});

// ==================== RESIZE & MAIN LOOP ====================

function handleResize() {
  const target = govStage || appShell;
  const rect = target.getBoundingClientRect();
  renderer.resize(rect.width, rect.height);
}

window.addEventListener('resize', handleResize);
handleResize();

function tick(nowMs) {
  const dt = (nowMs - lastFrameMs) / 1000;
  lastFrameMs = nowMs;

  if (engine.state === 'playing') {
    const audioTime = audio.getCurrentTime();
    engine.update(audioTime, dt);

    // Sync HUD
    progressFill.style.width = `${(engine.getProgress() * 100).toFixed(2)}%`;
    beatPercent.textContent = `${engine.getBeatPercent()}%`;
    hudScore.textContent = `${engine.score}`;
    hudHoldSec.textContent = `${engine.totalHoldSeconds.toFixed(1)}s`;
  }

  // Live Lotus Clamp -> Continuous steepening K-line GLOW (capped at 85% peak brightness)
  const glowLevel = engine.state === 'playing' ? Math.min(1, engine.glowCharge || 0) * 0.85 : 0;
  if (govStage) {
    govStage.style.setProperty('--glow-level', glowLevel.toFixed(3));
    const activeGlow = glowLevel > 0.04;
    if (activeGlow !== isClampGlowing) {
      isClampGlowing = activeGlow;
      govStage.classList.toggle('is-clamping-glow', activeGlow);
    }
  }

  // Update bottom big prompt
  const prompt = engine.getPromptState();
  if (promptMain.textContent !== prompt.text) {
    promptMain.textContent = prompt.text;
  }
  promptMain.classList.toggle('is-active', prompt.active);
  if (promptBlessing && prompt.blessing && promptBlessing.textContent !== prompt.blessing) {
    promptBlessing.textContent = prompt.blessing;
  }
  if (promptSub.textContent !== prompt.sub) {
    promptSub.textContent = prompt.sub;
  }

  const spectrum = engine.state === 'playing' ? audio.getSpectrum(32) : null;
  const skyFaceFrame = faceFilter.updateAndGetFrame(nowMs);
  renderer.render(engine, nowMs / 1000, spectrum, skyFaceFrame);
  requestAnimationFrame(tick);
}

// Initialize default song, load saved 4-section ybjc-charts.json, Chinese UI & start render loop
updateStreakText();
syncCameraUI();
applyDisplayLanguage('zh');
selectSong(currentSong, false);
loadSavedYbjcCharts(songs).then((ok) => {
  if (ok && engine.state === 'idle') {
    selectSong(currentSong, false);
  }
});
tryAutoCameraOnLoad();
requestAnimationFrame(tick);
