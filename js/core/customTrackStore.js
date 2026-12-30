/**
 * Local-only IndexedDB persistence for user-imported custom audio/video tracks.
 * All audio bytes stay strictly on the user's device (zero server upload).
 */

const DB_NAME = 'KegelRhythmLocalTracks';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const MAX_STORED_BYTES = 45 * 1024 * 1024; // 45 MB safety limit per local file

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function saveCustomTrack(song, fileBlob) {
  if (!song || !song.id) return false;
  if (fileBlob && fileBlob.size > MAX_STORED_BYTES) {
    // Still playable in-session from memory, just skip persisting giant video blobs
    return false;
  }
  try {
    const db = await openDB();
    const record = {
      id: song.id,
      title: song.title,
      artist: song.artist,
      tag: song.tag,
      difficulty: song.difficulty,
      difficultyLevel: song.difficultyLevel,
      tempoScale: song.tempoScale || 1,
      bpm: song.bpm,
      detectedBpm: song.detectedBpm || song.bpm,
      description: song.description,
      durationSec: song.durationSec,
      sourceKind: song.sourceKind || 'audio',
      notes: song.notes || [],
      waveformPeaks: song.waveformPeaks || [],
      createdAt: song.createdAt || Date.now(),
      blob: fileBlob || song.sourceBlob || null
    };

    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch (err) {
    console.warn('Could not persist custom track locally:', err);
    return false;
  }
}

export async function loadAllCustomTracks() {
  try {
    const db = await openDB();
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    return rows
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map((r) => ({
        id: r.id,
        title: r.title || '本地音轨',
        artist: r.artist || `本地音轨 · ${r.bpm || 108} BPM`,
        tag: r.tag || '自选导入 · 智能扒谱',
        difficulty: r.difficulty || '中',
        difficultyLevel: r.difficultyLevel || 2,
        tempoScale: r.tempoScale || 1,
        bpm: r.bpm || 108,
        detectedBpm: r.detectedBpm || r.bpm || 108,
        style: 'custom',
        description: r.description || '',
        durationSec: r.durationSec || 60,
        sourceKind: r.sourceKind || 'audio',
        notes: Array.isArray(r.notes) ? r.notes : [],
        waveformPeaks: Array.isArray(r.waveformPeaks) ? r.waveformPeaks : [],
        createdAt: r.createdAt || 0,
        isCustom: true,
        sourceBlob: r.blob || null,
        audioBuffer: null // decoded lazily on play/preview
      }));
  } catch (err) {
    console.warn('Could not load saved custom tracks:', err);
    return [];
  }
}

export async function deleteCustomTrack(trackId) {
  if (!trackId) return false;
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch (err) {
    console.warn('Could not delete custom track:', err);
    return false;
  }
}
