#!/bin/sh
set -eu
REPO_URL="${GLIDE_REPO:-https://github.com/Pra3t0r5/herdr-glide.git}"
DEST="${GLIDE_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/herdr-glide}"
command -v git >/dev/null 2>&1 || { echo "glide: git is required" >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "glide: node 20 or newer is required" >&2; exit 1; }
if [ -d "$DEST/.git" ]; then
  git -C "$DEST" pull --ff-only --quiet
else
  mkdir -p "$(dirname "$DEST")"
  git clone --quiet --depth 1 "$REPO_URL" "$DEST"
fi
exec node "$DEST/scripts/install.mjs" "$@"
