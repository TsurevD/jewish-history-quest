import os
import re
import subprocess
import urllib.request

files_ts = [
    "web/src/lib/klezmer-data.ts",
    "web/src/lib/klezmer-extra-tracks.ts",
    "web/src/lib/klezmer-batch4-tracks.ts",
    "web/src/lib/klezmer-quizzes.ts",
    "web/src/lib/klezmer-extra-quizzes.ts",
]

srcs = set()
for fp in files_ts:
    txt = open(fp, encoding="utf-8").read()
    for m in re.findall(r'/media/klezmer/[^"\']+', txt):
        srcs.add(m)

print(f"Total unique audioSrc refs: {len(srcs)}")
missing = []
bad_dur = []
for s in sorted(srcs):
    local = "web/public" + s
    if not os.path.exists(local):
        missing.append(s)
        continue
    sz = os.path.getsize(local)
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", local],
        capture_output=True, text=True,
    )
    try:
        dur = float(res.stdout.strip())
    except Exception:
        dur = 0.0
    if sz < 20000 or dur < 5.0:
        bad_dur.append((s, sz, dur))

print(f"Missing locally: {len(missing)}")
for m in missing:
    print("  MISSING:", m)
print(f"Bad duration/size: {len(bad_dur)}")
for b in bad_dur:
    print("  BAD:", b)

# Check live HTTP status on jewishquiz.gtags.link for key tracks
test_urls = [
    "/media/klezmer/106-daniel-kahn-psoy-korolenko-oy-division-the-u.mp3",
    "/media/klezmer/10-hava-nagila.mp3",
    "/media/klezmer/099-yossele-rosenblatt-the-jewish-caruso.mp3",
]
for u in test_urls:
    full = "https://jewishquiz.gtags.link" + u
    try:
        req = urllib.request.Request(full, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            print(f"LIVE {r.status} | {r.headers.get('Content-Type')} | len={r.headers.get('Content-Length')} | {u}")
    except Exception as e:
        print(f"LIVE ERR {e} | {u}")
