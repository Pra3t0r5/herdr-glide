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

const named = (name, list) => typeof name === "string" && list.some((m) => name === m || name.startsWith(`${m}-`));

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
  if (zone === "sidebar") return `↑↓ spaces and agents · ${arrow[OPPOSITE[regions.sidebar]]} back · esc`;
  return `←→ tabs · ${regions.tabs === "bottom" ? "↑" : "↓"} back · esc`;
}

export function keyDirection(event) {
  const m = event && event.modifiers ? event.modifiers : {};
  const plain = !m.control && !m.alt && !m.platform && !m.shift;
  const key = event && typeof event.key === "string" ? event.key.toLowerCase() : "";
  if (plain && DIRECTIONS.includes(key)) return key;
  if (plain && (key === "escape" || key === "enter")) return "back";
  return null;
}
