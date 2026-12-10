import { View, div } from "gpui-kit";
import { nextCommand, focused, run, panes, spaces, agents, terminals, layout, readTextFile, appHome, checking, setShared, openOverlay, closeOverlay, exec, notify, window } from "herdr";
import { DIRECTIONS, mergeMods, findRegions, edgeTarget, sidebarMove, tabsMove, landing, hint, keyDirection, DEFAULT_MODS, sidebarNode, copyText, closedTerminals, remember, reopenPlace, parseHookOutput } from "./core.js";

const SETTLE_MS = 150;
const GRACE_MS = 400;
const MAX_WALK = 64;

const focusedPane = () => focused()?.pane ?? null;

const activeSpace = () => spaces().find((s) => s.active) ?? null;

const HOOK_MS = 5000;

const CLIPBOARD = {
  macos: 'printf %s "$1" | LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8 pbcopy',
  linux: 'printf %s "$1" | { wl-copy 2>/dev/null || xclip -selection clipboard 2>/dev/null || xsel --clipboard --input; }',
  windows: 'printf %s "$1" | clip.exe',
};

const terminalName = (t) => t.name ?? (t.title && t.title !== t.terminal ? t.title : null) ?? t.programName ?? t.program;

const hookCommand = (value) =>
  value && Array.isArray(value.command) && value.command.length && value.command.every((p) => typeof p === "string") ? value.command : null;

function liveTerminals() {
  const spaceOf = new Map();
  for (const s of spaces()) for (const t of s.tabs) spaceOf.set(t.id, s);
  const meta = new Map(terminals().filter((t) => t.state !== "finished").map((t) => [t.address, t]));
  return panes()
    .filter((p) => p.terminal && meta.has(p.terminal))
    .map((p) => {
      const t = meta.get(p.terminal);
      const space = spaceOf.get(p.tab);
      return {
        terminal: p.terminal,
        pane: p.pane,
        tab: p.tab,
        space: space?.id ?? null,
        machine: space?.machine ?? null,
        cwd: p.cwd ?? t.cwd ?? null,
        name: p.name ?? null,
        title: p.title ?? t.title ?? null,
        program: p.program?.key ?? null,
        programName: p.program?.name ?? null,
        agent: p.app ?? null,
        labels: t.labels ?? {},
      };
    });
}

const shownTabs = () => (activeSpace()?.tabs ?? []).filter((t) => !t.settled || t.active);

async function settle(read, before, cx) {
  const until = Date.now() + SETTLE_MS;
  while (read() === before && Date.now() < until) await cx.sleep(4);
  return read() !== before;
}

async function go(direction, cx) {
  const before = focusedPane();
  run("pane.go", { direction });
  return settle(focusedPane, before, cx);
}

async function walkToEdge(direction, cx) {
  for (let i = 0; i < MAX_WALK && (await go(direction, cx)); i++);
}

export default class Glide extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.zone = "panes";
    this.cursor = null;
    this.home = null;
    this.graceUntil = 0;
    this.config = { mods: DEFAULT_MODS, hints: true, copy: null, reopen: null };
    this.closed = [];
    if (checking()) return;
    this.seen = liveTerminals();
    const generation = (globalThis.__glideGeneration = (globalThis.__glideGeneration ?? 0) + 1);
    cx.spawn(async () => {
      await this.loadConfig();
    });
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (globalThis.__glideGeneration !== generation) {
          run(`glide.${command}`);
          return;
        }
        try {
          await this.command(command, cx);
        } catch (error) {
          console.log(`[glide] ${command} failed: ${error}`);
        }
        this.publish();
        cx.notify();
      }
    });
    cx.timer.every(1000, () => {
      const now = liveTerminals();
      const gone = closedTerminals(this.seen, now);
      if (gone.length) this.closed = remember(this.closed, gone);
      this.seen = now;
    });
    cx.timer.every(200, (cx) => {
      if (this.zone === "panes" || Date.now() < this.graceUntil || this.handle.is_focused()) return;
      this.zone = "panes";
      this.cursor = null;
      this.home = null;
      this.hide();
      this.publish();
      cx.notify();
    });
  }

  async loadConfig() {
    try {
      const text = await readTextFile(`${appHome()}/glide.json`);
      const parsed = text ? JSON.parse(text) : {};
      this.config = { mods: mergeMods(parsed), hints: parsed.hints !== false, copy: hookCommand(parsed.copy), reopen: hookCommand(parsed.reopen) };
    } catch {
      this.config = { mods: DEFAULT_MODS, hints: true, copy: null, reopen: null };
    }
  }

  publish() {
    const state = { zone: this.zone, cursor: this.cursor, holdsKeyboard: this.handle.is_focused() };
    const text = JSON.stringify(state);
    if (text === this.published) return;
    this.published = text;
    setShared("glide", state);
  }

  regions() {
    return findRegions(layout(), this.config.mods);
  }

  grab() {
    this.graceUntil = Date.now() + GRACE_MS;
    this.handle.focus();
  }

  announce(zone, regions) {
    this.hide();
    if (!this.config.hints) return;
    const height = this.size && this.size.height > 0 ? this.size.height : null;
    this.badgeId = openOverlay({
      mod: "glide-badge",
      props: { badge: { title: zone === "sidebar" ? "Sidebar" : "Tabs", hint: hint(zone, regions) } },
      kind: "window",
      frame: "none",
      width: 360,
      height: 34,
      ...(height ? { at: { x: 12, y: height - 68 } } : {}),
    });
    this.grab();
  }

  hide() {
    if (!this.badgeId) return;
    closeOverlay(this.badgeId);
    this.badgeId = null;
  }

  async command(command, cx) {
    if (command === "reload") return this.loadConfig();
    if (command === "back") return this.zone === "panes" ? undefined : this.leave(this.zone, cx);
    if (command === "copy") return this.copy();
    if (command === "reopen") return this.reopen(cx);
    if (command === "sidebar") return this.toggleSidebar(cx);
    if (!DIRECTIONS.includes(command)) return;
    if (this.zone === "sidebar") return this.inSidebar(command, cx);
    if (this.zone === "tabs") return this.inTabs(command, cx);
    return this.inPanes(command, cx);
  }

  async hook(command, context) {
    if (!command) return null;
    try {
      const result = await exec(command[0], [...command.slice(1), JSON.stringify(context)], { timeout: HOOK_MS });
      return result.code === 0 ? parseHookOutput(result.stdout) : null;
    } catch (error) {
      console.log(`[glide] hook failed: ${error}`);
      return null;
    }
  }

  say(title, body, level = "info") {
    notify({ title, body, level, timeout: 2000 });
  }

  copyContext() {
    if (this.zone === "sidebar" && this.cursor?.list === "spaces") {
      const space = spaces()[this.cursor.index];
      if (space) {
        const tab = space.tabs.find((t) => t.active);
        return { kind: "space", folder: space.folder, space: space.name, tab: tab?.name ?? null, spaceId: space.id, machine: space.machine };
      }
    }
    const live = liveTerminals();
    if (this.zone === "tabs") {
      const tab = shownTabs().find((t) => t.active);
      const inTab = live.filter((t) => t.tab === tab?.id);
      const pane = panes().find((p) => p.tab === tab?.id && p.focused);
      const lead = inTab.find((t) => t.pane === pane?.pane) ?? inTab[0];
      return { kind: "tab", cwd: lead?.cwd ?? activeSpace()?.folder ?? null, tab: tab?.name ?? null, tabId: tab?.id ?? null };
    }
    const f = focused();
    const here = live.find((t) => t.terminal === f?.terminal) ?? live.find((t) => t.pane === f?.pane);
    if (here) return { kind: "terminal", ...here, name: terminalName(here) };
    const space = activeSpace();
    return { kind: "space", folder: space?.folder ?? null, space: space?.name ?? null, tab: shownTabs().find((t) => t.active)?.name ?? null };
  }

  async copy() {
    const context = this.copyContext();
    const custom = await this.hook(this.config.copy, context);
    const text = custom?.text ?? copyText(context);
    if (!text) return this.say("Glide", "Nothing to copy here", "warning");
    const platform = window()?.platform ?? "macos";
    try {
      const result = await exec("sh", ["-c", CLIPBOARD[platform] ?? CLIPBOARD.macos, "glide", text]);
      if (result.code !== 0) throw new Error(result.stderr.trim() || `exit ${result.code}`);
      this.say("Copied", text, "success");
    } catch (error) {
      this.say("Glide could not copy", String(error?.message ?? error), "error");
    }
  }

  async reopen(cx) {
    const entry = this.closed.pop();
    if (!entry) return this.say("Glide", "No closed terminal to reopen", "warning");
    const custom = (await this.hook(this.config.reopen, entry)) ?? {};
    const argv = Array.isArray(custom.argv) && custom.argv.every((a) => typeof a === "string") ? custom.argv : null;
    const folder = typeof custom.folder === "string" ? custom.folder : entry.cwd;
    const all = spaces();
    const where = reopenPlace(entry, { spaceIds: all.map((s) => s.id), tabIds: all.flatMap((s) => s.tabs.map((t) => t.id)) });
    const launch = { ...(argv ? { argv } : {}), ...(folder ? { folder } : {}) };
    if (this.zone !== "panes") await this.leave(this.zone, cx);
    if (where.place === "split") {
      const before = focused()?.tab;
      run("tab.select", { id: where.tab });
      await settle(() => focused()?.tab, before === where.tab ? null : before, cx);
      run("terminal.open", { ...launch, place: "right" });
    } else if (where.place === "tab") {
      run("tab.new", { ...launch, space: where.space });
    } else {
      run("space.new", { ...launch, ...(entry.machine ? { machine: entry.machine } : {}) });
    }
    this.say("Reopened", [folder, terminalName(entry)].filter(Boolean).join(" · "), "success");
  }

  async toggleSidebar(cx) {
    const node = sidebarNode(layout(), this.config.mods);
    if (!node) return this.say("Glide", "This layout has no sidebar Glide knows", "warning");
    if (!node.hidden && this.zone === "sidebar") await this.leave("sidebar", cx);
    run("layout.toggle", { id: node.id });
  }

  async inPanes(direction, cx) {
    if (await go(direction, cx)) return;
    const regions = this.regions();
    const target = edgeTarget(direction, regions);
    if (!target) return;
    this.home = focusedPane();
    if (target === "sidebar") this.enterSidebar(regions);
    else this.enterTabs(regions);
  }

  enterSidebar(regions) {
    const index = Math.max(0, spaces().findIndex((s) => s.active));
    this.zone = "sidebar";
    this.cursor = { list: "spaces", index };
    this.grab();
    this.announce("sidebar", regions);
  }

  enterTabs(regions) {
    this.zone = "tabs";
    this.cursor = null;
    this.grab();
    this.announce("tabs", regions);
  }

  async inSidebar(direction, cx) {
    const regions = this.regions();
    if (!regions.sidebar) return this.leave("sidebar", cx);
    const all = spaces();
    const step = sidebarMove(this.cursor, direction, { side: regions.sidebar, spaceCount: all.length, agentCount: agents().length });
    if (step.exit) return this.leave("sidebar", cx);
    if (!step.cursor) return;
    this.cursor = step.cursor;
    if (step.cursor.list === "spaces") {
      const target = all[step.cursor.index];
      if (target) run("space.select", { id: target.id });
    } else {
      run("agent.select", { index: step.cursor.index + 1 });
    }
    this.graceUntil = Date.now() + GRACE_MS;
    await cx.sleep(60);
    this.grab();
  }

  async inTabs(direction, cx) {
    const regions = this.regions();
    if (!regions.tabs) return this.leave("tabs", cx);
    const tabs = shownTabs();
    const index = Math.max(0, tabs.findIndex((t) => t.active));
    const step = tabsMove(index, direction, { side: regions.tabs, tabCount: tabs.length, sidebar: regions.sidebar });
    if (step.exit) return this.leave("tabs", cx);
    if (step.enter === "sidebar") return this.enterSidebar(regions);
    if (step.index === undefined) return;
    run("tab.select", { id: tabs[step.index].id });
    this.graceUntil = Date.now() + GRACE_MS;
    await cx.sleep(60);
    this.grab();
  }

  async leave(from, cx) {
    const regions = this.regions();
    const home = from === "sidebar" ? this.home : null;
    this.hide();
    this.zone = "panes";
    this.cursor = null;
    this.home = null;
    const tab = focused()?.tab;
    const inTab = panes().filter((p) => p.tab === tab);
    const back = home && inTab.find((p) => p.pane === home);
    const start = back ?? inTab.find((p) => p.focused) ?? inTab[0];
    if (!start) return;
    run("pane.focus", { pane: start.pane });
    await settle(() => this.handle.is_focused(), true, cx);
    if (back) return;
    for (const direction of landing(from, regions)) await walkToEdge(direction, cx);
  }

  render(_cx) {
    const onKey = (event, cx) => {
      if (this.zone === "panes") return;
      const direction = keyDirection(event);
      if (!direction) return;
      cx.stop_propagation();
      run(`glide.${direction}`);
    };
    return div()
      .id("glide-anchor")
      .track_focus(this.handle)
      .size_full()
      .on_key_down(onKey)
      .on_size_change((size) => {
        this.size = size;
      });
  }
}
