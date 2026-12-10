# Glide

One chord moves the keyboard anywhere in the window. `cmd+option+arrows` moves between terminals as usual. At the
edge of the terminals it keeps going: left from the leftmost terminal puts the keyboard in the sidebar, and up from
the top terminal puts it in the tab bar. In the sidebar, up and down step through the spaces and then the agents.
In the tab bar, left and right step through the tabs. The opposite arrow, `esc` or `enter` gives the keyboard back
to a terminal. There is no mode to switch on or off: where focus can't go any further, it glides into the next part
of the window.

![Glide](preview.png)

## What you see

- Nothing while the keyboard is in a terminal. The mod's copy is a 0 px block in the layout.
- In the sidebar or the tab bar, a pill floats at the bottom left, 12 px from the edge and 68 px above the bottom
  of the window. It is 360 × 34 px, fully rounded, with the theme's `popover` fill, a 1 px `accent` border and a
  7 px `accent` dot. Its text is 12 px: `Glide · Sidebar` (semibold, `foreground`), then
  `↑↓ spaces and agents · → back · esc` (`muted`, truncated). In the tab bar it reads `Glide · Tabs` and
  `←→ tabs · ↓ back · esc`. The arrow that leads back follows where the sidebar or the bar sits.
- The terminal's cursor turns hollow while the sidebar or the tab bar has the keyboard.
- Each step shows what it lands on right away. The sidebar's selected space or agent changes, the tab bar's active
  tab changes, and the terminals behind follow.

## How it behaves

- **In a terminal:** `cmd+option+<arrow>` runs `pane.go` toward that side. When focus doesn't move, the terminal
  is at the edge:
  - toward the side the sidebar sits on (left in Herdr's layouts), the sidebar takes the keyboard. The cursor
    starts on the shown space;
  - toward the tab bar (up when it is on top), the tab bar takes the keyboard;
  - any other edge does nothing.
- **In the sidebar:** down steps to the next space; after the last space it steps to the first agent, then down
  the agents, and stops at the last one. Up walks back the same way and stops at the first space. Each step shows
  what it lands on: `space.select`, or `agent.select` in the agents list's own order. Toward the terminals (or
  `esc` / `enter`) leaves. Away from the terminals does nothing.
- **In the tab bar:** left and right step through the shown space's tabs (settled tabs are skipped unless shown)
  and stop at the ends. Left from the first tab goes to the sidebar when the sidebar is on the left; right from the
  last tab, when it is on the right. Toward the terminals (or `esc` / `enter`) leaves; away does nothing.
- **Leaving the sidebar** returns to the terminal you came from when it is still in the shown tab. Otherwise, and
  always when leaving the tab bar, the keyboard lands in the terminal closest to where you leave: top-left from a
  top tab bar, the topmost terminal on the sidebar's side from the sidebar.
- Plain arrows, `esc` and `enter` work too while the sidebar or the tab bar has the keyboard. Other keys pass on.
- A click anywhere else gives up the region: the pill closes and the next chord starts from the focused terminal.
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
    adds list mods of your own and hides the pill. `glide.reload` reads it again.
- `mods/glide-badge/main.js`: the pill, opened with
  `openOverlay({ mod: "glide-badge", kind: "window", frame: "none", width: 360, height: 34, at })` and closed with
  `closeOverlay(id)` on leaving. It reads its text from `props().badge`.
- `keys.json`: `global` `cmd-alt-left/right/up/down` → `glide.left/right/up/down`, in place of Herdr's
  `pane.go:<direction>`.
- No network, no programs, no files outside its folder but the optional `glide.json`.

## Watch out

- **Focus is asynchronous.** `focused().pane` doesn't change right after `run("pane.go")`. Poll it every 4 ms for
  up to 150 ms before calling a terminal an edge (Edge Nav found this first).
- **The pill must be another mod.** Opened as a window of `glide` itself, the window becomes a shown copy, and
  `glide.<command>` reaches it and not the anchor: moves get lost.
- **Overlay props arrive through `props()`**, not through `init`'s first argument. Read them in `render`.
- **A window sizes to its first layout.** Without `width` and `height` the pill is cut to `Glide ·`.
- **`agent.select` focuses the agent's terminal.** Take the keyboard back after each step (`cx.sleep(60)`, then
  `handle.focus()`), and keep the grace window so the focus check doesn't end the region.
- **Hot reload doesn't end a waiting `nextCommand()` loop.** Bump `globalThis.__glideGeneration` in `init`; a stale
  loop sends its command on with `run("glide." + command)` and returns.
- Commands reach only a copy in the shown layout. Herdr's own layouts (`main`, `terminals`, `win98`) are replaced
  on start: clone one (`layout.clone`) and add the block to the clone.
- Don't create `keys.json`. A file with only these four chords would replace all of Herdr's default keys. Merge
  into the one Herdr writes on first start.
- Editing `keys.json` makes the file yours: later Herdr releases stop adding their new default keys to it.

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
- While a region holds the keyboard, `herdr-app status` lists the overlay `glide-badge`; after leaving, none.
