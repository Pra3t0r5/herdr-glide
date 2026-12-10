# Glide

A [Herdr](https://herdr.dev) mod: one chord moves the keyboard anywhere in the window, with no mode to switch.

`cmd+option+arrows` moves between terminals, as it does in Herdr already. At the edge of the terminals it keeps
going:

- **left** from the leftmost terminal puts the keyboard in the **sidebar**: `↑` `↓` step through the spaces and
  then the agents, and `→` comes back;
- **up** from the top terminal puts it in the **tab bar**: `←` `→` step through the tabs, `↓` comes back to the
  top-left terminal, and `←` from the first tab goes on to the sidebar.

Plain arrows, `esc` and `enter` work too while the sidebar or the tab bar has the keyboard. A small pill at the
bottom left says where the keyboard is and how to get back.

![Glide in the sidebar](preview.png)

It reads your layout, so a sidebar on the right or a tab bar at the bottom works the same way, mirrored.

## Install

Ask the agent in your Herdr window: *"add the mod at github.com/Pra3t0r5/herdr-glide"*. It follows
[RECIPE.md](RECIPE.md).

Or run the installer (needs `git` and Node 20 or newer, and Herdr opened once):

```sh
curl -fsSL https://raw.githubusercontent.com/Pra3t0r5/herdr-glide/main/install.sh | sh
```

It clones this repo to `~/.local/share/herdr-glide` and runs `scripts/install.mjs`, which:

1. copies `mods/glide` and `mods/glide-badge` into `~/.config/herdr-app/mods/`;
2. binds `cmd-alt-left/right/up/down` to Glide in `keys.json`, where they were `pane.go`. A chord you bound to
   something else stays yours; `--force` takes it;
3. adds Glide's 0 px block to each of your own layouts. Herdr's shipped layouts (`main`, `terminals`, `win98`) are
   replaced on every start, so clone one first (`layout.clone`) and run the installer again;
4. runs `herdr-app check` on both mods.

Run the same line again to update. `--dry-run` shows what it would change, and `--uninstall` undoes all of it
(the chords go back to `pane.go`).

Editing `keys.json` makes it yours in Herdr's eyes: later Herdr releases stop adding their new default keys to it.

## Settings

Optional `~/.config/herdr-app/glide.json`:

```json
{ "sidebar": ["my-rail"], "tabs": ["my-strip"], "hints": false }
```

- `sidebar`, `tabs`: list mods of your own that Glide should treat as the sidebar or the tab bar. Herdr's `spaces`,
  `agents`, `sheet-side`, `tabs`, `sheet-tabs` and `terminals-bar`, and their clones, are known already.
- `hints: false` hides the pill.

Run `glide.reload` from the command palette after editing it.

Glide publishes where the keyboard is in Herdr's shared state, `shared("glide")`:
`{ zone: "panes" | "sidebar" | "tabs", cursor, holdsKeyboard }`. Another mod can read it to draw its own indicator.

## Development

```sh
npm test                                   # the pure navigation rules and the installer
herdr-app check mods/glide && herdr-app check mods/glide-badge
```

`mods/glide/core.js` holds every rule as a pure function; `main.js` only reads Herdr and runs commands.

## Prior art

- [Edge Nav](https://github.com/sebcbi1/herdr-app-edge-nav) crosses pane edges into the next tab or space. Glide
  takes its way of telling an edge apart from a move.
- [Whistle](https://github.com/Tuuxic/herdr-whistle) is a vim-like mode that moves between the window's lists.
  Glide is the same idea with no mode: the chord you already use for terminals simply doesn't stop at the edge.

## License

MIT
