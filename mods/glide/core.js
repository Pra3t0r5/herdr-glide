export const DEFAULT_MODS = {
  sidebar: ["spaces", "agents", "sheet-side"],
  tabs: ["tabs", "sheet-tabs", "terminals-bar"],
};

export const DIRECTIONS = ["left", "right", "up", "down"];

export const OPPOSITE = { left: "right", right: "left", up: "down", down: "up" };

export function mergeMods(config) {
  const extra = config && typeof config === "object" ? config : {};
  const list = (key) => [...DEFAULT_MODS[key], ...(Array.isArray(extra[key]) ? extra[key].filter((m) => typeof m === "string") : [])];
  return { sidebar: list("sidebar"), tabs: list("tabs") };
}

const named = (name, list) => {
  if (typeof name !== "string") return false;
  const bare = name.startsWith("glide-") ? name.slice(6) : name;
  return list.some((m) => bare === m || bare.startsWith(`${m}-`));
};

const modOf = (node) => (node && typeof node.content === "object" && node.content ? node.content.mod : undefined);

const isTabBlock = (node) => Boolean(node && typeof node.content === "object" && node.content && "tab" in node.content);

function shownChildren(node) {
  const children = Array.isArray(node.children) ? node.children.filter((c) => c && c.hidden !== true) : [];
  if (node.type !== "stack") return children;
  const active = children.find((c) => c.id === node.active);
  return active ? [active] : children.slice(0, 1);
}

function shownPaths(tree) {
  const out = [];
  const walk = (node, path) => {
    if (!node || typeof node !== "object" || node.hidden === true) return;
    const here = [...path, node];
    out.push(here);
    for (const child of shownChildren(node)) walk(child, here);
  };
  walk(tree, []);
  return out;
}

function sideOf(path, main, axis) {
  let i = 0;
  while (i < path.length && i < main.length && path[i] === main[i]) i++;
  if (i === 0 || i >= path.length || i >= main.length) return null;
  const parent = path[i - 1];
  if (parent.type !== axis) return null;
  const kids = parent.children;
  return kids.indexOf(path[i]) < kids.indexOf(main[i]) ? "before" : "after";
}

export function findRegions(tree, mods = DEFAULT_MODS) {
  const paths = shownPaths(tree);
  const main = paths.find((p) => isTabBlock(p[p.length - 1]));
  if (!main) return { sidebar: null, tabs: null };
  const find = (list, axis, before, after) => {
    for (const p of paths) {
      if (!named(modOf(p[p.length - 1]), list)) continue;
      const side = sideOf(p, main, axis);
      if (side) return side === "before" ? before : after;
    }
    return null;
  };
  return {
    sidebar: find(mods.sidebar, "row", "left", "right"),
    tabs: find(mods.tabs, "column", "top", "bottom"),
  };
}

export function edgeTarget(direction, regions) {
  if (regions.sidebar && direction === regions.sidebar) return "sidebar";
  if (regions.tabs === "top" && direction === "up") return "tabs";
  if (regions.tabs === "bottom" && direction === "down") return "tabs";
  return null;
}

export function sidebarMove(cursor, direction, { side, spaceCount, agentCount }) {
  if (direction === OPPOSITE[side]) return { exit: true };
  if (direction === "down") {
    if (cursor.list === "spaces" && cursor.index + 1 < spaceCount) return { cursor: { list: "spaces", index: cursor.index + 1 } };
    if (cursor.list === "spaces" && agentCount > 0) return { cursor: { list: "agents", index: 0 } };
    if (cursor.list === "agents" && cursor.index + 1 < agentCount) return { cursor: { list: "agents", index: cursor.index + 1 } };
  }
  if (direction === "up") {
    if (cursor.list === "agents" && cursor.index > 0) return { cursor: { list: "agents", index: cursor.index - 1 } };
    if (cursor.list === "agents" && spaceCount > 0) return { cursor: { list: "spaces", index: spaceCount - 1 } };
    if (cursor.list === "spaces" && cursor.index > 0) return { cursor: { list: "spaces", index: cursor.index - 1 } };
  }
  return { stay: true };
}

export function tabsMove(index, direction, { side, tabCount, sidebar }) {
  if (direction === (side === "top" ? "down" : "up")) return { exit: true };
  if (direction === "left") {
    if (index > 0) return { index: index - 1 };
    if (sidebar === "left") return { enter: "sidebar" };
  }
  if (direction === "right") {
    if (index + 1 < tabCount) return { index: index + 1 };
    if (sidebar === "right") return { enter: "sidebar" };
  }
  return { stay: true };
}

export function landing(from, regions) {
  if (from === "tabs") return [regions.tabs === "bottom" ? "down" : "up", "left"];
  return [regions.sidebar === "right" ? "right" : "left", "up"];
}

export function hint(zone, regions) {
  const arrow = { left: "←", right: "→", up: "↑", down: "↓" };
  if (zone === "sidebar") return `↑↓ move · ${arrow[OPPOSITE[regions.sidebar]]} back · esc`;
  return `←→ move · ${regions.tabs === "bottom" ? "↑" : "↓"} back · esc`;
}

export function keyDirection(event) {
  const m = event && event.modifiers ? event.modifiers : {};
  const plain = !m.control && !m.alt && !m.platform && !m.shift;
  const key = event && typeof event.key === "string" ? event.key.toLowerCase() : "";
  if (plain && DIRECTIONS.includes(key)) return key;
  if (plain && (key === "escape" || key === "enter")) return "back";
  return null;
}

const pxOf = (node) => (node && node.size && typeof node.size.px === "number" ? node.size.px : null);

export const RAIL_PX = 160;

export function unfoldWidth(remembered, fallback = 268) {
  return typeof remembered === "number" && remembered >= RAIL_PX ? remembered : fallback;
}

function allPaths(tree) {
  const out = [];
  const walk = (node, path) => {
    if (!node || typeof node !== "object") return;
    const here = [...path, node];
    out.push(here);
    for (const child of Array.isArray(node.children) ? node.children : []) walk(child, here);
  };
  walk(tree, []);
  return out;
}

export function sidebarNode(tree, mods = DEFAULT_MODS) {
  const paths = allPaths(tree);
  const main = paths.find((p) => isTabBlock(p[p.length - 1]));
  if (!main) return null;
  for (const p of paths) {
    if (!named(modOf(p[p.length - 1]), mods.sidebar)) continue;
    let i = 0;
    while (i < p.length && i < main.length && p[i] === main[i]) i++;
    if (i === 0 || i >= p.length || p[i - 1].type !== "row") continue;
    const node = p[i];
    const kids = p[i - 1].children;
    const side = kids.indexOf(node) < kids.indexOf(main[i]) ? "left" : "right";
    if (typeof node.id === "string" && node.id) return { id: node.id, hidden: node.hidden === true, side, px: pxOf(node) };
  }
  return null;
}

const clean = (value) => (typeof value === "string" ? value.trim() : "");

export function copyText(context) {
  const join = (...parts) => parts.map(clean).filter(Boolean).join(" · ");
  if (context.kind === "space") return join(context.folder, context.space, context.tab);
  if (context.kind === "tab") return join(context.cwd, context.tab);
  return join(context.cwd, context.name);
}

export function closedTerminals(before, after) {
  const alive = new Set(after.map((t) => t.terminal));
  return before.filter((t) => !alive.has(t.terminal));
}

export function remember(stack, closed, limit = 20) {
  return [...stack, ...closed].slice(-limit);
}

export function reopenPlace(entry, { spaceIds, tabIds }) {
  if (entry.tab && tabIds.includes(entry.tab)) return { place: "split", tab: entry.tab };
  if (entry.space && spaceIds.includes(entry.space)) return { place: "tab", space: entry.space };
  return { place: "space" };
}

export function parseHookOutput(stdout) {
  const text = typeof stdout === "string" ? stdout.trim() : "";
  if (!text) return null;
  if (text.startsWith("{")) {
    try {
      const value = JSON.parse(text);
      return value && typeof value === "object" ? value : null;
    } catch {
      return null;
    }
  }
  return { text };
}

export function spaceJump(zone, direction, regions) {
  if (zone === "tabs") {
    if (regions.tabs === "top" && direction === "up") return { step: -1, land: "bottom" };
    if (regions.tabs === "bottom" && direction === "down") return { step: 1, land: "top" };
    return null;
  }
  if (regions.tabs === "top") return direction === "down" ? { step: 1, land: "tabs" } : null;
  if (regions.tabs === "bottom") return direction === "up" ? { step: -1, land: "tabs" } : null;
  if (direction === "down") return { step: 1, land: "top" };
  if (direction === "up") return { step: -1, land: "bottom" };
  return null;
}

export function nextSpace(index, step, count) {
  const next = index + step;
  return next >= 0 && next < count ? next : null;
}


export function regionSizes(tree, mods = DEFAULT_MODS) {
  const paths = allPaths(tree);
  const side = sidebarNode(tree, mods);
  const sideNode = side ? paths.map((p) => p[p.length - 1]).find((n) => n.id === side.id) : null;
  const bar = paths.map((p) => p[p.length - 1]).find((n) => named(modOf(n), mods.tabs));
  return { sidebar: pxOf(sideNode), tabs: pxOf(bar) };
}

export function regionBox(zone, regions, sizes, win) {
  if (!win || !(win.width > 0) || !(win.height > 0)) return null;
  if (zone === "sidebar") {
    if (!regions.sidebar || !sizes.sidebar) return null;
    const w = sizes.sidebar;
    return { x: regions.sidebar === "left" ? 0 : win.width - w, y: 0, w, h: win.height };
  }
  if (zone === "tabs") {
    if (!regions.tabs || !sizes.tabs) return null;
    const left = regions.sidebar === "left" && sizes.sidebar ? sizes.sidebar : 0;
    const right = regions.sidebar === "right" && sizes.sidebar ? sizes.sidebar : 0;
    const h = sizes.tabs;
    return { x: left, y: regions.tabs === "top" ? 0 : win.height - h, w: win.width - left - right, h };
  }
  return null;
}

export const SIDE_CLAMP = 48;

export function ringEdges(box, thickness = 2, win = null) {
  const t = thickness;
  const nearSide = (e) => win && e.w <= t && (e.x + e.w / 2 < SIDE_CLAMP || e.x + e.w / 2 > win.width - SIDE_CLAMP);
  return [
    { x: box.x, y: box.y, w: box.w, h: t },
    { x: box.x, y: box.y + box.h - t, w: box.w, h: t },
    { x: box.x, y: box.y + t, w: t, h: box.h - 2 * t },
    { x: box.x + box.w - t, y: box.y + t, w: t, h: box.h - 2 * t },
  ].filter((e) => !nearSide(e));
}

export function chipSpot(zone, box, chip = { w: 300, h: 28 }) {
  if (zone === "sidebar") return { x: box.x + 8, y: box.y + box.h - chip.h - 10 };
  return { x: box.x + 8, y: box.y + box.h + 6 };
}

export function glows(tree, zone, mods = DEFAULT_MODS) {
  const list = zone === "sidebar" ? mods.sidebar : zone === "tabs" ? mods.tabs : [];
  return allPaths(tree).some((p) => {
    const name = modOf(p[p.length - 1]);
    return typeof name === "string" && name.startsWith("glide-") && name !== "glide-badge" && named(name, list);
  });
}

export const GLOW_STYLES = ["outline", "soft", "bar", "breathe", "halo"];

export function glowStyle(value) {
  return GLOW_STYLES.includes(value) ? value : "bar";
}
