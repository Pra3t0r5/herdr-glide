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
  assert.deepEqual(sidebarNode(herdrMain()), { id: "sidebar", hidden: false });
  assert.deepEqual(sidebarNode(herdrMain({ sidebarHidden: true })), { id: "sidebar", hidden: true });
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
