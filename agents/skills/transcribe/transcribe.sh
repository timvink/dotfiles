#!/bin/sh
# Local, offline speech-to-text. No cloud, no API key.
#   Linux (NVIDIA GPU): Cohere Transcribe 2 via transcribe_cohere.py.
#   macOS: the Whisper large-v3 model that the Handy app (https://handy.computer)
#   already downloaded, run with whisper.cpp.
#
# Usage:
#   transcribe.sh [-l LANG] [-o OUTDIR] FILE [FILE ...]
#
#   -l LANG    language code (nl, en, de, ...). Default: auto-detect.
#   -o OUTDIR  write .txt transcripts here. Default: alongside each input file.
#   -h         show this help.
#
# Each input (any ffmpeg-readable audio/video) is converted to 16 kHz mono
# and transcribed. Prints each transcript path. See SKILL.md for requirements.

set -eu

if [ "$(uname -s)" = Linux ]; then
	# Fail before uv fetches GBs of torch on a machine (the homelab) that can't use it.
	command -v nvidia-smi >/dev/null 2>&1 || { echo "transcribe.sh: needs an NVIDIA GPU on Linux" >&2; exit 1; }
	exec "$(dirname "$0")/transcribe_cohere.py" "$@"
fi

MODEL="${HANDY_MODEL:-$HOME/Library/Application Support/com.pais.handy/models/ggml-large-v3-q5_0.bin}"
LANG_OPT="auto"
OUTDIR=""

while getopts "l:o:h" opt; do
	case "$opt" in
		l) LANG_OPT="$OPTARG" ;;
		o) OUTDIR="$OPTARG" ;;
		h) grep '^#' "$0" | sed '1d;s/^#\{1,\} \{0,1\}//'; exit 0 ;;
		*) echo "transcribe.sh: see -h for usage" >&2; exit 2 ;;
	esac
done
shift $((OPTIND - 1))

[ "$#" -ge 1 ] || { echo "transcribe.sh: no input files (try -h)" >&2; exit 2; }

command -v whisper-cli >/dev/null 2>&1 || { echo "transcribe.sh: whisper-cli not found -> brew install whisper-cpp" >&2; exit 1; }
command -v ffmpeg >/dev/null 2>&1 || { echo "transcribe.sh: ffmpeg not found -> brew install ffmpeg" >&2; exit 1; }
[ -f "$MODEL" ] || { echo "transcribe.sh: Handy model missing at $MODEL" >&2; echo "  Open Handy.app and download a Whisper model, or set HANDY_MODEL." >&2; exit 1; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

for in in "$@"; do
	[ -f "$in" ] || { echo "transcribe.sh: skip (not a file): $in" >&2; continue; }
	stem="$(basename "$in")"; stem="${stem%.*}"
	wav="$tmp/$stem.wav"
	ffmpeg -y -loglevel error -i "$in" -ar 16000 -ac 1 -c:a pcm_s16le "$wav"

	if [ -n "$OUTDIR" ]; then mkdir -p "$OUTDIR"; out="$OUTDIR/$stem"; else out="$(dirname "$in")/$stem"; fi

	# -otxt writes "$out.txt"; -np keeps stdout quiet so we only print the path.
	whisper-cli -m "$MODEL" -f "$wav" -l "$LANG_OPT" -otxt -of "$out" -np
	echo "$out.txt"
done
