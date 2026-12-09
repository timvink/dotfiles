#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   # Cohere Transcribe 2 support is not in a transformers release yet.
#   "transformers[torch] @ git+https://github.com/huggingface/transformers@59f21e46ebd7e33e109714702d8143707a1d8e85",
# ]
# [tool.uv]
# exclude-newer = "24 hours"
# ///
"""Local, offline speech-to-text on an NVIDIA GPU with Cohere Transcribe 2 (2B).

Usage: transcribe_cohere.py [-l LANG] [-o OUTDIR] FILE [FILE ...]

Each input (any ffmpeg-readable audio/video) is decoded to 16 kHz mono and
transcribed; the transcript goes to OUTDIR/<stem>.txt (default: beside the
input) and its path is printed. The processor splits audio over 35 s at pauses;
the chunks run BATCH at a time, since an hour's worth in one batch overflows an
8 GB GPU. Peak VRAM is about 6 GiB in bf16.
"""

import argparse
import pathlib
import subprocess
import sys

import numpy as np
import torch
from torch.nn.utils.rnn import pad_sequence
from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor
from transformers.utils import logging

MODEL = "CohereLabs/cohere-transcribe-2.0"
REVISION = "48365bd792a8542f8a833ee468c261106a9dc80d"
BATCH = 8
LANGUAGES = "ar de el en es fr it ja ko nl pl pt vi zh".split()

parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
parser.add_argument("-l", "--language", choices=[*LANGUAGES, "auto"], default="auto")
parser.add_argument("-o", "--outdir", type=pathlib.Path, help="default: beside each input")
parser.add_argument("files", nargs="+", type=pathlib.Path)
args = parser.parse_args()

if not torch.cuda.is_available():
    sys.exit("transcribe: no CUDA GPU available")
logging.set_verbosity_error()
logging.disable_progress_bar()
processor = AutoProcessor.from_pretrained(MODEL, revision=REVISION)
model = AutoModelForSpeechSeq2Seq.from_pretrained(MODEL, revision=REVISION, dtype=torch.bfloat16).to("cuda").eval()

written = set()
for path in args.files:
    dest = (args.outdir or path.parent).resolve() / f"{path.stem}.txt"
    if not path.is_file() or dest in written or dest == path.resolve():
        print(f"transcribe: skip (not a file, or its .txt would overwrite input/output): {path}", file=sys.stderr)
        continue
    # An absolute path keeps ffmpeg from reading "-" as stdin or "x:" as a protocol.
    pcm = subprocess.run(
        ["ffmpeg", "-nostdin", "-loglevel", "error", "-i", str(path.resolve()), "-ar", "16000", "-ac", "1", "-f", "f32le", "-"],
        stdout=subprocess.PIPE,
        check=True,
    ).stdout
    if len(pcm) < 4 * 16000 // 10:  # under 0.1 s gives non-finite features
        print(f"transcribe: skip (no audio): {path}", file=sys.stderr)
        continue
    inputs = processor.apply_transcription_request(
        np.frombuffer(pcm, np.float32), language=None if args.language == "auto" else args.language, sampling_rate=16000
    )
    chunk_index = inputs.pop("audio_chunk_index", None)
    rows = []
    for i in range(0, len(inputs["input_features"]), BATCH):
        batch = type(inputs)({k: v[i : i + BATCH] for k, v in inputs.items()}).to(model.device, dtype=model.dtype)
        with torch.inference_mode():
            rows += model.generate(**batch)
    out = pad_sequence(rows, batch_first=True, padding_value=processor.tokenizer.pad_token_id)
    text = processor.decode(out, skip_special_tokens=True, audio_chunk_index=chunk_index)
    text = text if isinstance(text, str) else text[0]

    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(text.strip() + "\n")
    written.add(dest)
    print(dest)
