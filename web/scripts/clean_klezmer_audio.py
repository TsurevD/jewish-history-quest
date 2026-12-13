#!/usr/bin/env python3
"""
Clean, denoise, declick, loudness-normalize, and trim long klezmer MP3s
in web/public/media/klezmer/ using ffmpeg.
"""
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed

AUDIO_DIR = "web/public/media/klezmer"
MANIFEST_PATH = os.path.join(AUDIO_DIR, "manifest.json")
MAX_DURATION_SEC = 90.0  # Trim tracks longer than 90s cleanly for musical rounds & fast playback


def probe_duration(path: str) -> float:
    cmd = [
        "ffprobe",
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    try:
        return float(res.stdout.strip())
    except Exception:
        return 0.0


def process_one(filename: str):
    src = os.path.join(AUDIO_DIR, filename)
    if not os.path.exists(src):
        return (filename, "missing", 0, 0, 0, 0)

    orig_size = os.path.getsize(src)
    orig_dur = probe_duration(src)

    tmp = os.path.join(AUDIO_DIR, f".tmp_{filename}")
    if os.path.exists(tmp):
        os.remove(tmp)

    # Filter chain:
    # 1. Trim leading dead silence
    # 2. Highpass 85Hz (turntable rumble/hum) + Lowpass 9500Hz (78rpm hiss)
    # 3. adeclick (vinyl pops/clicks) + gentle afftdn (steady hiss)
    # 4. loudnorm (-16 LUFS broadcast standard)
    # 5. Smooth fade-in and fade-out
    filters = [
        "silenceremove=start_periods=1:start_duration=0.15:start_threshold=-42dB",
        "highpass=f=85",
        "lowpass=f=9500",
        "adeclick=t=2.0:w=55",
        "afftdn=nf=-26:nr=10:nt=w",
        "loudnorm=I=-16:TP=-1.5:LRA=11",
        "afade=t=in:st=0:d=0.3",
    ]

    trimmed = orig_dur > MAX_DURATION_SEC
    if trimmed:
        filters.append(f"atrim=0:{MAX_DURATION_SEC}")
        filters.append(f"afade=t=out:st={MAX_DURATION_SEC - 2.5}:d=2.5")
    elif orig_dur > 4.0:
        fade_start = max(1.0, orig_dur - 1.5)
        filters.append(f"afade=t=out:st={fade_start:.2f}:d=1.2")

    af = ",".join(filters)

    cmd = [
        "ffmpeg",
        "-y",
        "-v", "error",
        "-i", src,
        "-vn",
        "-af", af,
        "-ar", "44100",
        "-ac", "2",
        "-c:a", "libmp3lame",
        "-b:a", "128k",
        tmp,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not os.path.exists(tmp) or os.path.getsize(tmp) < 15_000:
        if os.path.exists(tmp):
            os.remove(tmp)
        return (filename, f"error: {res.stderr.strip()[:120]}", orig_dur, orig_dur, orig_size, orig_size)

    new_dur = probe_duration(tmp)
    new_size = os.path.getsize(tmp)
    os.replace(tmp, src)
    status = "trimmed+cleaned" if trimmed else "cleaned"
    return (filename, status, orig_dur, new_dur, orig_size, new_size)


def main():
    mp3s = sorted(f for f in os.listdir(AUDIO_DIR) if f.endswith(".mp3") and not f.startswith(".tmp_"))
    print(f"Processing {len(mp3s)} MP3 files (max duration {int(MAX_DURATION_SEC)}s)...", flush=True)

    results = {}
    ok = 0
    trimmed_count = 0
    total_before = 0
    total_after = 0

    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = {pool.submit(process_one, fn): fn for fn in mp3s}
        for i, fut in enumerate(as_completed(futs), 1):
            fn, status, od, nd, osz, nsz = fut.result()
            results[fn] = (status, nd, nsz)
            total_before += osz
            total_after += nsz
            if status in ("cleaned", "trimmed+cleaned"):
                ok += 1
                if status == "trimmed+cleaned":
                    trimmed_count += 1
            print(
                f"  [{i:02d}/{len(mp3s)}] {fn}: {status} | {od:.1f}s -> {nd:.1f}s | {osz//1024}KB -> {nsz//1024}KB",
                flush=True,
            )

    # Update manifest.json sizes & durations
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH, encoding="utf-8") as f:
            manifest = json.load(f)
        for item in manifest:
            fn = item.get("filename")
            if fn in results:
                _, nd, nsz = results[fn]
                item["size_bytes"] = nsz
                item["duration_sec"] = round(nd, 1)
        with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(
        f"\n=== DONE: {ok}/{len(mp3s)} cleaned ({trimmed_count} trimmed to <= {int(MAX_DURATION_SEC)}s) | "
        f"Total size: {total_before/(1024*1024):.1f} MB -> {total_after/(1024*1024):.1f} MB ===",
        flush=True,
    )


if __name__ == "__main__":
    main()
