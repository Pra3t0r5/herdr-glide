# Glide

One chord moves the keyboard anywhere in the window. `cmd+option+arrows` moves between terminals as usual. At the
edge of the terminals it keeps going: left from the leftmost terminal puts the keyboard in the sidebar, and up from
the top terminal puts it in the tab bar. In the sidebar, up and down step through the spaces and then the agents.
In the tab bar, left and right step through the tabs. The opposite arrow, `esc` or `enter` gives the keyboard back
to a terminal. There is no mode to switch on or off: where focus can't go any further, it glides into the next part
of the window: past the bottom terminal into the next space, and a collapsed sidebar opens while you are in it. Three more chords ride along: `cmd+shift+t` reopens the last closed terminal in its folder,
`cmd+shift+s` shows or hides the sidebar, and `cmd+shift+c` copies where the keyboard is (folder and name).

![Glide](preview.png)

## What you see

- Nothing while the keyboard is in a terminal. The mod's copy is a 0 px block in the layout.
- In the sidebar or the tab bar, a ring of 3 px in the theme's `accent` color outlines that region, pulsing between
  45% and 100% opacity every 1.4 s. Edges that would sit on the window's left or right side are left out (the
  window's side is the boundary there). A label 28 px tall sits inside the sidebar's bottom (8 px in, 10 px up) or
  just under the tab bar (8 px in, 6 px down): `popover` fill, 1 px `accent` border, 8 px corners, a 6 px pulsing
  `accent` dot, the region's name in `accent` (`Sidebar`, `Tabs`) and `↑↓ move · → back · esc` or
  `←→ move · ↓ back · esc` in `muted`, truncated.
- When the window's width can't be measured, a 360 × 34 px label at the bottom left stands in for the ring.
- The terminal's cursor turns hollow while the sidebar or the tab bar has the keyboard.
- Each step shows what it lands on right away. The sidebar's selected space or agent changes, the tab bar's active
  tab changes, and the terminals behind follow.

## How it behaves

- **In a terminal:** `cmd+option+<arrow>` runs `pane.go` toward that side. When focus doesn't move, the terminal
  is at the edge:
  - toward the side the sidebar sits on (left in Herdr's layouts), the sidebar takes the keyboard. The cursor
    starts on the shown space;
  - toward the tab bar (up when it is on top), the tab bar takes the keyboard;
  - toward a hidden sidebar's side, the sidebar is shown (`layout.toggle`) and takes the keyboard; leaving it any
    way (arrow, `esc`, `enter`, a click elsewhere) hides it again. A sidebar folded to a rail (its node narrower than
    160 px, which is how Herdr's fold button works: `layout.resize`) unfolds to `shared("sidebar.width")` (else 268)
    with `sidebar.collapsed` false, and folds back to its rail width on leaving, as Herdr's own button would. Toggling it yourself with `cmd+shift+s` while there
    keeps your choice;
  - down from the bottom terminal (with the tab bar on top) selects the next space and puts the keyboard in its tab
    bar; with the tab bar at the bottom the stack is mirrored (up from the top terminal: the previous space's tab
    bar); with no tab bar, down goes to the next space's top-left terminal and up to the previous space's bottom-left
    one. The first and last spaces are the ends;
  - any other edge does nothing.
- **In the sidebar:** down steps to the next space; after the last space it steps to the first agent, then down
  the agents, and stops at the last one. Up walks back the same way and stops at the first space. Each step shows
  what it lands on: `space.select`, or `agent.select` in the agents list's own order. Toward the terminals (or
  `esc` / `enter`) leaves. Away from the terminals does nothing.
- **In the tab bar:** away from the terminals (up from a top bar) selects the previous space and lands in its
  bottom-left terminal. Left and right step through the shown space's tabs (settled tabs are skipped unless shown)
  and stop at the ends. Left from the first tab goes to the sidebar when the sidebar is on the left; right from the
  last tab, when it is on the right. Toward the terminals (or `esc` / `enter`) leaves; away does nothing.
- **Leaving the sidebar** returns to the terminal you came from when it is still in the shown tab. Otherwise, and
  always when leaving the tab bar, the keyboard lands in the terminal closest to where you leave: top-left from a
  top tab bar, the topmost terminal on the sidebar's side from the sidebar.
- Plain arrows, `esc` and `enter` work too while the sidebar or the tab bar has the keyboard. Other keys pass on.
- A click anywhere else gives up the region: the ring closes and the next chord starts from the focused terminal.
- **`cmd+shift+t`** reopens the most recently closed terminal (Glide keeps the last 20, newest last). It opens in the
  closed terminal's folder: split right in its tab when that tab still exists (`tab.select`, then
  `terminal.open {place: "right"}`), else `tab.new` in its space, else `space.new`. A toast says `Reopened` with the
  folder and name; with nothing to reopen, a warning toast says so.
- **`cmd+shift+s`** toggles the sidebar node (`layout.toggle`), shown or hidden. Hiding it while it holds the keyboard
  gives the keyboard back to a terminal first.
- **`cmd+shift+c`** copies, by where the keyboard is: in a terminal `<cwd> · <name>`; in the tab bar
  `<cwd of the tab's focused terminal> · <tab name>`; on a space in the sidebar `<space folder> · <space name> · <shown
  tab>`. A terminal's name is its pane name, else its title unless the title is just its id, else the program's name
  (`zsh`). A `success` toast `Copied` shows the text.
- Agent statuses play no part.

## Built from

- `mods/glide/mod.json`: `{ "place": "none", "title": "Glide" }`. Every layout that should glide holds the block
  `{ "id": "glide", "type": "block", "size": { "px": 0 }, "content": { "mod": "glide" } }`; the installer puts it
  first among the root's children.
- `mods/glide/core.js`: pure functions, no `herdr` import.
  - `findRegions(layout(), mods)`: walks the shown blocks (skips `hidden: true`, and every stack child but its
    `active` one), finds the block whose `content` has `tab`, and the first shown block whose `content.mod` is a
    sidebar list (`spaces`, `agents`, `sheet-side`) or a tab bar (`tabs`, `sheet-tabs`, `terminals-bar`), or a
    clone of one (`<name>-<anything>`). The sidebar's side comes from their deepest common ancestor: it must be a
    `row`, and the child order says left or right. The tab bar's side needs a `column`: top or bottom.
  - `edgeTarget`, `sidebarMove`, `tabsMove`, `landing`: the moves above, as data.
- `mods/glide/main.js`: the anchor `View`. `render()` returns a `div()` with `track_focus(handle)`,
  `on_key_down` and `on_size_change`. The anchor holds the keyboard with `handle.focus()`; it does not need
  `"focusable"` in `mod.json`.
  - A `cx.spawn` loop on `nextCommand()` handles `left|right|up|down|back|reload`. Key presses on the anchor run
    `glide.<direction>` themselves, so every move goes through the one loop.
  - Commands it runs: `pane.go {direction}`, `pane.focus {pane}`, `space.select {id}`, `agent.select {index}`,
    `tab.select {id}`.
  - Every 200 ms, outside a 400 ms grace after its own moves, it checks `handle.is_focused()`. When the anchor has
    lost the keyboard, the region is over.
  - It publishes `setShared("glide", { zone, cursor, holdsKeyboard })` whenever that changes. `zone` is `panes`,
    `sidebar` or `tabs`.
  - Optional `~/.config/herdr-app/glide.json`: `{ "sidebar": ["my-rail"], "tabs": ["my-strip"], "hints": false }`
    adds list mods of your own and hides the ring. `glide.reload` reads it again.
- Copy, reopen and the sidebar toggle in `main.js`:
  - every 1000 ms it snapshots the live terminals (`panes()` joined with `terminals()` by address, `state` not
    `finished`): terminal, pane, tab, space, machine, cwd, name, title, program key and name, agent, labels. One that
    leaves the snapshot is pushed on the closed stack;
  - the clipboard is `exec("sh", ["-c", 'printf %s "$1" | LC_ALL=en_US.UTF-8 pbcopy', "glide", text])` on macOS,
    `wl-copy`/`xclip`/`xsel` on Linux, `clip.exe` on Windows;
  - `sidebarNode(layout())` in `core.js` finds the row child that holds a sidebar list, hidden or not, and returns its
    `id` for `layout.toggle`;
  - hooks from `glide.json` (`copy`, `reopen`: `{ "command": [...] }`) run with the context as one more JSON argument,
    5 s timeout; plain text or a JSON object on stdout.
- The ring: `regionSizes(layout())` reads the sidebar node's and the tab bar block's `size.px`; the window's width is
  measured on each entry by a 2 px tall `glide-badge` window with `width: 1` (a share of the window) at the bottom
  left, whose `on_size_change` publishes `shared("glide.window")`; it closes at once. `regionBox` and `ringEdges` give
  four `kind: "window"`, `frame: "none"` overlays of `glide-badge` with `props.edge` (a full `accent` div with
  `.loop("opacity", { from: 0.45, to: 1, period: 1400 })`), and `chipSpot` places the label.
- `mods/glide-badge/main.js`: the label, the ring edges and the measuring window, opened with
  `openOverlay({ mod: "glide-badge", kind: "window", frame: "none", width: 360, height: 34, at })` and closed with
  `closeOverlay(id)` on leaving. It reads its text from `props().badge`.
- `keys.json`: `global` `cmd-alt-left/right/up/down` → `glide.left/right/up/down`, in place of Herdr's
  `pane.go:<direction>`; `cmd-shift-t` → `glide.reopen`, `cmd-shift-s` → `glide.sidebar`, `cmd-shift-c` →
  `glide.copy`, only where free.
- `mod.json` `palette`: the four commands (reopen, sidebar, copy, reload settings) in the command palette.
- No network. It runs `sh` with the platform's clipboard program for copy, and the hook commands the person sets in
  `glide.json`. It reads no files outside its folder but `glide.json`.

## Integrate (optional): a glow on what you pick

`scripts/integrate.mjs`, run by `install.mjs --integrate`:

- For each of Herdr's lists present in `mods/` (`sheet-side`, `sheet-tabs`, `spaces`, `agents`, `tabs`), it copies the
  folder to `mods/glide-<name>`, rewrites the copy's own references (`mods/<name>/` asset paths and
  `openOverlay({ mod: "<name>" })` menus) to the copy's name, and patches where the list paints its selected row:
  `.when(<active>, el => el.bg(t.selected))` in the spaces and agents lists, the active tab's
  `.when(c.active, el => el.bg(sheetColor ?? t.background).font_medium()` in `sheet-tabs`, and
  `.bg(c.active ? t.raised : t.chrome)` in `tabs`. The patch wraps the row in `__glide(el, list)`, a helper prepended
  to the file, which reads `shared("glide")` and, while `zone` is `sidebar` with `cursor.list` equal to the row's list
  (`spaces`, `agents`) or `zone` is `tabs`, draws the style `shared("glide").glow` names (Glide publishes it from
  `glide.json`'s `"glow"`, default `bar`): `bar` makes the row `relative()`, tints it `<accent>14` and adds an
  absolute `accent` child, 3 px wide on the row's left (6 px from top and bottom) or 2 px tall under the tab (12 px
  from each side, 1 px up); `soft` is `<accent>1f` with a 1 px `<accent>73` border; `breathe` adds an absolute
  `inset_0()` child of `<accent>40` with `.loop("opacity", { from: 0.3, to: 1, period: 1600 })`; `halo` adds three
  absolute rings at -2, -4 and -6 px in `<accent>61`, `38` and `1f` (a tab bar clips the bottom one); `outline` is
  `<accent>2e`, a 1 px `accent` border and `shadow_md()`. `glide.glow:<style>` switches it live.
  Since every Glide step selects for real, the glowing row is the active one.
- A list with no match is not copied, and the ring stays for its region.
- Personal layouts' `"mod": "<name>"` become `"mod": "glide-<name>"`; Glide counts `glide-<name>` as `<name>`.
  `--uninstall` reverses the names and removes the copies.
- With the region's list integrated, Glide opens no ring and no label (`glows()` in `core.js`).

## Watch out

- **Focus is asynchronous.** `focused().pane` doesn't change right after `run("pane.go")`. Poll it every 4 ms for
  up to 150 ms before calling a terminal an edge (Edge Nav found this first).
- **The ring and label must be another mod.** Opened as a window of `glide` itself, the window becomes a shown copy, and
  `glide.<command>` reaches it and not the anchor: moves get lost.
- **Overlay props arrive through `props()`**, not through `init`'s first argument. Read them in `render`.
- **A window sizes to its first layout.** Without `width` and `height` a label is cut to `Glide ·`.
- **`agent.select` focuses the agent's terminal.** Take the keyboard back after each step (`cx.sleep(60)`, then
  `handle.focus()`), and keep the grace window so the focus check doesn't end the region.
- **Hot reload doesn't end a waiting `nextCommand()` loop.** Bump `globalThis.__glideGeneration` in `init`; a stale
  loop sends its command on with `run("glide." + command)` and returns.
- Commands reach only a copy in the shown layout. Herdr's own layouts (`main`, `terminals`, `win98`) are replaced
  on start: clone one (`layout.clone`) and add the block to the clone.
- **Another tool can rewrite the layout file** and drop the block (seen with a mod installer that copied its own
  template over the person's layout). Glide then gets no commands at all. Running the installer again restores it;
  a tool that rebuilds a layout should keep root blocks it doesn't own.
- Don't create `keys.json`. A file with only these four chords would replace all of Herdr's default keys. Merge
  into the one Herdr writes on first start.
- Editing `keys.json` makes the file yours: later Herdr releases stop adding their new default keys to it.

- **`pbcopy` without a UTF-8 locale** turns `·` into `¬∑`: `exec` doesn't carry the person's locale. Set
  `LC_ALL` on the `pbcopy` side.
- **A shell's title is its terminal id** (`t4`) when the shell sets none. Don't copy that as its name.
- **A closed terminal is gone**, process and scrollback. Reopen starts a new one; only a hook can resume a
  conversation (for example from a `claude.session` label).

- **A window whose center is less than ~48 px from the window's left or right side is pushed inward** (measured:
  a 2 px edge at x 0 is drawn at x 47). Leave those vertical edges out.
- **Herdr has no window size** for a mod; the anchor's height comes from `on_size_change`, the width from the
  measuring window.

- **No mod can read another mod's row positions** (GPUI gives sizes, not positions), and GPUI has only black preset
  shadows: the glow is a border, an 18% tint (`#rrggbb2e`) and `shadow_md()`, drawn by the list itself.
- **The copies freeze Herdr's lists at install time.** Run the installer again after a Herdr update.

## Done when

- `herdr-app check` passes for `mods/glide` and `mods/glide-badge`, and `herdr-app status` shows no errors.
- With a tab split into `t1 | (t4 over t5)`, two spaces and a second tab, and `shared("glide")` read after each
  step:
  - `glide.left` from `t5` focuses `t1`; again, `zone` is `sidebar` and `holdsKeyboard` is true;
  - `glide.down` shows the second space; `glide.up` shows the first; `glide.right` focuses `t1` again;
  - from `t4`, `glide.up` makes `zone` `tabs`; `glide.right` shows the second tab; `glide.left` the first; `glide.left`
    again makes `zone` `sidebar`; `glide.right` focuses `t4`;
  - `glide.up` then `glide.down` focuses `t1`, the top-left terminal.
- With two agents (terminals printing `ESC ] 7501 ; state=working BEL`), `glide.down` past the last space selects
  the first agent, and stops at the last one.
- Real key presses do the same: `cmd+option+←` at the edge, then plain `↓`, `↑`, `esc`.
- While a region holds the keyboard, `herdr-app status` lists the `glide-badge` overlays (ring edges and label);
  after leaving, none.
- `install.mjs --integrate` builds the five copies on Herdr 0.1.21, `herdr-app check` passes for each, and personal
  layouts point at them. In the sidebar the active space has an `accent` border; walking down to the agents moves it
  to the focused agent; in the tab bar, the active tab has it. `herdr-app status` lists no `glide-badge` overlay then.
- With the sidebar hidden (`cmd+shift+s`), `glide.left` at the left edge shows it with the ring, and `glide.right`
  hides it again.
- From the bottom-right terminal of the first space, `glide.down` makes the second space shown with `zone` `tabs`;
  `glide.up` goes back to the first space with `zone` `panes`.
- `cmd+shift+c` in a shell copies `<home> · zsh`; in the tab bar `<home> · 1`; on the first space
  `<home> · alpha · 1` (read with `pbpaste`, UTF-8).
- `cmd+shift+s` hides the sidebar in a `herdr-app shot`, and again shows it.
- Close a terminal in a split, then `cmd+shift+t`: a new terminal appears in that tab, in the closed one's folder.
- With a `copy` hook that prints `HOOK …`, the clipboard holds the hook's text; with a `reopen` hook that prints
  `{"argv": ["sh", "-c", "echo reopened-by-hook; exec zsh -l"]}`, the new terminal shows `reopened-by-hook`.
