#!/bin/bash
# One-time: download the Canary checkpoint to ~/models/nemo with resumable curl.
# The HF client (and hf-xet) stalls on the Legion's link; curl -C - with retries does not.
set -euo pipefail
mkdir -p ~/models/nemo && cd ~/models/nemo
m=canary-1b-v2
[ -f "$m.nemo" ] && exit 0
until curl -sSfL -C - --retry 20 --retry-all-errors --speed-limit 50000 --speed-time 60 \
	-o "$m.nemo.part" "https://huggingface.co/nvidia/$m/resolve/main/$m.nemo"; do sleep 5; done
mv "$m.nemo.part" "$m.nemo"
