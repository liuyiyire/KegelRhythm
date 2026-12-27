"""
Offline Drum-Onset & BPM Beat Analyzer for KegelRhythm.
Uses ffmpeg + pure Python (zero third-party pip deps) to analyze any MP3/WAV/OGG track
and output a millisecond-accurate, beat-locked Kegel chart JSON.

Usage:
  python scripts/analyze_beats.py <audio_file> --out <json_path> [--difficulty 中] [--target-bpm 104]
"""

import argparse
import json
import math
import struct
import subprocess
import wave
from io import BytesIO
from pathlib import Path


def decode_mono_pcm(audio_path: str, sr: int = 22050):
    cmd = [
        "ffmpeg", "-v", "error", "-i", audio_path,
        "-ac", "1", "-ar", str(sr), "-f", "s16le", "pipe:1"
    ]
    pcm = subprocess.check_output(cmd)
    n_frames = len(pcm) // 2
    samples = struct.unpack(f"<{n_frames}h", pcm[:n_frames * 2])
    # Normalize to -1..1
    return [s / 32768.0 for s in samples], sr


def analyze_track(audio_path: str, difficulty: str = "中", hint_bpm: float | None = None):
    samples, sr = decode_mono_pcm(audio_path, 22050)
    duration = len(samples) / sr

    hop_sec = 0.02
    hop_samples = int(sr * hop_sec)
    n_frames = len(samples) // hop_samples

    lp_alpha = min(0.95, (2 * math.pi * 180.0) / (sr + 2 * math.pi * 180.0))
    lp = 0.0
    low_e = [0.0] * n_frames
    full_e = [0.0] * n_frames

    for f in range(n_frames):
        base = f * hop_samples
        sf = 0.0
        sl = 0.0
        for i in range(0, hop_samples, 2):
            v = samples[base + i]
            lp += lp_alpha * 2.0 * (v - lp)
            sf += v * v
            sl += lp * lp
        cnt = max(1, hop_samples // 2)
        full_e[f] = math.sqrt(sf / cnt)
        low_e[f] = math.sqrt(sl / cnt)

    raw_onset = [0.0] * n_frames
    for f in range(1, n_frames):
        raw_onset[f] = max(0.0, low_e[f] - low_e[f - 1]) * 1.65 + max(0.0, full_e[f] - full_e[f - 1]) * 0.65

    onset = [0.0] * n_frames
    win = 16
    for f in range(n_frames):
        lo = max(0, f - win)
        hi = min(n_frames - 1, f + win)
        local_mean = sum(raw_onset[lo:hi + 1]) / (hi - lo + 1)
        onset[f] = max(0.0, raw_onset[f] - local_mean * 1.1)

    # Autocorrelation BPM estimation (76..148 BPM)
    min_lag = int(60.0 / 148.0 / hop_sec)
    max_lag = int(math.ceil(60.0 / 76.0 / hop_sec))
    best_lag = int(round(60.0 / (hint_bpm or 108.0) / hop_sec))
    best_score = -1.0

    for lag in range(min_lag, max_lag + 1):
        end = n_frames - lag * 2
        if end <= 10:
            continue
        c1 = sum(onset[f] * onset[f + lag] for f in range(end) if onset[f] > 0)
        c2 = sum(onset[f] * onset[f + lag * 2] for f in range(end) if onset[f] > 0)
        cand_bpm = 60.0 / (lag * hop_sec)
        center = hint_bpm or 108.0
        sigma = 10.0 if hint_bpm else 26.0
        prior = math.exp(-0.5 * ((cand_bpm - center) / sigma) ** 2)
        score = (c1 + 0.55 * c2) * (0.68 + 0.32 * prior)
        if score > best_score:
            best_score = score
            best_lag = lag

    bpm = int(round(60.0 / (best_lag * hop_sec)))
    beat_sec = 60.0 / bpm

    # Lock beat-grid phase offset (0..beat_sec)
    best_phase = 0.0
    best_phase_score = -1.0
    for p in range(48):
        phase = (p / 48.0) * beat_sec
        s = 0.0
        t = phase
        while t < duration:
            f = int(round(t / hop_sec))
            if 1 <= f < n_frames - 1:
                s += onset[f] + 0.5 * (onset[f - 1] + onset[f + 1])
            t += beat_sec
        if s > best_phase_score:
            best_phase_score = s
            best_phase = phase

    avg_full = sum(full_e) / max(1, n_frames)

    def bar_energy(t0, t1):
        f0 = max(0, int(t0 / hop_sec))
        f1 = min(n_frames - 1, int(t1 / hop_sec))
        if f1 <= f0:
            return avg_full
        return sum(full_e[f0:f1 + 1]) / (f1 - f0 + 1)

    def snap_onset(grid_t):
        cf = int(round(grid_t / hop_sec))
        bf = cf
        bv = onset[cf] if 0 <= cf < n_frames else 0.0
        for d in (-2, -1, 1, 2):
            f = cf + d
            if 0 <= f < n_frames and onset[f] > bv * 1.15:
                bv = onset[f]
                bf = f
        return round(bf * hop_sec, 3)

    cfg = {
        "易": {"hold": (3, 4), "rest": 3, "taps": 2, "step": 2},
        "中": {"hold": (3, 4), "rest": 2, "taps": 2, "step": 1},
        "难": {"hold": (4, 6), "rest": 2, "taps": 3, "step": 1},
    }.get(difficulty, {"hold": (3, 4), "rest": 2, "taps": 2, "step": 1})

    beat_idx = math.ceil((2.4 - best_phase) / beat_sec)
    notes = []
    phrase = 0

    while True:
        grid_t = best_phase + beat_idx * beat_sec
        if grid_t >= duration - 2.2:
            break
        be = bar_energy(grid_t, min(duration, grid_t + beat_sec * 4))
        ratio = be / avg_full if avg_full > 1e-5 else 1.0
        if ratio < 0.22:
            beat_idx += 2
            continue

        is_chorus = ratio >= 1.08
        if not is_chorus and phrase % 3 == 1:
            for b in range(cfg["taps"]):
                tg = best_phase + (beat_idx + b * cfg["step"]) * beat_sec
                if tg >= duration - 1.6:
                    break
                st = snap_onset(tg)
                notes.append({
                    "id": f"n_{len(notes)}",
                    "type": "tap",
                    "label": "收",
                    "startTime": st,
                    "duration": 0.36,
                    "endTime": round(st + 0.36, 3),
                    "section": "鼓点快收"
                })
            beat_idx += cfg["taps"] * cfg["step"] + cfg["rest"]
        else:
            hb = cfg["hold"][1] if is_chorus else cfg["hold"][0]
            st = snap_onset(grid_t)
            dur = min(hb * beat_sec, duration - 1.5 - st)
            if dur < 0.8:
                break
            dur = round(dur, 3)
            notes.append({
                "id": f"n_{len(notes)}",
                "type": "hold",
                "label": "夹",
                "startTime": st,
                "duration": dur,
                "endTime": round(st + dur, 3),
                "section": "副歌长夹" if is_chorus else "主歌夹持"
            })
            beat_idx += hb + cfg["rest"]
        phrase += 1

    return {
        "bpm": bpm,
        "phaseOffsetSec": round(best_phase, 3),
        "durationSec": round(duration, 2),
        "noteCount": len(notes),
        "notes": notes
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio", help="Input audio file (mp3/wav/ogg)")
    ap.add_argument("--out", required=True, help="Output chart JSON path")
    ap.add_argument("--difficulty", default="中")
    ap.add_argument("--hint-bpm", type=float, default=None)
    args = ap.parse_args()

    result = analyze_track(args.audio, args.difficulty, args.hint_bpm)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Analyzed {args.audio}: BPM={result['bpm']}, phase={result['phaseOffsetSec']}s, duration={result['durationSec']}s, notes={result['noteCount']} -> {out}")


if __name__ == "__main__":
    main()
