# Second opinion: re-transcribe every WhisperX segment with NVIDIA Parakeet v3 (and optionally Canary v2).
# Usage: nemo_segments.py AUDIO OUTDIR LANG MODELS   (MODELS: parakeet or parakeet,canary)
# Reads OUTDIR/whisperx.json, writes OUTDIR/combined.json: the segments with an extra key per model.
# Checkpoints are local .nemo files in ~/models/nemo (see fetch_models.sh).
import json, os, shutil, subprocess, sys, tempfile

import nemo.collections.asr as nemo_asr
import torch

audio, out, lang, wanted = sys.argv[1:5]
# Canary-1b-v2 OOMs on the 8 GB GPU, so it runs on CPU (fine for a meeting's segments).
MODELS = {"parakeet": ("parakeet-tdt-0.6b-v3", "cuda", {}),
          "canary": ("canary-1b-v2", "cpu", {"source_lang": lang, "target_lang": lang})}

result = json.load(open(os.path.join(out, "whisperx.json")))
segs = result["segments"]
tmp = tempfile.mkdtemp()
paths = []
for i, s in enumerate(segs):
    p = os.path.join(tmp, f"{i:05d}.wav")
    # 0.3 s padding so words cut at segment edges aren't lost.
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-ss", str(max(0, s["start"] - 0.3)),
                    "-to", str(s["end"] + 0.3), "-i", audio, "-ac", "1", "-ar", "16000", p], check=True)
    paths.append(p)

for key in wanted.split(","):
    name, device, kwargs = MODELS[key]
    model = nemo_asr.models.ASRModel.restore_from(os.path.expanduser(f"~/models/nemo/{name}.nemo"),
                                                  map_location=device).to(device).eval()
    for s, h in zip(segs, model.transcribe(paths, batch_size=4, **kwargs)):
        s[key] = getattr(h, "text", h)
    del model
    torch.cuda.empty_cache()
    # Written after each model, so a later model failing keeps the earlier readings.
    json.dump(result, open(os.path.join(out, "combined.json"), "w"), ensure_ascii=False)

shutil.rmtree(tmp)
print("nemo done")
