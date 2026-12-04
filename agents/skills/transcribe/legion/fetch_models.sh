#!/bin/bash
# One-time: download NeMo checkpoints to ~/models/nemo with resumable curl.
# The HF client (and hf-xet) stalls on the Legion's link; curl -C - with retries does not.
set -euo pipefail
mkdir -p ~/models/nemo && cd ~/models/nemo
for m in parakeet-tdt-0.6b-v3 canary-1b-v2; do
	[ -f "$m.nemo" ] && continue
	until curl -sSfL -C - --retry 20 --retry-all-errors --speed-limit 50000 --speed-time 60 \
		-o "$m.nemo.part" "https://huggingface.co/nvidia/$m/resolve/main/$m.nemo"; do sleep 5; done
	mv "$m.nemo.part" "$m.nemo"
done
