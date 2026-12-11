import { test } from "node:test";
import assert from "node:assert/strict";
import { findRegions, edgeTarget, sidebarMove, tabsMove, landing, mergeMods, keyDirection, hint } from "../mods/glide/core.js";

const block = (id, mod, extra = {}) => ({ id, type: "block", content: { mod }, ...extra });
const tabBlock = { id: "main", type: "block", content: { tab: "active" } };

function herdrMain({ sidebarHidden = false, sidebarMod = "spaces", tabsMod = "tabs" } = {}) {
  return {
    id: "root",
    type: "row",
    children: [
      { id: "sidebar", type: "column", hidden: sidebarHidden, children: [block("brand", "workspace-chrome"), block("spaces", sidebarMod), block("agents", "agents")] },
      { id: "work", type: "column", children: [block("tabs", tabsMod), { id: "body", type: "row", children: [tabBlock, { id: "panel", type: "column", hidden: true, children: [] }] }] },
    ],
  };
}

test("the stock layout has the sidebar on the left and the tabs on top", () => {
  assert.deepEqual(findRegions(herdrMain()), { sidebar: "left", tabs: "top" });
});

test("a hidden sidebar is not a region", () => {
  assert.deepEqual(findRegions(herdrMain({ sidebarHidden: true })), { sidebar: null, tabs: "top" });
});

test("Herdr's default sheet mods and clones of the stock lists are recognised", () => {
  assert.deepEqual(findRegions(herdrMain({ sidebarMod: "sheet-side", tabsMod: "sheet-tabs" })), { sidebar: "left", tabs: "top" });
  const clone = herdrMain({ tabsMod: "tabs-copy" });
  clone.children[0].children = [block("spaces", "spaces-whistle")];
  assert.deepEqual(findRegions(clone), { sidebar: "left", tabs: "top" });
});

test("a mod that only starts like a list name is not one", () => {
  const tree = herdrMain({ sidebarMod: "spacesuit" });
  tree.children[0].children = [block("spaces", "spacesuit")];
  assert.equal(findRegions(tree).sidebar, null);
});

test("a sidebar on the right and a tab bar at the bottom", () => {
  const tree = {
    id: "root",
    type: "row",
    children: [
      { id: "work", type: "column", children: [tabBlock, block("bar", "terminals-bar")] },
      block("side", "agents"),
    ],
  };
  assert.deepEqual(findRegions(tree), { sidebar: "right", tabs: "bottom" });
});

test("only the active child of a stack is shown", () => {
  const tree = {
    id: "root",
    type: "row",
    children: [{ id: "left", type: "stack", active: "files", children: [block("files", "files"), block("spaces", "spaces")] }, tabBlock],
  };
  assert.equal(findRegions(tree).sidebar, null);
  tree.children[0].active = "spaces";
  assert.equal(findRegions(tree).sidebar, "left");
});

test("a list in the same column as the terminals is not a sidebar", () => {
  const tree = { id: "root", type: "column", children: [block("spaces", "spaces"), tabBlock] };
  assert.deepEqual(findRegions(tree), { sidebar: null, tabs: null });
});

test("a layout with no terminal block has no regions", () => {
  assert.deepEqual(findRegions({ id: "root", type: "row", children: [block("spaces", "spaces")] }), { sidebar: null, tabs: null });
});

test("extra mods from glide.json extend the defaults", () => {
  const mods = mergeMods({ sidebar: ["my-rail"], tabs: [7, "my-strip"] });
  const tree = herdrMain();
  tree.children[0].children = [block("rail", "my-rail")];
  tree.children[1].children[0] = block("strip", "my-strip");
  assert.deepEqual(findRegions(tree, mods), { sidebar: "left", tabs: "top" });
  assert.deepEqual(mergeMods(null).tabs, ["tabs", "sheet-tabs", "terminals-bar"]);
});

test("the edge toward a region enters it, every other edge does nothing", () => {
  const regions = { sidebar: "left", tabs: "top" };
  assert.equal(edgeTarget("left", regions), "sidebar");
  assert.equal(edgeTarget("up", regions), "tabs");
  assert.equal(edgeTarget("right", regions), null);
  assert.equal(edgeTarget("down", regions), null);
  assert.equal(edgeTarget("down", { sidebar: null, tabs: "bottom" }), "tabs");
  assert.equal(edgeTarget("left", { sidebar: null, tabs: null }), null);
});

test("in the sidebar, down walks the spaces and then the agents, and stops at the last agent", () => {
  const ctx = { side: "left", spaceCount: 2, agentCount: 2 };
  assert.deepEqual(sidebarMove({ list: "spaces", index: 0 }, "down", ctx), { cursor: { list: "spaces", index: 1 } });
  assert.deepEqual(sidebarMove({ list: "spaces", index: 1 }, "down", ctx), { cursor: { list: "agents", index: 0 } });
  assert.deepEqual(sidebarMove({ list: "agents", index: 0 }, "down", ctx), { cursor: { list: "agents", index: 1 } });
  assert.deepEqual(sidebarMove({ list: "agents", index: 1 }, "down", ctx), { stay: true });
  assert.deepEqual(sidebarMove({ list: "spaces", index: 1 }, "down", { ...ctx, agentCount: 0 }), { stay: true });
});

test("in the sidebar, up walks back from the agents into the last space and stops at the first", () => {
  const ctx = { side: "left", spaceCount: 3, agentCount: 2 };
  assert.deepEqual(sidebarMove({ list: "agents", index: 1 }, "up", ctx), { cursor: { list: "agents", index: 0 } });
  assert.deepEqual(sidebarMove({ list: "agents", index: 0 }, "up", ctx), { cursor: { list: "spaces", index: 2 } });
  assert.deepEqual(sidebarMove({ list: "spaces", index: 0 }, "up", ctx), { stay: true });
});

test("from the sidebar, the direction of the terminals leaves and the outward one stays", () => {
  assert.deepEqual(sidebarMove({ list: "spaces", index: 0 }, "right", { side: "left", spaceCount: 1, agentCount: 0 }), { exit: true });
  assert.deepEqual(sidebarMove({ list: "spaces", index: 0 }, "left", { side: "left", spaceCount: 1, agentCount: 0 }), { stay: true });
  assert.deepEqual(sidebarMove({ list: "spaces", index: 0 }, "left", { side: "right", spaceCount: 1, agentCount: 0 }), { exit: true });
});

test("in the tab bar, left and right move between tabs and the first tab hands over to a left sidebar", () => {
  const ctx = { side: "top", tabCount: 3, sidebar: "left" };
  assert.deepEqual(tabsMove(1, "left", ctx), { index: 0 });
  assert.deepEqual(tabsMove(1, "right", ctx), { index: 2 });
  assert.deepEqual(tabsMove(0, "left", ctx), { enter: "sidebar" });
  assert.deepEqual(tabsMove(2, "right", ctx), { stay: true });
  assert.deepEqual(tabsMove(0, "left", { ...ctx, sidebar: null }), { stay: true });
  assert.deepEqual(tabsMove(2, "right", { ...ctx, sidebar: "right" }), { enter: "sidebar" });
});

test("from the tab bar, the direction of the terminals leaves and the outward one stays", () => {
  assert.deepEqual(tabsMove(0, "down", { side: "top", tabCount: 1, sidebar: null }), { exit: true });
  assert.deepEqual(tabsMove(0, "up", { side: "top", tabCount: 1, sidebar: null }), { stay: true });
  assert.deepEqual(tabsMove(0, "up", { side: "bottom", tabCount: 1, sidebar: null }), { exit: true });
});

test("leaving the tab bar lands in the corner terminal next to it", () => {
  assert.deepEqual(landing("tabs", { tabs: "top" }), ["up", "left"]);
  assert.deepEqual(landing("tabs", { tabs: "bottom" }), ["down", "left"]);
  assert.deepEqual(landing("sidebar", { sidebar: "left" }), ["left", "up"]);
  assert.deepEqual(landing("sidebar", { sidebar: "right" }), ["right", "up"]);
});

test("the hint names the way back", () => {
  assert.match(hint("sidebar", { sidebar: "left" }), /→ back/);
  assert.match(hint("sidebar", { sidebar: "right" }), /← back/);
  assert.match(hint("tabs", { tabs: "top" }), /↓ back/);
});

test("plain arrows, escape and enter drive a region; chords and letters do not", () => {
  const key = (k, modifiers = {}) => ({ key: k, modifiers });
  assert.equal(keyDirection(key("left")), "left");
  assert.equal(keyDirection(key("Down")), "down");
  assert.equal(keyDirection(key("escape")), "back");
  assert.equal(keyDirection(key("enter")), "back");
  assert.equal(keyDirection(key("left", { alt: true, platform: true })), null);
  assert.equal(keyDirection(key("a")), null);
  assert.equal(keyDirection({}), null);
});

import { sidebarNode, copyText, closedTerminals, remember, reopenPlace, parseHookOutput } from "../mods/glide/core.js";

test("the sidebar node to toggle is the row child that holds the lists, shown or hidden", () => {
  assert.deepEqual(sidebarNode(herdrMain()), { id: "sidebar", hidden: false, side: "left", px: null });
  assert.deepEqual(sidebarNode(herdrMain({ sidebarHidden: true })), { id: "sidebar", hidden: true, side: "left", px: null });
  assert.equal(sidebarNode({ id: "root", type: "column", children: [block("spaces", "spaces"), tabBlock] }), null);
});

test("the copied text is the folder and the name of what holds the keyboard", () => {
  assert.equal(copyText({ kind: "terminal", cwd: "/w/app", name: "zsh" }), "/w/app · zsh");
  assert.equal(copyText({ kind: "tab", cwd: "/w/app", tab: "review" }), "/w/app · review");
  assert.equal(copyText({ kind: "space", folder: "/w", space: "work", tab: "review" }), "/w · work · review");
  assert.equal(copyText({ kind: "terminal", cwd: null, name: " " }), "");
});

test("a terminal that leaves the live list is remembered, newest last, up to the limit", () => {
  const a = { terminal: "t1" }, b = { terminal: "t2" }, c = { terminal: "t3" };
  assert.deepEqual(closedTerminals([a, b, c], [a, c]), [b]);
  assert.deepEqual(closedTerminals([a], [a, b]), []);
  assert.deepEqual(remember([a, b], [c], 2), [b, c]);
});

test("a closed terminal reopens in its tab, else its space, else a new space", () => {
  const ids = { spaceIds: ["s1"], tabIds: ["x1"] };
  assert.deepEqual(reopenPlace({ tab: "x1", space: "s1" }, ids), { place: "split", tab: "x1" });
  assert.deepEqual(reopenPlace({ tab: "gone", space: "s1" }, ids), { place: "tab", space: "s1" });
  assert.deepEqual(reopenPlace({ tab: "gone", space: "gone" }, ids), { place: "space" });
});

test("a hook answers plain text or a JSON object, and nothing else counts", () => {
  assert.deepEqual(parseHookOutput("/w · t3 · review\n"), { text: "/w · t3 · review" });
  assert.deepEqual(parseHookOutput('{"argv":["claude","--resume","x"]}'), { argv: ["claude", "--resume", "x"] });
  assert.equal(parseHookOutput("{broken"), null);
  assert.equal(parseHookOutput("  "), null);
});

import { spaceJump, nextSpace, regionSizes, regionBox, ringEdges, chipSpot } from "../mods/glide/core.js";

test("a hidden sidebar still says which side it is on", () => {
  assert.deepEqual(sidebarNode(herdrMain({ sidebarHidden: true })), { id: "sidebar", hidden: true, side: "left", px: null });
  const right = { id: "root", type: "row", children: [{ id: "work", type: "column", children: [tabBlock] }, { id: "side", type: "column", hidden: true, children: [block("a", "agents")] }] };
  assert.deepEqual(sidebarNode(right), { id: "side", hidden: true, side: "right", px: null });
});

test("with the tab bar on top, the spaces stack as tabs, terminals, tabs, terminals", () => {
  const top = { sidebar: "left", tabs: "top" };
  assert.deepEqual(spaceJump("panes", "down", top), { step: 1, land: "tabs" });
  assert.deepEqual(spaceJump("tabs", "up", top), { step: -1, land: "bottom" });
  assert.equal(spaceJump("panes", "up", top), null);
  assert.equal(spaceJump("tabs", "down", top), null);
  assert.equal(spaceJump("panes", "left", top), null);
});

test("with the tab bar at the bottom the stack is mirrored, and with none terminals meet terminals", () => {
  const bottom = { sidebar: null, tabs: "bottom" };
  assert.deepEqual(spaceJump("panes", "up", bottom), { step: -1, land: "tabs" });
  assert.deepEqual(spaceJump("tabs", "down", bottom), { step: 1, land: "top" });
  const none = { sidebar: null, tabs: null };
  assert.deepEqual(spaceJump("panes", "down", none), { step: 1, land: "top" });
  assert.deepEqual(spaceJump("panes", "up", none), { step: -1, land: "bottom" });
});

test("the first and the last space are the ends of the canvas", () => {
  assert.equal(nextSpace(0, -1, 3), null);
  assert.equal(nextSpace(2, 1, 3), null);
  assert.equal(nextSpace(1, 1, 3), 2);
});

test("the ring wraps the sidebar or the tab bar from the layout's sizes", () => {
  const tree = herdrMain();
  tree.children[0].size = { px: 268 };
  tree.children[1].children[0].size = { px: 42 };
  const sizes = regionSizes(tree);
  assert.deepEqual(sizes, { sidebar: 268, tabs: 42 });
  const win = { width: 1200, height: 800 };
  const regions = { sidebar: "left", tabs: "top" };
  assert.deepEqual(regionBox("sidebar", regions, sizes, win), { x: 0, y: 0, w: 268, h: 800 });
  assert.deepEqual(regionBox("tabs", regions, sizes, win), { x: 268, y: 0, w: 932, h: 42 });
  assert.deepEqual(regionBox("sidebar", { sidebar: "right", tabs: null }, sizes, win), { x: 932, y: 0, w: 268, h: 800 });
  assert.equal(regionBox("tabs", regions, sizes, null), null);
  assert.equal(regionBox("tabs", regions, { sidebar: 268, tabs: null }, win), null);
});

test("the ring is four thin edges and the label sits inside the sidebar or under the tab bar", () => {
  const edges = ringEdges({ x: 0, y: 0, w: 100, h: 50 }, 2);
  assert.deepEqual(edges[0], { x: 0, y: 0, w: 100, h: 2 });
  assert.deepEqual(edges[3], { x: 98, y: 2, w: 2, h: 46 });
  assert.deepEqual(chipSpot("sidebar", { x: 0, y: 0, w: 268, h: 800 }, { w: 252, h: 28 }), { x: 8, y: 762 });
  assert.deepEqual(chipSpot("tabs", { x: 268, y: 0, w: 900, h: 42 }), { x: 276, y: 48 });
});

test("a vertical edge that Herdr would push off the window's side is left out", () => {
  const win = { width: 1024, height: 680 };
  const sidebar = ringEdges({ x: 0, y: 0, w: 268, h: 680 }, 2, win);
  assert.equal(sidebar.length, 3);
  assert.ok(sidebar.some((e) => e.x === 266 && e.w === 2));
  const tabs = ringEdges({ x: 0, y: 0, w: 1024, h: 42 }, 2, win);
  assert.deepEqual(tabs.map((e) => e.w), [1024, 1024]);
  assert.equal(ringEdges({ x: 268, y: 0, w: 756, h: 42 }, 2, win).length, 3);
});

import { unfoldWidth, RAIL_PX } from "../mods/glide/core.js";

test("a sidebar folded to a rail reports its width, and unfolds to the width it had", () => {
  const tree = herdrMain();
  tree.children[0].size = { px: 76 };
  const node = sidebarNode(tree);
  assert.equal(node.px, 76);
  assert.ok(node.px < RAIL_PX);
  assert.equal(unfoldWidth(229), 229);
  assert.equal(unfoldWidth(undefined), 268);
  assert.equal(unfoldWidth(76), 268);
});

test("Glide's glow copies of the lists count as the lists they copy", () => {
  const tree = herdrMain({ sidebarMod: "glide-sheet-side", tabsMod: "glide-sheet-tabs" });
  tree.children[0].children = [block("spaces", "glide-sheet-side")];
  assert.deepEqual(findRegions(tree), { sidebar: "left", tabs: "top" });
});

import { glows } from "../mods/glide/core.js";

test("the ring stands aside only where the region's list draws the glow itself", () => {
  const plain = herdrMain({ sidebarMod: "sheet-side", tabsMod: "sheet-tabs" });
  assert.equal(glows(plain, "sidebar"), false);
  const integrated = herdrMain({ sidebarMod: "glide-sheet-side", tabsMod: "sheet-tabs" });
  assert.equal(glows(integrated, "sidebar"), true);
  assert.equal(glows(integrated, "tabs"), false);
  assert.equal(glows(integrated, "panes"), false);
});

import { glowStyle, GLOW_STYLES } from "../mods/glide/core.js";

test("the glow style defaults to the accent bar and takes only the known styles", () => {
  assert.equal(glowStyle(undefined), "bar");
  assert.equal(glowStyle("neon"), "bar");
  for (const s of GLOW_STYLES) assert.equal(glowStyle(s), s);
});
