#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/out"
args=(); while IFS=$'\t' read -r p ms; do args+=(-d "$ms" "$PWD/${p#*/}"); done < frames/seq.tsv
img2webp -loop 0 -lossy -q 82 -m 4 "${args[@]}" -o ../../../assets/teaser.webp
{ while IFS=$'\t' read -r p ms; do echo "file '$PWD/${p#*/}'"; echo "duration $(awk "BEGIN{print $ms/1000}")"; last=${p#*/}; done < frames/seq.tsv; echo "file '$PWD/$last'"; } > concat.txt
ffmpeg -loglevel error -y -f concat -safe 0 -i concat.txt -vf "pad=1024:774:0:0:color=0x0b0c0e,fps=30,format=yuv420p" -c:v libx264 -crf 20 -movflags +faststart ../../../assets/teaser.mp4
