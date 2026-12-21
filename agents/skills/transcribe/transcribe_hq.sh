#!/bin/sh
# High-quality transcription on the Legion: WhisperX large-v3 + pyannote diarization,
# plus a per-segment second reading from Cohere Transcribe 2 (and optionally Canary v2).
#
# Usage: transcribe_hq.sh [-l LANG] [-c] [-o OUTDIR] FILE
#   -l LANG    language code, or auto to detect nl or en (default nl)
#   -c         also run Canary v2 (on CPU; slower)
#   -o OUTDIR  where combined.json and draft.md land (default: a new temp dir)
#
# Prints OUTDIR. The run's files are deleted from the Legion afterwards, also when stopped.
set -eu

LANG_OPT=nl MODELS=cohere OUTDIR=""
while getopts "l:co:" opt; do
	case "$opt" in
		l) LANG_OPT="$OPTARG" ;;
		c) MODELS=cohere,canary ;;
		o) OUTDIR="$OPTARG" ;;
		*) sed -n '2,11s/^# \{0,1\}//p' "$0" >&2; exit 2 ;;
	esac
done
shift $((OPTIND - 1))
[ "$#" -eq 1 ] && [ -f "$1" ] || { echo "transcribe_hq.sh: give one input file" >&2; exit 2; }

here=$(cd "$(dirname "$0")" && pwd)
OUTDIR="${OUTDIR:-$(mktemp -d)}"
mkdir -p "$OUTDIR"
# HF_TOKEN in the environment serves unattended runs (the homelab job), where rbw is locked.
token=${HF_TOKEN:-$(rbw get "Hugging Face read token")}

# FLAC is ~10x smaller than the source video over the slow link.
ffmpeg -nostdin -loglevel error -y -i "$1" -vn -ac 1 -ar 16000 -c:a flac "$OUTDIR/audio.flac"

remote='~/tmp/transcribe-hq'
# Stopping this script only drops the ssh session: the Legion job runs on, holding
# the GPU and the audio. So kill a leftover job and clear its files before starting,
# and on exit. The [t] keeps pkill from matching the remote shell that runs it.
stop_remote() { ssh legion "pkill -f '[t]ranscribe-hq/tool/'; rm -rf $remote"; }
stop_remote
trap stop_remote EXIT
trap 'exit 130' INT TERM HUP
ssh legion "mkdir -p $remote/tool $remote/audio $remote/out"
scp -q "$here"/legion/*.py "$here"/legion/*.sh "$here/transcribe_cohere.py" "legion:tmp/transcribe-hq/tool/"
scp -q "$OUTDIR/audio.flac" "legion:tmp/transcribe-hq/audio/"
# In the background, because sh runs a trap only once the foreground command ends;
# wait returns on a signal. The cleanup deletes the logs, so show them on failure.
printf '%s\n' "$token" | ssh legion "bash $remote/tool/run.sh $remote/audio/audio.flac $remote/out $LANG_OPT $MODELS ||
	{ tail -n 30 $remote/out/*.log >&2; exit 1; }" &
wait $!
scp -q "legion:tmp/transcribe-hq/out/combined.json" "$OUTDIR/"
python3 -I "$here/draft.py" "$OUTDIR/combined.json" > "$OUTDIR/draft.md"
echo "$OUTDIR"
