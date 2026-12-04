# combined.json -> review draft for the LLM cleanup pass: speaker turns with the WhisperX text,
# plus each segment's Parakeet/Canary reading where it differs.
# Usage: python3 -I draft.py combined.json > draft.md
import json, sys

segs = json.load(open(sys.argv[1]))["segments"]


def ts(s):
    s = int(s)
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}" if s >= 3600 else f"{s // 60:02d}:{s % 60:02d}"


def norm(t):
    return "".join(c for c in t.lower() if c.isalnum())


prev = None
for s in segs:
    text = s["text"].strip()
    if not text:
        continue
    spk = s.get("speaker", "UNKNOWN")
    if spk != prev:
        print(f"\n## {spk} [{ts(s['start'])}]")
        prev = spk
    print(f"- [{ts(s['start'])}] W: {text}")
    for key in ("parakeet", "canary"):
        alt = (s.get(key) or "").strip()
        if alt and norm(alt) != norm(text):
            print(f"  {key[0].upper()}: {alt}")
