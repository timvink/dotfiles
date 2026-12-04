#!/bin/sh
# High-quality transcription on the Legion: WhisperX large-v3 + pyannote diarization,
# plus a per-segment second opinion from Parakeet v3 (and optionally Canary v2).
#
# Usage: transcribe_hq.sh [-l LANG] [-c] [-o OUTDIR] FILE
#   -l LANG    language code (default nl)
#   -c         also run Canary v2 (on CPU; slower)
#   -o OUTDIR  where combined.json and draft.md land (default: a new temp dir)
#
# Prints OUTDIR. The audio is deleted from the Legion afterwards.
set -eu

LANG_OPT=nl MODELS=parakeet OUTDIR=""
while getopts "l:co:" opt; do
	case "$opt" in
		l) LANG_OPT="$OPTARG" ;;
		c) MODELS=parakeet,canary ;;
		o) OUTDIR="$OPTARG" ;;
		*) sed -n '2,11s/^# \{0,1\}//p' "$0" >&2; exit 2 ;;
	esac
done
shift $((OPTIND - 1))
[ "$#" -eq 1 ] && [ -f "$1" ] || { echo "transcribe_hq.sh: give one input file" >&2; exit 2; }

here=$(cd "$(dirname "$0")" && pwd)
OUTDIR="${OUTDIR:-$(mktemp -d)}"
mkdir -p "$OUTDIR"
token=$(rbw get "Hugging Face read token")

# FLAC is ~10x smaller than the source video over the slow link.
ffmpeg -nostdin -loglevel error -y -i "$1" -vn -ac 1 -ar 16000 -c:a flac "$OUTDIR/audio.flac"

remote='~/tmp/transcribe-hq'
ssh legion "rm -rf $remote && mkdir -p $remote/tool $remote/audio $remote/out"
scp -q "$here"/legion/*.py "$here"/legion/*.sh "legion:tmp/transcribe-hq/tool/"
scp -q "$OUTDIR/audio.flac" "legion:tmp/transcribe-hq/audio/"
trap 'ssh legion "rm -rf $remote/audio"' EXIT
printf '%s\n' "$token" | ssh legion "bash $remote/tool/run.sh $remote/audio/audio.flac $remote/out $LANG_OPT $MODELS"
scp -q "legion:tmp/transcribe-hq/out/combined.json" "$OUTDIR/"
python3 -I "$here/draft.py" "$OUTDIR/combined.json" > "$OUTDIR/draft.md"
ssh legion "rm -rf $remote"
echo "$OUTDIR"
