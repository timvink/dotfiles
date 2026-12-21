# WhisperX large-v3 + alignment + pyannote diarization on the Legion's 8 GB GPU.
# Usage: whisperx_diarize.py AUDIO OUTDIR LANG   (HF_TOKEN in env; LANG "auto" detects it)
# Checkpoints raw.json -> aligned.json -> whisperx.json so a crash or stall doesn't lose earlier stages.
# Writes the language it used to OUTDIR/language and into whisperx.json.
import gc, json, os, sys

import torch
import whisperx
from whisperx.diarize import DiarizationPipeline

audio_path, out, lang = sys.argv[1:4]
device = "cuda"
audio = whisperx.load_audio(audio_path)


def stage(name, fn):
    path = os.path.join(out, name)
    if os.path.exists(path):
        return json.load(open(path))
    result = fn()
    json.dump(result, open(path, "w"), ensure_ascii=False)
    gc.collect()
    torch.cuda.empty_cache()
    return result


def transcribe():
    # batch_size 8 OOMs on 8 GB; 4 fits. language=None detects it from the first 30 s.
    fixed = None if lang == "auto" else lang
    model = whisperx.load_model("large-v3", device, compute_type="float16", language=fixed)
    return model.transcribe(audio, batch_size=4, language=fixed)


raw = stage("raw.json", transcribe)
lang = raw["language"]
open(os.path.join(out, "language"), "w").write(lang)


def align():
    model, meta = whisperx.load_align_model(language_code=lang, device=device)
    return whisperx.align(raw["segments"], model, meta, audio, device, return_char_alignments=False)


aligned = stage("aligned.json", align)


def diarize():
    turns = DiarizationPipeline(token=os.environ["HF_TOKEN"], device=device)(audio)
    return whisperx.assign_word_speakers(turns, aligned, fill_nearest=True) | {"language": lang}


stage("whisperx.json", diarize)
print("whisperx done")
