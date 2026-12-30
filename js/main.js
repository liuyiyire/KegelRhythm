/**
 * Main UI controller for KegelRhythm web prototype.
 * Connects AudioEngine, GameEngine, CanvasRenderer, 4-language Gov i18n,
 * and live clamp-triggered Holy Glow + Language Flip/Overlay.
 */
import { BUILTIN_SONGS, loadSavedYbjcCharts, generateChartFromAudioBuffer } from './core/charts.js';
import { saveCustomTrack, loadAllCustomTracks, deleteCustomTrack } from './core/customTrackStore.js';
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

// Language slider & top-to-bottom ordered UI tier elements
const langSwitcher = document.getElementById('langSwitcher');
const langSliderThumb = document.getElementById('langSliderThumb');
const langButtons = Array.from(document.querySelectorAll('.lang-switch-btn[data-lang]'));

// Zone containers ordered top (index 0) -> bottom (index 12) for cascading soft language transition
const zonePolicy = document.querySelector('.gov-tier-policy');
const zonePlatform = document.querySelector('.gov-tier-platform');
const zoneModule = document.querySelector('.gov-tier-module');
const zoneTicker = document.querySelector('.gov-ticker');
const zoneSongLine = document.querySelector('.stage-song-line');
const zoneBeatStat = document.querySelector('.beat-stat');
const zoneLiveStrip = document.getElementById('liveStrip');
const zoneFaceBar = document.getElementById('faceFilterBar');
const zoneFooterOps = document.querySelector('.footer-ops');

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
const btnFooterImport = document.getElementById('btnFooterImport');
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
const songListHeading = document.getElementById('songListHeading');
const songListEl = document.getElementById('songList');
const customImportBox = document.getElementById('customImportBox');
const importTitle = document.getElementById('importTitle');
const importDesc = document.getElementById('importDesc');
const audioFileInput = document.getElementById('audioFileInput');
const videoFileInput = document.getElementById('videoFileInput');
const importDifficulty = document.getElementById('importDifficulty');
const importBtnLabel = document.getElementById('importBtnLabel');
const importVideoBtnLabel = document.getElementById('importVideoBtnLabel');
const importStatus = document.getElementById('importStatus');
const customPreviewPanel = document.getElementById('customPreviewPanel');
const previewSourceBadge = document.getElementById('previewSourceBadge');
const previewTrackName = document.getElementById('previewTrackName');
const previewTrackMeta = document.getElementById('previewTrackMeta');
const previewWaveCanvas = document.getElementById('previewWaveCanvas');
const previewHoldCount = document.getElementById('previewHoldCount');
const previewTapCount = document.getElementById('previewTapCount');
const previewSaveHint = document.getElementById('previewSaveHint');
const previewDiffLabel = document.getElementById('previewDiffLabel');
const previewTempoLabel = document.getElementById('previewTempoLabel');
const previewDiffSeg = document.getElementById('previewDiffSeg');
const previewTempoSeg = document.getElementById('previewTempoSeg');
const btnStartCustomPreview = document.getElementById('btnStartCustomPreview');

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
let previewCustomSong = null;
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

function syncLangButtons(pos = sliderPos) {
  const nearest = Math.max(0, Math.min(LANG_ORDER.length - 1, Math.round(pos)));
  for (let i = 0; i < langButtons.length; i++) {
    langButtons[i].classList.toggle('is-active', i === nearest);
  }
}

// ==================== SOFT SLIDING TOP-TO-BOTTOM LANGUAGE CASCADE (13 ORDERED TIERS) ====================
const LANG_ORDER = ['zh', 'en', 'ja', 'th'];
const CASCADE_COUNT = 13;
const zoneLangs = new Array(CASCADE_COUNT).fill(null);
let sliderPos = 0;            // Continuous 0..3 position of the red sliding thumb
let cascadeOriginIdx = 0;     // Starting integer slot of current drag/click gesture
let sliderAnimRaf = null;
let lastStageHeight = 0;

function pulseZone(el) {
  if (!el) return;
  el.classList.remove('lang-cascade-pop');
  void el.offsetWidth;
  el.classList.add('lang-cascade-pop');
}

function setZoneAttr(el, lang) {
  if (el) el.dataset.zlang = lang;
}

/**
 * Applies language `lang` to a single top-to-bottom UI tier `index` (0 = topmost, 12 = bottommost).
 */
function applyZoneLanguage(index, lang, animate = true) {
  if (zoneLangs[index] === lang) return;
  zoneLangs[index] = lang;
  const pack = getPack(lang);

  switch (index) {
    case 0: // Tier 1: Policy Engineering eyebrow
      setZoneAttr(zonePolicy, lang);
      if (hudTag) hudTag.textContent = pack.policyName;
      if (policyMeta) policyMeta.innerHTML = pack.policyMeta;
      if (animate) pulseZone(hudTag);
      break;
    case 1: // Tier 2: Informatization Platform brand
      setZoneAttr(zonePlatform, lang);
      if (govSeal) govSeal.textContent = pack.seal;
      if (platformName) platformName.textContent = pack.platformName;
      if (platformVersion) platformVersion.textContent = pack.platformVersion;
      if (animate) pulseZone(zonePlatform);
      break;
    case 2: // Tier 3: Module breadcrumb & action nav bar
      setZoneAttr(zoneModule, lang);
      if (moduleLabel) moduleLabel.textContent = pack.moduleLabel;
      if (moduleName) moduleName.innerHTML = pack.moduleName;
      btnSongs.textContent = pack.navSongs;
      modeBadge.textContent = engine.mode === 'guide' ? pack.navModeGuide : pack.navModePlay;
      btnCamera.textContent = pack.navCamera;
      iconSoundOn.textContent = pack.navSoundOn;
      iconSoundOff.textContent = pack.navSoundOff;
      iconPause.textContent = pack.navPause;
      iconPlay.textContent = pack.navPlay;
      if (btnProjectInfo) btnProjectInfo.textContent = pack.navInfo;
      if (animate) pulseZone(zoneModule);
      break;
    case 3: // System Rolling Notice Marquee
      setZoneAttr(zoneTicker, lang);
      if (tickerBadge) tickerBadge.textContent = pack.tickerBadge;
      if (tickerTrack) {
        const items = tickerTrack.querySelectorAll('.ticker-item');
        if (items.length >= 6) {
          items.forEach((el, i) => {
            el.textContent = pack.notices[i % pack.notices.length];
          });
        } else {
          tickerTrack.innerHTML = [
            ...pack.notices.map((n) => `<span class="ticker-item">${n}</span>`),
            ...pack.notices.map((n) => `<span class="ticker-item" aria-hidden="true">${n}</span>`)
          ].join('');
        }
      }
      if (animate) pulseZone(zoneTicker);
      break;
    case 4: // Sky Hero Title
      setZoneAttr(stageHeroTitle, lang);
      if (stageHeroTitle) stageHeroTitle.innerHTML = pack.heroTitleHtml;
      if (animate) pulseZone(stageHeroTitle);
      break;
    case 5: // Stage Telemetry Row 1 (Song line + Beat stat)
      setZoneAttr(zoneSongLine, lang);
      setZoneAttr(zoneBeatStat, lang);
      if (hudDiffLabel) hudDiffLabel.textContent = pack.diffLabel;
      if (beatPrefix) beatPrefix.textContent = pack.beatPrefix;
      if (beatSuffix) beatSuffix.textContent = pack.beatSuffix;
      {
        const disp = getSongDisplay(currentSong, lang);
        hudSongTitle.textContent = disp.title;
        hudSongArtist.textContent = disp.artist;
        hudDifficulty.textContent = disp.difficulty;
      }
      if (animate) {
        pulseZone(zoneSongLine);
        pulseZone(zoneBeatStat);
      }
      break;
    case 6: // Stage Telemetry Row 2 (Live clamping + Camera link)
      setZoneAttr(zoneLiveStrip, lang);
      setZoneAttr(zoneFaceBar, lang);
      if (hudHoldLabel) hudHoldLabel.textContent = pack.holdLabel;
      if (hudScoreLabel) hudScoreLabel.textContent = pack.scoreLabel;
      hudModeChip.textContent = engine.mode === 'guide' ? pack.modeChipGuide : pack.modeChipPlay;
      btnEnableSkyFace.textContent = pack.skyOn;
      btnDisableSkyFace.textContent = pack.skyOff;
      if (animate) {
        pulseZone(zoneLiveStrip);
        pulseZone(zoneFaceBar);
      }
      break;
    case 7: // Center Start Trigger + Canvas Note/Judgement Language
      setZoneAttr(btnStartCta, lang);
      engine.lang = lang;
      if (startCtaText) startCtaText.textContent = pack.startCta;
      if (animate && !btnStartCta.classList.contains('hidden')) pulseZone(btnStartCta);
      break;
    case 8: // Bottom Action Cue Main
      setZoneAttr(promptMain, lang);
      {
        const p = engine.getPromptState(lang);
        promptMain.textContent = p.text;
      }
      if (animate) pulseZone(promptMain);
      break;
    case 9: // Bottom Action Cue Blessing & Sub
      setZoneAttr(promptBlessing, lang);
      setZoneAttr(promptSub, lang);
      {
        const p = engine.getPromptState(lang);
        if (promptBlessing && p.blessing) promptBlessing.textContent = p.blessing;
        promptSub.textContent = p.sub;
      }
      if (animate) pulseZone(promptBlessing);
      break;
    case 10: // Red Official Propaganda Slogan Banner
      setZoneAttr(sloganBar, lang);
      if (sloganText) sloganText.textContent = pack.slogans[sloganIdx % pack.slogans.length];
      if (animate) pulseZone(sloganBar);
      break;
    case 11: // Footer Ops Row (Check-in streak + Import/Info/Restart links)
      setZoneAttr(zoneFooterOps, lang);
      streakPill.textContent = pack.streakDays(engine.stats.streakDays || 0);
      if (btnFooterImport) btnFooterImport.textContent = pack.footerImport;
      if (btnFooterInfo) btnFooterInfo.textContent = pack.footerInfo;
      btnRestart.textContent = pack.footerRestart;
      if (animate) pulseZone(zoneFooterOps);
      break;
    case 12: // Bottommost Official Copyright Footer
      setZoneAttr(footerCopyright, lang);
      if (footerCopyright) footerCopyright.innerHTML = pack.copyrightHtml;
      if (animate) pulseZone(footerCopyright);
      break;
  }
}

function updateModalTranslations(lang) {
  const pack = getPack(lang);
  document.body.classList.toggle('lang-buggy', lang !== 'zh');
  document.body.classList.toggle('lang-en', lang === 'en');
  document.body.classList.toggle('lang-ja', lang === 'ja');
  document.body.classList.toggle('lang-th', lang === 'th');
  document.documentElement.lang = pack.htmlLang;
  document.title = pack.pageTitle;

  if (infoEyebrow) infoEyebrow.textContent = pack.infoEyebrow;
  if (infoTitle) infoTitle.textContent = pack.infoTitle;
  if (govInfoTable) {
    govInfoTable.innerHTML = `
      <thead><tr><th>${pack.tableHeaders[0]}</th><th>${pack.tableHeaders[1]}</th></tr></thead>
      <tbody>${pack.tableRows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody>
    `;
  }
  if (infoSloganHeading) infoSloganHeading.textContent = pack.infoSloganHeading;
  if (infoSloganList) infoSloganList.innerHTML = pack.slogans.map((s) => `<li>${s}</li>`).join('');
  if (infoNoticeHeading) infoNoticeHeading.textContent = pack.infoNoticeHeading;
  if (infoNoticeList) infoNoticeList.innerHTML = pack.notices.map((n) => `<li>${n}</li>`).join('');
  if (infoCopyright) infoCopyright.innerHTML = pack.infoCopyrightHtml;

  if (songModalEyebrow) songModalEyebrow.textContent = pack.songModalEyebrow;
  if (songModalTitle) songModalTitle.textContent = pack.songModalTitle;
  if (songModalDesc) songModalDesc.textContent = pack.songModalDesc;
  if (songListHeading) songListHeading.textContent = pack.songListHeading;
  if (importTitle) importTitle.textContent = pack.importTitle;
  if (importDesc) importDesc.textContent = pack.importDesc;
  if (importBtnLabel) importBtnLabel.textContent = pack.importBtn;
  if (importVideoBtnLabel) importVideoBtnLabel.textContent = pack.importVideoBtn;
  if (previewDiffLabel) previewDiffLabel.textContent = pack.previewDiffLabel;
  if (previewTempoLabel) previewTempoLabel.textContent = pack.previewTempoLabel;
  if (btnStartCustomPreview) btnStartCustomPreview.textContent = pack.previewStartBtn;
  if (previewCustomSong && customPreviewPanel && !customPreviewPanel.classList.contains('hidden')) {
    renderCustomPreview(previewCustomSong);
  }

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

  renderSongList();
}

/**
 * Maps continuous slider position `pos` (0..3) onto the red sliding thumb AND
 * top-to-bottom ordered UI cascade (index 0 -> 12).
 */
function renderLanguageCascade(pos, animate = true) {
  sliderPos = Math.max(0, Math.min(LANG_ORDER.length - 1, pos));
  if (langSliderThumb) {
    langSliderThumb.style.setProperty('--slider-pos', sliderPos.toFixed(4));
  }
  syncLangButtons(sliderPos);

  const rounded = Math.round(sliderPos);
  if (Math.abs(sliderPos - rounded) < 0.001) {
    const exactLang = LANG_ORDER[rounded];
    for (let i = 0; i < CASCADE_COUNT; i++) {
      applyZoneLanguage(i, exactLang, animate);
    }
  } else {
    const lo = Math.floor(sliderPos);
    const hi = Math.min(LANG_ORDER.length - 1, lo + 1);
    const frac = sliderPos - lo;

    // Direction-aware pair so BOTH left->right AND right->left wipe cleanly top-to-bottom
    const movingRight = sliderPos >= cascadeOriginIdx;
    const fromLang = movingRight ? LANG_ORDER[lo] : LANG_ORDER[hi];
    const toLang = movingRight ? LANG_ORDER[hi] : LANG_ORDER[lo];
    const progress = movingRight ? frac : (1 - frac);
    const cutoff = Math.round(progress * CASCADE_COUNT);

    for (let i = 0; i < CASCADE_COUNT; i++) {
      applyZoneLanguage(i, i < cutoff ? toLang : fromLang, animate);
    }
  }

  // Only re-measure flex canvas stage if header height actually changed
  if (govStage && govStage.clientHeight !== lastStageHeight) {
    lastStageHeight = govStage.clientHeight;
    handleResize();
  }
}

function animateSliderTo(targetIdx, { durationMs = null, announceToast = true } = {}) {
  const clampedTarget = Math.max(0, Math.min(LANG_ORDER.length - 1, Math.round(targetIdx)));
  if (sliderAnimRaf) {
    cancelAnimationFrame(sliderAnimRaf);
    sliderAnimRaf = null;
  }

  const startPos = sliderPos;
  const dist = Math.abs(clampedTarget - startPos);
  if (dist < 0.002) {
    finalizeLanguageAt(clampedTarget, announceToast);
    return;
  }

  const dur = durationMs || Math.round(260 + Math.min(2.5, dist) * 180);
  const startMs = performance.now();

  const step = (now) => {
    const t = Math.min(1, (now - startMs) / dur);
    // Smooth ease-out / ease-in-out curve
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    renderLanguageCascade(startPos + (clampedTarget - startPos) * eased, true);
    if (t < 1) {
      sliderAnimRaf = requestAnimationFrame(step);
    } else {
      sliderAnimRaf = null;
      finalizeLanguageAt(clampedTarget, announceToast);
    }
  };
  sliderAnimRaf = requestAnimationFrame(step);
}

function finalizeLanguageAt(idx, announceToast = false) {
  const lang = LANG_ORDER[idx] || 'zh';
  const changed = lang !== activeLang;
  baseLang = lang;
  activeLang = lang;
  cascadeOriginIdx = idx;
  renderLanguageCascade(idx, false);
  updateModalTranslations(lang);
  requestAnimationFrame(handleResize);
  if (announceToast && changed) {
    showToast(getPack(lang).toastLang);
  }
}

function applyDisplayLanguage(lang) {
  const idx = Math.max(0, LANG_ORDER.indexOf(lang));
  baseLang = LANG_ORDER[idx];
  activeLang = baseLang;
  cascadeOriginIdx = idx;
  renderLanguageCascade(idx, false);
  updateModalTranslations(baseLang);
  requestAnimationFrame(handleResize);
}

// Unified Click + Drag + Snap Pointer Gesture on #langSwitcher
if (langSwitcher) {
  let dragPointerId = null;
  let dragStartX = 0;
  let dragStartPos = 0;
  let hasDragged = false;
  let switcherRect = null;

  langSwitcher.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (sliderAnimRaf) {
      cancelAnimationFrame(sliderAnimRaf);
      sliderAnimRaf = null;
    }
    dragPointerId = e.pointerId;
    switcherRect = langSwitcher.getBoundingClientRect();
    dragStartX = e.clientX;
    dragStartPos = sliderPos;
    cascadeOriginIdx = Math.round(sliderPos);
    hasDragged = false;
    langSwitcher.classList.add('is-dragging');
    langSwitcher.setPointerCapture(e.pointerId);
  });

  langSwitcher.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragPointerId || !switcherRect) return;
    const dx = e.clientX - dragStartX;
    if (Math.abs(dx) > 4) {
      hasDragged = true;
    }
    if (!hasDragged) return;
    const slotW = switcherRect.width / LANG_ORDER.length;
    const nextPos = Math.max(0, Math.min(LANG_ORDER.length - 1, dragStartPos + dx / slotW));
    // If user drags past an intermediate slot, update origin so the next segment also wipes top-down
    if (nextPos >= cascadeOriginIdx + 1) {
      cascadeOriginIdx = Math.floor(nextPos);
    } else if (nextPos <= cascadeOriginIdx - 1) {
      cascadeOriginIdx = Math.ceil(nextPos);
    }
    renderLanguageCascade(nextPos, true);
  });

  const finishSliderPointer = (e) => {
    if (e.pointerId !== dragPointerId || !switcherRect) return;
    dragPointerId = null;
    langSwitcher.classList.remove('is-dragging');
    const slotW = switcherRect.width / LANG_ORDER.length;

    if (!hasDragged) {
      // Crisp Click/Tap -> animate smoothly across to clicked slot with top-to-bottom cascade
      const relX = e.clientX - switcherRect.left;
      const clickedIdx = Math.max(0, Math.min(LANG_ORDER.length - 1, Math.floor(relX / slotW)));
      cascadeOriginIdx = Math.round(sliderPos);
      animateSliderTo(clickedIdx, { announceToast: true });
    } else {
      // Released mid-drag -> auto-snap to whichever language has the larger share, animating remaining tiers!
      const snapIdx = Math.max(0, Math.min(LANG_ORDER.length - 1, Math.round(sliderPos)));
      animateSliderTo(snapIdx, { durationMs: 240, announceToast: true });
    }
    switcherRect = null;
  };

  langSwitcher.addEventListener('pointerup', finishSliderPointer);
  langSwitcher.addEventListener('pointercancel', finishSliderPointer);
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

  if (currentSong && !currentSong.audioBuffer && (currentSong.audioUrl || currentSong.sourceBlob)) {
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

function formatTimeMMSS(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

function drawCustomWaveformPreview(song) {
  if (!previewWaveCanvas || !song) return;
  const ctx = previewWaveCanvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = previewWaveCanvas.clientWidth || 320;
  const cssH = previewWaveCanvas.clientHeight || 58;
  previewWaveCanvas.width = Math.round(cssW * dpr);
  previewWaveCanvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Dark gov-monitor background
  ctx.fillStyle = '#0c2142';
  ctx.fillRect(0, 0, cssW, cssH);

  // Subtle horizontal midline & vertical quarter grid
  ctx.strokeStyle = 'rgba(130, 178, 240, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, cssH * 0.5);
  ctx.lineTo(cssW, cssH * 0.5);
  for (let q = 1; q < 4; q++) {
    const gx = (cssW * q) / 4;
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, cssH);
  }
  ctx.stroke();

  const dur = Math.max(1, song.durationSec || 1);
  const notes = song.notes || [];

  // 1. Background hold highlight regions
  for (const n of notes) {
    if (n.type !== 'hold') continue;
    const x0 = (n.startTime / dur) * cssW;
    const w = Math.max(2, (n.duration / dur) * cssW);
    ctx.fillStyle = 'rgba(230, 57, 86, 0.28)';
    ctx.fillRect(x0, 0, w, cssH);
  }

  // 2. Waveform peaks
  const peaks = Array.isArray(song.waveformPeaks) && song.waveformPeaks.length > 0 ? song.waveformPeaks : [];
  if (peaks.length > 0) {
    const step = cssW / peaks.length;
    ctx.fillStyle = 'rgba(155, 212, 255, 0.72)';
    for (let i = 0; i < peaks.length; i++) {
      const h = Math.max(2, peaks[i] * (cssH - 14));
      const x = i * step;
      ctx.fillRect(x, (cssH - h) * 0.5, Math.max(1.2, step - 0.8), h);
    }
  }

  // 3. Foreground generated rhythm bars (crimson holds + golden taps)
  for (const n of notes) {
    const x0 = (n.startTime / dur) * cssW;
    if (n.type === 'hold') {
      const w = Math.max(2.5, (n.duration / dur) * cssW);
      ctx.fillStyle = '#e63956';
      ctx.fillRect(x0, cssH - 11, w, 9);
      ctx.fillStyle = '#ffd84d';
      ctx.fillRect(x0, cssH - 12, w, 1.5);
    } else {
      ctx.fillStyle = '#ffd84d';
      ctx.fillRect(x0 - 1, 6, 2.2, cssH - 12);
      ctx.fillStyle = '#ff4d4f';
      ctx.fillRect(x0 - 1.5, 4, 3.2, 4);
    }
  }
}

function renderCustomPreview(song) {
  if (!customPreviewPanel || !song) return;
  const pack = getPack();
  previewCustomSong = song;
  customPreviewPanel.classList.remove('hidden');

  const notes = song.notes || [];
  const holds = notes.filter((n) => n.type === 'hold').length;
  const taps = notes.filter((n) => n.type === 'tap').length;

  if (previewSourceBadge) {
    previewSourceBadge.textContent = song.sourceKind === 'video' ? pack.customBadgeVideo : pack.customBadgeAudio;
  }
  if (previewTrackName) previewTrackName.textContent = song.title;
  if (previewTrackMeta) {
    previewTrackMeta.textContent = `${song.bpm} BPM · ${formatTimeMMSS(song.durationSec)}`;
  }
  if (previewHoldCount) previewHoldCount.textContent = pack.previewHoldFmt(holds);
  if (previewTapCount) previewTapCount.textContent = pack.previewTapFmt(taps);
  if (previewSaveHint) {
    previewSaveHint.textContent = song.persisted === false ? pack.previewSessionOnly : pack.previewSaved;
  }
  if (previewDiffLabel) previewDiffLabel.textContent = pack.previewDiffLabel;
  if (previewTempoLabel) previewTempoLabel.textContent = pack.previewTempoLabel;
  if (btnStartCustomPreview) btnStartCustomPreview.textContent = pack.previewStartBtn;

  if (previewDiffSeg) {
    previewDiffSeg.querySelectorAll('.seg-btn').forEach((btn) => {
      const d = btn.dataset.diff;
      btn.textContent = (pack.diffMap && pack.diffMap[d]) || d;
      btn.classList.toggle('is-active', d === song.difficulty);
    });
  }
  if (previewTempoSeg) {
    const scale = Number(song.tempoScale) || 1;
    previewTempoSeg.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Math.abs(Number(btn.dataset.scale) - scale) < 0.05);
    });
  }

  requestAnimationFrame(() => drawCustomWaveformPreview(song));
}

function setImportStatus(text, isError = false) {
  if (!importStatus) return;
  if (!text) {
    importStatus.classList.add('hidden');
    importStatus.classList.remove('is-error');
    importStatus.textContent = '';
    return;
  }
  importStatus.textContent = text;
  importStatus.classList.remove('hidden');
  importStatus.classList.toggle('is-error', isError);
}

async function handleImportedFile(file, preferredKind = 'auto') {
  if (!file) return;
  const pack = getPack();
  const isVideo =
    preferredKind === 'video' ||
    (file.type && file.type.startsWith('video/')) ||
    /\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name || '');
  const sourceKind = isVideo ? 'video' : 'audio';

  setImportStatus(pack.importParsing, false);
  // Yield one frame so the status banner paints cleanly before decodeAudioData
  await new Promise((r) => requestAnimationFrame(r));

  try {
    const buffer = await audio.decodeAudioFile(file);
    const customSong = generateChartFromAudioBuffer(buffer, file.name, {
      difficulty: importDifficulty ? importDifficulty.value : '中',
      tempoScale: 1,
      sourceKind,
      sourceBlob: file
    });
    const persisted = await saveCustomTrack(customSong, file);
    customSong.persisted = persisted;

    songs.unshift(customSong);
    selectSong(customSong, false);
    setImportStatus('', false);
    renderCustomPreview(customSong);
  } catch (err) {
    console.error('Audio/Video decode error:', err);
    setImportStatus(pack.importFail, true);
  }
}

async function regeneratePreviewSong({ difficulty, tempoScale }) {
  if (!previewCustomSong) return;
  const pack = getPack();
  const nextDiff = difficulty || previewCustomSong.difficulty || '中';
  const nextScale = tempoScale || previewCustomSong.tempoScale || 1;

  try {
    if (!previewCustomSong.audioBuffer) {
      setImportStatus(pack.importParsing, false);
      await audio.ensureSongLoaded(previewCustomSong);
      setImportStatus('', false);
    }
    if (!previewCustomSong.audioBuffer) return;

    const updated = generateChartFromAudioBuffer(previewCustomSong.audioBuffer, previewCustomSong.title, {
      difficulty: nextDiff,
      tempoScale: nextScale,
      sourceKind: previewCustomSong.sourceKind,
      existingId: previewCustomSong.id,
      createdAt: previewCustomSong.createdAt,
      sourceBlob: previewCustomSong.sourceBlob
    });
    updated.persisted = await saveCustomTrack(updated, updated.sourceBlob);

    const idx = songs.findIndex((s) => s.id === updated.id);
    if (idx >= 0) {
      songs[idx] = updated;
    }
    if (currentSong && currentSong.id === updated.id) {
      selectSong(updated, false);
    } else {
      renderSongList();
    }
    renderCustomPreview(updated);
  } catch (err) {
    console.error('Regenerate chart error:', err);
    setImportStatus(pack.importFail, true);
  }
}

function renderSongList() {
  const pack = getPack();
  songListEl.innerHTML = '';
  for (const song of songs) {
    const item = document.createElement('div');
    item.setAttribute('role', 'button');
    item.tabIndex = 0;
    item.className = `song-item${song.id === currentSong.id ? ' active' : ''}`;

    const best = engine.stats.bestScores[song.id];
    const disp = getSongDisplay(song);
    const bestTxt = best ? pack.bestFmt(best) : '';
    const badgeHtml = song.isCustom
      ? `<span class="custom-badge">${song.sourceKind === 'video' ? pack.customBadgeVideo : pack.customBadgeAudio}</span>`
      : '';
    const customActionsHtml = song.isCustom
      ? `<div class="song-item-actions">
           <button type="button" class="song-mini-btn" data-act="tune">${pack.btnTune}</button>
           <button type="button" class="song-mini-btn danger" data-act="delete">${pack.btnDelete}</button>
         </div>`
      : '';

    item.innerHTML = `
      <div class="song-item-top">
        <div class="song-item-title-wrap">
          ${badgeHtml}
          <span class="song-item-title">${disp.title}</span>
        </div>
        <div class="song-item-meta">
          <span>${song.bpm} BPM</span>
          <span>${formatTimeMMSS(song.durationSec)}</span>
          <span class="diff-chip">${disp.difficulty}</span>
        </div>
      </div>
      <div class="song-item-bottom">
        <div class="song-item-desc">${disp.desc}${bestTxt}</div>
        ${customActionsHtml}
      </div>
    `;

    const activateSong = () => {
      selectSong(song, false);
      hideAllModals();
    };

    item.addEventListener('click', (e) => {
      const actBtn = e.target.closest('button[data-act]');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        if (act === 'tune') {
          selectSong(song, false);
          renderCustomPreview(song);
          if (customImportBox) customImportBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (act === 'delete') {
          deleteCustomTrack(song.id);
          const idx = songs.findIndex((s) => s.id === song.id);
          if (idx >= 0) songs.splice(idx, 1);
          if (previewCustomSong && previewCustomSong.id === song.id) {
            previewCustomSong = null;
            if (customPreviewPanel) customPreviewPanel.classList.add('hidden');
          }
          if (currentSong && currentSong.id === song.id) {
            selectSong(songs[0], false);
          } else {
            renderSongList();
          }
        }
        return;
      }
      activateSong();
    });

    item.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        activateSong();
      }
    });

    songListEl.appendChild(item);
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

function openSongModal(focusImport = false) {
  if (engine.state === 'playing') {
    engine.pause();
    audio.pause();
    updatePauseIcon();
  }
  setImportStatus('', false);
  renderSongList();
  if (currentSong && currentSong.isCustom) {
    renderCustomPreview(currentSong);
  }
  songModal.classList.remove('hidden');
  songModal.setAttribute('aria-hidden', 'false');
  if (focusImport && customImportBox) {
    requestAnimationFrame(() => {
      customImportBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}

btnSongs.addEventListener('click', () => openSongModal(false));
if (btnFooterImport) btnFooterImport.addEventListener('click', () => openSongModal(true));
if (zoneSongLine) zoneSongLine.addEventListener('click', () => openSongModal(false));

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
  audioFileInput.value = '';
  if (!file) return;
  await handleImportedFile(file, 'audio');
});

if (videoFileInput) {
  videoFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    videoFileInput.value = '';
    if (!file) return;
    await handleImportedFile(file, 'video');
  });
}

if (customImportBox) {
  customImportBox.addEventListener('dragover', (e) => {
    e.preventDefault();
    customImportBox.classList.add('is-dragover');
  });
  customImportBox.addEventListener('dragleave', () => {
    customImportBox.classList.remove('is-dragover');
  });
  customImportBox.addEventListener('drop', async (e) => {
    e.preventDefault();
    customImportBox.classList.remove('is-dragover');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) {
      await handleImportedFile(file, 'auto');
    }
  });
}

if (previewDiffSeg) {
  previewDiffSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-diff]');
    if (!btn) return;
    regeneratePreviewSong({ difficulty: btn.dataset.diff });
  });
}

if (previewTempoSeg) {
  previewTempoSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-scale]');
    if (!btn) return;
    regeneratePreviewSong({ tempoScale: Number(btn.dataset.scale) });
  });
}

if (btnStartCustomPreview) {
  btnStartCustomPreview.addEventListener('click', () => {
    if (previewCustomSong && currentSong.id !== previewCustomSong.id) {
      selectSong(previewCustomSong, false);
    }
    startRun();
  });
}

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

  // Update bottom big prompt respecting per-zone cascading languages (zone 8 vs zone 9)
  const promptMainState = engine.getPromptState(zoneLangs[8] || activeLang);
  if (promptMain.textContent !== promptMainState.text) {
    promptMain.textContent = promptMainState.text;
  }
  promptMain.classList.toggle('is-active', promptMainState.active);
  const promptSubState = engine.getPromptState(zoneLangs[9] || activeLang);
  if (promptBlessing && promptSubState.blessing && promptBlessing.textContent !== promptSubState.blessing) {
    promptBlessing.textContent = promptSubState.blessing;
  }
  if (promptSub.textContent !== promptSubState.sub) {
    promptSub.textContent = promptSubState.sub;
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
  if (ok && engine.state === 'idle' && !currentSong.isCustom) {
    selectSong(currentSong, false);
  }
});
loadAllCustomTracks().then((savedCustom) => {
  if (savedCustom && savedCustom.length > 0) {
    // Prepend persisted local tracks while keeping current built-in track active on first open
    for (let i = savedCustom.length - 1; i >= 0; i--) {
      if (!songs.some((s) => s.id === savedCustom[i].id)) {
        songs.unshift(savedCustom[i]);
      }
    }
    renderSongList();
  }
});
tryAutoCameraOnLoad();
requestAnimationFrame(tick);
