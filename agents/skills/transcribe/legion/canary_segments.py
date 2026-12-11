# Optional third reading: NVIDIA Canary v2 for every clip in OUTDIR/clips, written to OUTDIR/canary/NNNNN.txt.
# Usage: canary_segments.py OUTDIR LANG   (checkpoint in ~/models/nemo, see fetch_models.sh)
import glob, os, sys

import nemo.collections.asr as nemo_asr

out, lang = sys.argv[1:3]
paths = sorted(glob.glob(os.path.join(out, "clips", "*.wav")))
os.makedirs(os.path.join(out, "canary"), exist_ok=True)
# Canary-1b-v2 OOMs on the 8 GB GPU, so it runs on CPU (fine for a meeting's segments).
model = nemo_asr.models.ASRModel.restore_from(os.path.expanduser("~/models/nemo/canary-1b-v2.nemo"),
                                              map_location="cpu").eval()
for p, h in zip(paths, model.transcribe(paths, batch_size=4, source_lang=lang, target_lang=lang)):
    open(os.path.join(out, "canary", os.path.basename(p)[:-4] + ".txt"), "w").write(getattr(h, "text", h))
print("canary done")
