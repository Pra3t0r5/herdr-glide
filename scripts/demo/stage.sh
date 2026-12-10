#!/usr/bin/env bash
[ "${GLIDE_DEMO:-}" = 1 ] || { echo "demo: this closes every Herdr space; run it on a throwaway machine with GLIDE_DEMO=1" >&2; exit 1; }
export PATH=$HOME/.local/bin:/opt/homebrew/bin:$PATH; U=$(id -u)
pgrep -x Herdr >/dev/null || { sudo -n launchctl asuser $U sudo -u admin open -a /Applications/Herdr.app; sleep 8; }
d() { herdr-app do "$@" >/dev/null 2>&1; }
j() { herdr-app do "$1" "$2" 2>/dev/null; }
mkdir -p ~/projects/website ~/projects/service-api ~/projects/dotfiles ~/t/st
for id in $(herdr-app ls | node -e 'const d=JSON.parse(require("fs").readFileSync(0));console.log(d.spaces.map(s=>s.id).join(" "))'); do d space.close --id $id --confirmed true; done
sleep 1
d app.theme --name graphite
cat > ~/t/st/dev.sh <<'S'
cd ~/projects/website; clear
printf '\033[36mwebsite / frontend\033[0m\n\n$ bun run dev\n\n  VITE v6.1.0  ready in 180 ms\n\n  Local: http://localhost:5173\n\n  14:32:08  page reload src/App.tsx\n  14:32:11  hmr update src/styles.css\n'
exec sleep 999999
S
cat > ~/t/st/tests.sh <<'S'
cd ~/projects/website; clear
printf '\033[32mwebsite / tests\033[0m\n\n$ bun test --watch\n\n  PASS  src/App.test.tsx\n  PASS  src/components/Nav.test.tsx\n  PASS  src/routes/pricing.test.tsx\n\n  12 tests passed\n  Watching for changes...\n'
exec sleep 999999
S
cat > ~/t/st/claude.sh <<'S'
cd ~/projects/website; clear
printf '\033]2;fix-pricing-rounding\007\033]7501;state=working\007'
printf '\033[38;5;173m✻\033[0m Fixing the rounding in the pricing table\n\n  \033[2m⎿\033[0m Read src/routes/pricing.tsx\n  \033[2m⎿\033[0m Edit src/lib/money.ts (+6 -2)\n  \033[2m⎿\033[0m Running bun test src/routes\n\n\033[38;5;173m✻ Thinking…\033[0m\n'
exec sleep 999999
S
cat > ~/t/st/server.sh <<'S'
cd ~/projects/service-api; clear
printf '\033]2;add-rate-limits\007\033]7501;state=blocked\007'
printf '\033[33mservice-api / server\033[0m\n\n$ go run ./cmd/api\n\n  listening on :8080\n  GET /v1/health 200 1.2ms\n  POST /v1/orders 201 8.4ms\n\n\033[1mAllow edit to internal/limits/bucket.go?\033[0m  (y/n)\n'
exec sleep 999999
S
cat > ~/t/st/docs.sh <<'S'
cd ~/projects/website; clear
printf '\033[35mwebsite / docs\033[0m\n\n$ bun run docs\n\n  Built 42 pages in 1.8 s\n  Serving at http://localhost:4000\n'
exec sleep 999999
S
cat > ~/t/st/dot.sh <<'S'
cd ~/projects/dotfiles; clear
printf '\033[34mdotfiles\033[0m\n\n$ git status --short\n M zsh/aliases.zsh\n M herdr/keys.json\n'
exec sleep 999999
S
chmod +x ~/t/st/*.sh
grep -q 'PROMPT=' ~/.zshrc 2>/dev/null || printf "PROMPT='%%F{8}%%1~%%f \$ '\n" >> ~/.zshrc
A() { printf '["sh","%s/t/st/%s.sh"]' "$HOME" "$1"; }
j space.new "{\"name\":\"website\",\"folder\":\"$HOME/projects/website\",\"tab\":\"frontend\",\"argv\":$(A dev)}"
sleep 1
P1=$(herdr-app ls | node -e 'const d=JSON.parse(require("fs").readFileSync(0));const s=d.spaces.find(s=>s.name=="website");console.log(s.tabs[0].terminals[0].pane)')
j pane.split "{\"direction\":\"right\",\"pane\":\"$P1\",\"argv\":$(A tests)}"
sleep 1
P2=$(herdr-app ls | node -e 'const d=JSON.parse(require("fs").readFileSync(0));const s=d.spaces.find(s=>s.name=="website");console.log(s.tabs[0].terminals[1].pane)')
j pane.split "{\"direction\":\"down\",\"pane\":\"$P2\",\"argv\":$(A claude)}"
d pane.rename --pane $P1 --name dev; d pane.rename --pane $P2 --name tests
WS=$(herdr-app ls | node -e 'const d=JSON.parse(require("fs").readFileSync(0));console.log(d.spaces.find(s=>s.name=="website").id)')
j tab.new "{\"name\":\"docs\",\"space\":\"$WS\",\"folder\":\"$HOME/projects/website\",\"argv\":$(A docs),\"focus\":false}"
j space.new "{\"name\":\"service-api\",\"folder\":\"$HOME/projects/service-api\",\"tab\":\"server\",\"argv\":$(A server),\"focus\":false}"
j space.new "{\"name\":\"dotfiles\",\"folder\":\"$HOME/projects/dotfiles\",\"tab\":\"main\",\"argv\":$(A dot),\"focus\":false}"
sleep 2
d space.select --index 1; d tab.select --index 1
herdr-app ls | node -e 'const d=JSON.parse(require("fs").readFileSync(0));for(const s of d.spaces)for(const t of s.tabs)console.log(s.name,t.name,t.terminals.map(x=>x.terminal+"/"+x.pane.slice(0,6)+"/"+x.status).join(","))'
herdr-app status | grep -E '"layout"|errors'
herdr-app shot ~/t/stage.png >/dev/null
