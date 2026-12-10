#!/usr/bin/env bash
[ "${GLIDE_DEMO:-}" = 1 ] || { echo "demo: this closes every Herdr space; run it on a throwaway machine with GLIDE_DEMO=1" >&2; exit 1; }
export PATH=$HOME/.local/bin:/opt/homebrew/bin:$PATH
rm -rf ~/t/rec; mkdir -p ~/t/rec; n=0
d() { herdr-app do "$@" >/dev/null 2>&1; }
shot() { sleep "${WAIT:-0.6}"; f=$(printf 'f%02d.png' $n); herdr-app shot ~/t/rec/$f >/dev/null; printf '%s\t%s\t%s\t%s\n' "$f" "$1" "$2" "$3" >> ~/t/rec/manifest.tsv; n=$((n+1)); }
step() { local keys="$1" cap="$2" dur="$3"; shift 3; [ $# -gt 0 ] && d "$@"; shot "$keys" "$cap" "$dur"; }
pane_of() { herdr-app ls | node -e "const d=JSON.parse(require('fs').readFileSync(0));for(const s of d.spaces)for(const t of s.tabs)for(const x of t.terminals)if(x.terminal==='$1')console.log(x.pane)"; }
d space.select --index 1; d tab.select --index 1; d pane.focus --terminal t11; sleep 1
step "" "Glide for Herdr" 1.6
step "⌘ ⌥ ←" "move between terminals" 0.9 glide.left
WAIT=0.8 step "⌘ ⌥ ←" "…and past the edge, into the sidebar" 1.5 glide.left
step "↓" "spaces" 0.8 glide.down
step "↓" "spaces" 0.8 glide.down
step "↓" "then agents" 1.0 glide.down
step "↓" "then agents" 1.0 glide.down
step "→" "back to work" 1.1 glide.right
WAIT=0.8 step "⌘ ⌥ ↑" "up into the tab bar" 1.3 glide.up
step "→" "tabs" 0.9 glide.right
step "←" "tabs" 0.8 glide.left
step "↓" "back down, top-left terminal" 1.1 glide.down
step "⌘ ⇧ S" "hide the sidebar" 1.0 glide.sidebar
step "⌘ ⇧ S" "and bring it back" 1.0 glide.sidebar
d pane.focus --terminal t12; sleep 0.5
WAIT=0.9 step "⌘ ⇧ C" "copy where you are" 1.8 glide.copy
P=$(pane_of t11); d pane.close --pane "$P"; sleep 1.2
step "⌘ ⇧ W" "close a terminal…" 1.0
WAIT=1.5 step "⌘ ⇧ T" "…and reopen it where it was" 1.9 glide.reopen
cat ~/t/rec/manifest.tsv | cut -f1-3
