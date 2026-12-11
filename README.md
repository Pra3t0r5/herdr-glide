# <img src="assets/icon.svg" width="44" align="top" alt=""> Glide

A [Herdr](https://herdr.dev) mod: one chord moves the keyboard anywhere in the window, with no mode to switch. Plus three chords to reopen a closed terminal, toggle the sidebar and copy where you are.

`cmd+option+arrows` moves between terminals, as it does in Herdr already. At the edge of the terminals it keeps
going:

- **left** from the leftmost terminal puts the keyboard in the **sidebar**: `↑` `↓` step through the spaces and
  then the agents, and `→` comes back;
- **up** from the top terminal puts it in the **tab bar**: `←` `→` step through the tabs, `↓` comes back to the
  top-left terminal, and `←` from the first tab goes on to the sidebar.

- **down** from the bottom terminal goes on to the **next space**, into its tab bar, and **up** from a tab bar goes
  back to the **previous space**'s bottom terminal: the spaces stack into one continuous canvas;
- a **collapsed sidebar** (folded to a rail, or hidden) opens while you are in it and folds away again when you leave.

Plain arrows, `esc` and `enter` work too while the sidebar or the tab bar has the keyboard. A ring in your theme's
accent color, pulsing softly, outlines the part of the window that has the keyboard, with a small label of the keys;
with `--integrate`, a glow on the item you picked takes its place.

![Glide: cmd+option+arrows past the edge, the sidebar, the tab bar, and the three extra chords](assets/teaser.webp)

[Watch it as MP4](assets/teaser.mp4) · 21 s.

It reads your layout, so a sidebar on the right or a tab bar at the bottom works the same way, mirrored.

## A glow on what you pick (optional)

Run the installer with `--integrate` and the space, agent or tab you land on gets a mark in your theme's accent color,
only while Glide has the keyboard there: by default a thin bar on the left of the row and an underline under the tab,
over a faint tint. The ring and its label then stand aside. `"glow"` in `glide.json` picks another style:
`soft` (a faint outline), `breathe` (a tint that pulses), `halo` (rings fading outward; clipped at the bottom of a tab),
or `outline` (a solid outline). `glide.glow:<style>` switches it live.

Herdr doesn't tell a mod where another mod draws its rows, so the lists draw the glow themselves: `--integrate` makes
copies of Herdr's own lists (`glide-sheet-side`, `glide-sheet-tabs`, `glide-spaces`, `glide-agents`, `glide-tabs`) from
the ones your Herdr has, with the glow added where each one paints its selected row, and points your own layouts at
them. A list your Herdr draws another way is left as is (the ring stays for it). After updating Herdr, run the
installer again so the copies follow; `--uninstall` points your layouts back at Herdr's lists and removes the copies.

## Three more chords

| chord | what it does |
|---|---|
| `cmd+shift+t` | reopens the last terminal you closed, in its folder: beside its old neighbours when its tab is still there, else as a new tab of its space, else as a new space. Glide remembers the last 20. A closed terminal's process is gone, so it comes back as a fresh shell unless a `reopen` hook says what to run |
| `cmd+shift+s` | shows or hides the sidebar, whatever the layout calls it |
| `cmd+shift+c` | copies where the keyboard is: `folder · terminal` in a terminal, `folder · tab` in the tab bar, `folder · space · tab` on a space in the sidebar |

The installer binds them only where the chord is free.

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
{
  "sidebar": ["my-rail"],
  "tabs": ["my-strip"],
  "hints": false,
  "copy": { "command": ["/path/to/my-copy-hook"] },
  "reopen": { "command": ["/path/to/my-reopen-hook"] }
}
```

- `sidebar`, `tabs`: list mods of your own that Glide should treat as the sidebar or the tab bar. Herdr's `spaces`,
  `agents`, `sheet-side`, `tabs`, `sheet-tabs` and `terminals-bar`, and their clones, are known already.
- `hints: false` hides the ring and its label.
- `copy`, `reopen`: hooks. Glide runs the command with one more argument, a JSON object describing what it is about
  to copy or reopen (`kind`, `cwd`, `terminal`, `name`, `title`, `program`, `programName`, `agent`, `labels`, `tab`,
  `space`, …), and waits up to 5 s. A `copy` hook prints the text to copy. A `reopen` hook prints
  `{"argv": [...], "folder": "..."}` to say what to run. Empty output, a non-zero exit or a timeout falls back to
  Glide's own behaviour. Example: copy the conversation name of a coding agent, or resume it on reopen.

Run «Glide: reload settings» from the command palette after editing it.

Glide publishes where the keyboard is in Herdr's shared state, `shared("glide")`:
`{ zone: "panes" | "sidebar" | "tabs", cursor, holdsKeyboard }`. Another mod can read it to draw its own indicator.

## When the chords stop working

Herdr delivers `glide.*` only to a copy of the mod in the layout on screen. If `cmd+option+arrows` and the other chords
suddenly do nothing, the shown layout most likely lost Glide's 0 px block: another tool rewrote the layout file (a
mod installer that copies its own template over it, for example). Check with
`grep -c '"mod": "glide"' ~/.config/herdr-app/layouts/<layout>.json`, and run the installer again: it adds the block
back and changes nothing else.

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
