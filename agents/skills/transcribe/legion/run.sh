#!/bin/bash
# Runs on the Legion. Usage: run.sh AUDIO OUTDIR LANG MODELS   (HF token on stdin; LANG may be auto)
set -euo pipefail
read -r HF_TOKEN
export HF_TOKEN HF_HUB_DISABLE_XET=1 PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
audio=$1 out=$2 lang=$3 models=$4
here=$(dirname "$0")
# /tmp is a RAM-backed tmpfs with a per-user quota, too small for NeMo to unpack
# Canary's 6 GB .nemo; scratch goes under OUTDIR, which the caller deletes.
export TMPDIR="$out/tmp"
mkdir -p "$TMPDIR"
# 24 h dependency cooldown.
uvr() { uv run -q --python 3.12 --exclude-newer "$(date -d '-1 day' -I)" "$@"; }
uvr --with whisperx python -I "$here/whisperx_diarize.py" "$audio" "$out" "$lang" > "$out/whisperx.log" 2>&1
lang=$(cat "$out/language")   # the detected one when LANG was auto
python3 -I "$here/segments.py" cut "$out" "$audio"
# Cohere Transcribe 2 re-reads every segment; the script pins its own dependencies.
# It knows fewer languages than Whisper: for any other, the Whisper reading stands alone.
# A recording without speech has no segments, so no clips to re-read.
if [[ " ar de el en es fr it ja ko nl pl pt vi zh " == *" $lang "* ]] && compgen -G "$out/clips/*.wav" > /dev/null; then
	uv run -q --script "$here/transcribe_cohere.py" -l "$lang" -o "$out/cohere" "$out"/clips/*.wav > "$out/cohere.log" 2>&1
	python3 -I "$here/segments.py" add "$out" cohere
fi
if [[ $models == *canary* ]]; then
	bash "$here/fetch_models.sh"
	# Canary's bundled timestamp checkpoint fails torch>=2.6's weights_only load; the
	# .nemo file is NVIDIA's, fetched by fetch_models.sh, so full unpickling is accepted here.
	TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1 uvr --with "nemo_toolkit[asr]" python -I "$here/canary_segments.py" "$out" "$lang" > "$out/canary.log" 2>&1
	python3 -I "$here/segments.py" add "$out" canary
fi
echo "legion done"
