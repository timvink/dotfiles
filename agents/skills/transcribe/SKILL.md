---
name: transcribe
description: Transcribe audio or video. Quick mode runs locally (Whisper on the Mac, Cohere Transcribe 2 on the Legion GPU); high-quality mode runs WhisperX + speaker diarization + a Cohere Transcribe 2 second reading on the Legion GPU, followed by an LLM cleanup pass. Use for any recording, meeting or interview transcript.
---

# Transcription

Ask which mode first, unless the request already says. Mention the trade-off:
quick is minutes and plain text; high quality takes longer but has speakers,
timestamps and corrected jargon.

## Quick: local

`transcribe.sh` takes any ffmpeg-readable file; audio stays on the machine. On
the Mac it runs whisper.cpp with Handy's model; on Linux with an NVIDIA GPU (the
Legion) it runs Cohere Transcribe 2 via `transcribe_cohere.py`.

```sh
~/.local/share/chezmoi/agents/skills/transcribe/transcribe.sh -l nl interview.mp3
~/.local/share/chezmoi/agents/skills/transcribe/transcribe.sh -l en -o /tmp/transcripts a.wav b.wav
```

It prints each transcript path (default: beside the input). The model is
`~/Library/Application Support/com.pais.handy/models/ggml-large-v3-q5_0.bin`
(`HANDY_MODEL` overrides; Handy downloads it); `whisper-cpp` and `ffmpeg` come
from the chezmoi macOS package script. Plain text: no timestamps or speakers.

On Linux, `transcribe_cohere.py` is a uv script running
`CohereLabs/cohere-transcribe-2.0` (2B, bf16; transformers and the model
revision are pinned in it). It needs `uv`, `ffmpeg` and ~6 GiB free VRAM, so it
can OOM next to another GPU job; the first run downloads ~4 GB. Languages: ar de
el en es fr it ja ko nl pl pt vi zh. Pin `-l` for clips under 4 s, where
auto-detect is unreliable, and pass several files per call (model load is slow).
An hour of audio takes about a minute.

## High quality: Legion + LLM cleanup

```sh
~/.local/share/chezmoi/agents/skills/transcribe/transcribe_hq.sh -l nl recording.mp4   # add -c for Canary too
```

`-l auto` lets WhisperX detect the language from the first 30 s after any leading
silence, and picks Dutch or English (`AUTO_LANGS` in `legion/whisperx_diarize.py`):
a detection on noise can name any language. Unattended runs (the homelab's
`recordings-transcribe` job) pass the Hugging Face token as `HF_TOKEN` instead of rbw.

It extracts FLAC, copies it to the Legion (`ssh legion`, RTX 3070 8 GB) and runs:
WhisperX large-v3 (batched, aligned) + pyannote `speaker-diarization-community-1`,
then Cohere Transcribe 2 re-transcribes every segment as a second reading (`-c`
adds Canary v2 on CPU). It prints a local dir with `combined.json` and `draft.md`;
`draft.md` has per speaker turn the Whisper text (`W:`) and differing readings
(`cohere:`, `canary:`). Whisper supplies the segments, timing and speakers; the
Cohere reading is expected to have fewer word errors (Dutch WER 3.5% vs 5.6%).
Each second reading hears 0.3 s past the segment edges, so it can carry an
extra word from the neighbouring segment; drop it. Run it in the background: ~40 min of audio takes ~10 min.
The run's files are deleted from the Legion afterwards, also when it is stopped.

Then do the cleanup yourself (or a subagent on the strongest model):
1. Map `SPEAKER_xx` to names from content (who explains, who asks, names said).
2. Gather context: the user's notes on the meeting (Obsidian), names, companies,
   domain terms. Ask the user for names you can't resolve.
3. Write the transcript as `**Name** [mm:ss]: text`, merging turns. Choose per
   segment between the readings, preferring `cohere:` over `W:` unless context
   says otherwise, and fix jargon from context: misheard domain
   terms are the main error source (e.g. "eigen tevredenschap belasting" was
   "aangifte vennootschapsbelasting"). Keep the speaker's wording, including
   filler like "zeg maar"; drop stutters and Whisper's repeated-line hallucinations.
4. Mark what stays uncertain as `[?]` beside the timestamp so the user can
   listen back. For a doubtful spot, cut that window from `audio.flac` and
   rerun it before guessing.

Save Obsidian meeting transcripts as `Meetings/<date> <title> - Transcript.md`
with a link to and from the meeting's notes.

### Legion setup and gotchas

- Models stay cached for reuse: Whisper, alignment and pyannote in
  `~/.cache/huggingface`, NeMo checkpoints in `~/models/nemo` (`fetch_models.sh`
  downloads them with resumable curl, because HF client downloads stall on that
  link; `HF_HUB_DISABLE_XET=1` for the rest).
- pyannote is gated: the token in rbw ("Hugging Face read token") has accepted
  `pyannote/speaker-diarization-community-1`. A 403 means the gate needs accepting.
- 8 GB VRAM: WhisperX batch 4 (8 OOMs); Cohere runs after it in its own
  process; Canary runs on CPU. Cohere supports only ar de el en es fr it ja ko
  nl pl pt vi zh, so `-l` must be one of those.
- Dutch FLEURS WER: Cohere Transcribe 2 3.5% (measured on the Legion), Whisper
  large-v3 5.6%, Canary 6.1%. WhisperX can't load Cohere (it runs only
  CTranslate2 Whisper models), so Cohere is the second reading.
  A glossary `initial_prompt` made Whisper recite the prompt; don't use one.
- Before a run, spot-check a few clips with the quick mode: the language (`-l`
  defaults to nl, and English calls happen) and that the other side is audible.
  Tim's OBS recordings can hold only his mic, so whatever played in his
  headphones is missing; long gaps between his turns in `draft.md` are the sign.
- The recording is often confidential: keep audio local to the Mac and Legion,
  no cloud ASR.
