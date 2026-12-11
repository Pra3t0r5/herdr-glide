#!/usr/bin/env bash
[ "${GLIDE_DEMO:-}" = 1 ] || { echo "demo: this drives the Herdr window; run it on a throwaway machine with GLIDE_DEMO=1" >&2; exit 1; }
export PATH=$HOME/.local/bin:/opt/homebrew/bin:$PATH
rm -rf ~/t/rec; mkdir -p ~/t/rec; n=0
d() { herdr-app do "$@" >/dev/null 2>&1; }
term() { herdr-app ls | node -e "const d=JSON.parse(require('fs').readFileSync(0));const s=d.spaces.find(s=>s.name==='website');console.log(s.tabs.find(t=>t.name==='frontend').terminals[$1].terminal)"; }
shot() { sleep "${WAIT:-0.7}"; f=$(printf 'f%02d.png' $n); herdr-app shot ~/t/rec/$f >/dev/null; printf '%s\t%s\t%s\t%s\n' "$f" "$1" "$2" "$3" >> ~/t/rec/manifest.tsv; n=$((n+1)); }
step() { local keys="$1" cap="$2" dur="$3"; shift 3; [ $# -gt 0 ] && d "$@"; shot "$keys" "$cap" "$dur"; }
DEV=$(term 0); TESTS=$(term 1); AGENT=$(term 2)
d space.select --index 1; d tab.select --index 1; d pane.focus --terminal "$TESTS"; sleep 1
step "" "Glide for Herdr" 1.3
step "⌘ ⌥ ←" "move between terminals" 0.8 glide.left
WAIT=1 step "⌘ ⌥ ←" "…and past the edge, into the sidebar" 1.3 glide.left
step "↓" "spaces, then agents" 0.8 glide.down
step "↑" "spaces, then agents" 0.7 glide.up
step "→" "back to work" 0.8 glide.right
WAIT=1 step "⌘ ⌥ ↑" "up into the tab bar" 1.1 glide.up
step "→" "tabs" 0.7 glide.right
step "↓" "back down" 0.8 glide.down
d pane.focus --terminal "$AGENT"; sleep 0.5
WAIT=1 step "⌘ ⌥ ↓" "past the bottom, into the next space" 1.3 glide.down
WAIT=0.9 step "⌘ ⌥ ↑" "…and back up: one canvas" 1.2 glide.up
step "⌘ ⇧ S" "hide the sidebar" 0.9 glide.sidebar
d pane.focus --terminal "$DEV"; sleep 0.4
WAIT=1 step "⌘ ⌥ ←" "it opens while you're in it…" 1.2 glide.left
step "→" "…and folds away when you leave" 1.1 glide.right
d glide.sidebar; d pane.focus --terminal "$AGENT"; sleep 0.6
WAIT=0.9 step "⌘ ⇧ C" "copy where you are" 1.5 glide.copy
P=$(herdr-app ls | node -e "const d=JSON.parse(require('fs').readFileSync(0));for(const s of d.spaces)for(const t of s.tabs)for(const x of t.terminals)if(x.terminal==='$TESTS')console.log(x.pane)"); d pane.close --pane "$P"; sleep 1.2
step "⌘ ⇧ W" "close a terminal…" 0.9
WAIT=1.5 step "⌘ ⇧ T" "…and reopen it where it was" 1.7 glide.reopen
cut -f1-3 ~/t/rec/manifest.tsv
