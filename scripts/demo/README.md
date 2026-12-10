# The teaser

`assets/teaser.webp` and `assets/teaser.mp4` come from these scripts. They drive a real Herdr window, so run them in
a throwaway machine (a VM): `stage.sh` closes every space.

1. In the machine, with Herdr open and Glide installed: `GLIDE_DEMO=1 bash stage.sh` builds the scene (dark
   appearance, spaces `website`, `service-api`, `dotfiles`, two fake agents that report OSC 7501), then
   `GLIDE_DEMO=1 bash record.sh` runs each step through `herdr-app do glide.*` and saves a `herdr-app shot` per step
   with `manifest.tsv` (frame, keys, caption, seconds) in `~/t/rec`.
2. Copy `~/t/rec` here as `out/rec`, then `python3 compose.py out/rec out/frames` draws the keycap band under each
   shot (ImageMagick, SF font on macOS) and `bash encode.sh` writes the WebP (`img2webp`) and the MP4 (`ffmpeg`).
