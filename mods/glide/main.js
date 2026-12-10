import { View, div } from "gpui-kit";
import { nextCommand, focused, run, panes, spaces, agents, layout, readTextFile, appHome, checking, setShared, openOverlay, closeOverlay } from "herdr";
import { DIRECTIONS, mergeMods, findRegions, edgeTarget, sidebarMove, tabsMove, landing, hint, keyDirection, DEFAULT_MODS } from "./core.js";

const SETTLE_MS = 150;
const GRACE_MS = 400;
const MAX_WALK = 64;

const focusedPane = () => focused()?.pane ?? null;

const activeSpace = () => spaces().find((s) => s.active) ?? null;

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
    this.config = { mods: DEFAULT_MODS, hints: true };
    if (checking()) return;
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
      this.config = { mods: mergeMods(parsed), hints: parsed.hints !== false };
    } catch {
      this.config = { mods: DEFAULT_MODS, hints: true };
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
    if (!DIRECTIONS.includes(command)) return;
    if (this.zone === "sidebar") return this.inSidebar(command, cx);
    if (this.zone === "tabs") return this.inTabs(command, cx);
    return this.inPanes(command, cx);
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
