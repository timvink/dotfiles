# WhisperX large-v3 + alignment + pyannote diarization on the Legion's 8 GB GPU.
# Usage: whisperx_diarize.py AUDIO OUTDIR LANG   (HF_TOKEN in env; LANG "auto" picks nl or en)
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


# What "auto" chooses between: the languages Tim records in. A detection on noise can
# name any language, and one without an alignment model would fail the run.
AUTO_LANGS = ("nl", "en")


def first_sound(samples, rate=16000):
    """Index of the first half second that is not near-silent (0 if all of it is)."""
    import numpy as np

    n = len(samples) // (rate // 2)
    if n == 0:
        return 0
    rms = np.sqrt((samples[: n * (rate // 2)].reshape(n, -1) ** 2).mean(axis=1))
    loud = np.nonzero(rms > max(0.01, 0.1 * rms.max()))[0]
    return int(loud[0]) * (rate // 2) if len(loud) else 0


def transcribe():
    # batch_size 8 OOMs on 8 GB; 4 fits.
    model = whisperx.load_model("large-v3", device, compute_type="float16",
                                language=None if lang == "auto" else lang)
    use = lang
    if lang == "auto":
        # detect_language reads the first 30 s it is given: start where the sound starts.
        found = model.detect_language(audio[first_sound(audio):])
        use = found if found in AUTO_LANGS else AUTO_LANGS[0]
        print(f"language: detected {found}, using {use}")
    return model.transcribe(audio, batch_size=4, language=use)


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
