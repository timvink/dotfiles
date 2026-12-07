#!/bin/bash
# Runs on the Legion. Usage: run.sh AUDIO OUTDIR LANG MODELS   (HF token on stdin)
set -euo pipefail
read -r HF_TOKEN
export HF_TOKEN HF_HUB_DISABLE_XET=1 PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
audio=$1 out=$2 lang=$3 models=$4
here=$(dirname "$0")
# /tmp is a RAM-backed tmpfs with a per-user quota, too small for NeMo to unpack
# Canary's 6 GB .nemo; scratch goes under OUTDIR, which the caller deletes.
export TMPDIR="$out/tmp"
mkdir -p "$TMPDIR"
bash "$here/fetch_models.sh"
# 24 h dependency cooldown.
uvr() { uv run -q --python 3.12 --exclude-newer "$(date -d '-1 day' -I)" "$@"; }
uvr --with whisperx python -I "$here/whisperx_diarize.py" "$audio" "$out" "$lang" > "$out/whisperx.log" 2>&1
# Canary's bundled timestamp checkpoint fails torch>=2.6's weights_only load; the
# .nemo files are NVIDIA's, fetched by fetch_models.sh, so full unpickling is accepted here.
TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1 uvr --with "nemo_toolkit[asr]" python -I "$here/nemo_segments.py" "$audio" "$out" "$lang" "$models" > "$out/nemo.log" 2>&1
echo "legion done"
