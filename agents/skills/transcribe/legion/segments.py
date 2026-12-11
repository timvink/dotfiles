# Per-segment second readings of the WhisperX segments.
# Usage: segments.py cut OUTDIR AUDIO   cut each segment to OUTDIR/clips/NNNNN.wav
#        segments.py add OUTDIR KEY     add OUTDIR/KEY/NNNNN.txt to each segment as KEY in combined.json
import json, os, subprocess, sys

cmd, out = sys.argv[1:3]
combined = os.path.join(out, "combined.json")
result = json.load(open(combined if os.path.exists(combined) else os.path.join(out, "whisperx.json")))
segs = result["segments"]

if cmd == "cut":
    os.makedirs(os.path.join(out, "clips"), exist_ok=True)
    for i, s in enumerate(segs):
        # 0.3 s padding so words cut at segment edges aren't lost.
        subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-ss", str(max(0, s["start"] - 0.3)),
                        "-to", str(s["end"] + 0.3), "-i", sys.argv[3], "-ac", "1", "-ar", "16000",
                        os.path.join(out, "clips", f"{i:05d}.wav")], check=True)
else:
    key = sys.argv[3]
    for i, s in enumerate(segs):
        path = os.path.join(out, key, f"{i:05d}.txt")
        if os.path.exists(path):
            s[key] = open(path).read().strip()
# Written after each reading, so a later failing model keeps the earlier ones.
json.dump(result, open(combined, "w"), ensure_ascii=False)
