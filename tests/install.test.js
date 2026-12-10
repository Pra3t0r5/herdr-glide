import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { install, uninstall, planKeys, addBlock, removeBlock } from "../scripts/install.mjs";

const quiet = () => {};

async function fakeHome({ keys, layouts = {}, shipped = [] } = {}) {
  const home = await mkdtemp(join(tmpdir(), "glide-home-"));
  await mkdir(join(home, "layouts"));
  if (keys !== undefined) await writeFile(join(home, "keys.json"), JSON.stringify(keys, null, 2));
  for (const [name, text] of Object.entries(layouts)) await writeFile(join(home, "layouts", `${name}.json`), text);
  await writeFile(join(home, "installed.json"), JSON.stringify(Object.fromEntries(shipped.map((n) => [`layout:${n}`, { json: "x" }]))));
  return home;
}

const compact = `{"id":"root","type":"row","children":[{"id":"main","type":"block","content":{"tab":"active"}}]}`;

test("install binds the default pane.go chords, keeps everything else and leaves no stray chords", () => {
  const { keys, changed, conflicts } = planKeys({ global: { "cmd-t": "tab.new", "cmd-alt-left": "pane.go:left" }, terminal: { "cmd-left": "send:\u0001" } });
  assert.deepEqual(changed, ["cmd-alt-left", "cmd-alt-right", "cmd-alt-up", "cmd-alt-down", "cmd-shift-t", "cmd-shift-s", "cmd-shift-c"]);
  assert.equal(keys.global["cmd-shift-t"], "glide.reopen");
  assert.deepEqual(conflicts, []);
  assert.equal(keys.global["cmd-t"], "tab.new");
  assert.equal(keys.global["cmd-alt-left"], "glide.left");
  assert.equal(keys.terminal["cmd-left"], "send:\u0001");
});

test("a new chord already in use keeps its action and uninstall leaves it alone", () => {
  const taken = { global: { "cmd-shift-c": "terminal.copy" } };
  assert.deepEqual(planKeys(taken).conflicts, ['cmd-shift-c is "terminal.copy"']);
  assert.equal(planKeys(taken, { remove: true }).keys.global["cmd-shift-c"], "terminal.copy");
});

test("install keeps a chord the person bound to something else unless forced", () => {
  const taken = { global: { "cmd-alt-up": "space.prev" } };
  assert.deepEqual(planKeys(taken).conflicts, ['cmd-alt-up is "space.prev"']);
  assert.equal(planKeys(taken).keys.global["cmd-alt-up"], "space.prev");
  assert.equal(planKeys(taken, { force: true }).keys.global["cmd-alt-up"], "glide.up");
});

test("the block is spliced into a compact layout without reformatting the rest", () => {
  const { text, status } = addBlock(compact);
  assert.equal(status, "added");
  assert.ok(text.endsWith(`{"id":"main","type":"block","content":{"tab":"active"}}]}`));
  assert.equal(JSON.parse(text).children[0].content.mod, "glide");
  assert.equal(addBlock(text).status, "present");
  assert.equal(removeBlock(text).text, compact);
});

test("a root with no children is left alone", () => {
  assert.equal(addBlock(`{"id":"root","type":"block","content":{"tab":"active"}}`).status, "no-children");
});

test("install and uninstall touch only personal layouts, run twice to the same files, and undo cleanly", async () => {
  const home = await fakeHome({
    keys: { global: { "cmd-alt-left": "pane.go:left" } },
    layouts: { mine: compact, main: compact },
    shipped: ["main"],
  });
  await install(home, { log: quiet });
  const once = { keys: await readFile(join(home, "keys.json"), "utf8"), mine: await readFile(join(home, "layouts", "mine.json"), "utf8") };
  await install(home, { log: quiet });
  assert.equal(await readFile(join(home, "keys.json"), "utf8"), once.keys);
  assert.equal(await readFile(join(home, "layouts", "mine.json"), "utf8"), once.mine);
  assert.equal(await readFile(join(home, "layouts", "main.json"), "utf8"), compact);
  assert.equal(JSON.parse(await readFile(join(home, "mods", "glide", "mod.json"), "utf8")).title, "Glide");
  assert.ok(await stat(join(home, "mods", "glide", "core.js")));
  assert.equal(JSON.parse(await readFile(join(home, "mods", "glide-badge", "mod.json"), "utf8")).title, "Glide badge");

  await uninstall(home, { log: quiet });
  assert.equal(await readFile(join(home, "layouts", "mine.json"), "utf8"), compact);
  const restored = JSON.parse(await readFile(join(home, "keys.json"), "utf8")).global;
  assert.equal(restored["cmd-alt-left"], "pane.go:left");
  assert.equal("cmd-shift-t" in restored, false);
  await assert.rejects(stat(join(home, "mods", "glide")));
  await assert.rejects(stat(join(home, "mods", "glide-badge")));
});

test("a dry run writes nothing", async () => {
  const keys = { global: { "cmd-alt-left": "pane.go:left" } };
  const home = await fakeHome({ keys, layouts: { mine: compact } });
  await install(home, { dryRun: true, log: quiet });
  assert.deepEqual(JSON.parse(await readFile(join(home, "keys.json"), "utf8")), keys);
  await assert.rejects(stat(join(home, "mods", "glide")));
  assert.equal(await readFile(join(home, "layouts", "mine.json"), "utf8"), compact);
});

test("install refuses to write a keys.json Herdr has not written yet, so its default keys survive", async () => {
  const home = await fakeHome({ layouts: { mine: compact } });
  await assert.rejects(install(home, { log: quiet }), /open Herdr once/);
  await assert.rejects(stat(join(home, "mods", "glide")));
  assert.equal(await readFile(join(home, "layouts", "mine.json"), "utf8"), compact);
});

test("install refuses to overwrite another mod named glide", async () => {
  const home = await fakeHome({ keys: {} });
  await mkdir(join(home, "mods", "glide"), { recursive: true });
  await writeFile(join(home, "mods", "glide", "mod.json"), JSON.stringify({ title: "Something else" }));
  await assert.rejects(install(home, { log: quiet }), /another mod/);
});
