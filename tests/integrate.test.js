import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { patchSource, renameSelf, pointLayout, unpointLayout, buildCopies, removeCopies, HELPER } from "../scripts/integrate.mjs";

const quiet = () => {};

test("a list's selected row gets the glow, in both arrow styles, and other rows are left alone", () => {
  const src = [
    ".when(w.active, (el) => el.bg(t.selected))",
    ".when(a.focused, el => el.bg(t.selected))",
    ".when(k.address === shown, el => el.bg(t.selected))",
  ].join("\n");
  const { text, count } = patchSource(src, "agents");
  assert.equal(count, 2);
  assert.ok(text.startsWith(HELPER));
  assert.match(text, /\.when\(w\.active, \(el\) => __glide\(el\.bg\(t\.selected\), "agents"\)\)/);
  assert.match(text, /\.when\(a\.focused, el => __glide\(el\.bg\(t\.selected\), "agents"\)\)/);
  assert.match(text, /\.when\(k\.address === shown, el => el\.bg\(t\.selected\)\)/);
});

test("both tab bars get the glow on the active tab", () => {
  const sheet = patchSource("x.when(c.active, el => el.bg(sheetColor ?? t.background).font_medium()", "tabs");
  assert.equal(sheet.count, 1);
  assert.match(sheet.text, /__glide\(el\.bg\(sheetColor \?\? t\.background\), "tabs"\)\.font_medium\(\)/);
  const classic = patchSource("el.bg(c.active ? t.raised : t.chrome)", "tabs");
  assert.equal(classic.count, 1);
  assert.match(classic.text, /\.when\(c\.active, \(el\) => __glide\(el, "tabs"\)\)/);
});

test("a list drawn another way is returned untouched, without the helper", () => {
  const src = "row.bg(isOn ? t.selected : t.chrome)";
  assert.deepEqual(patchSource(src, "spaces"), { text: src, count: 0 });
});

test("a copy opens its own menus and loads its own pictures, and leaves other mods' paths alone", () => {
  const src = 'openOverlay({ mod: "sheet-tabs", kind: "popup" }); svg(`mods/sheet-tabs/foot.svg`); svg("mods/pane/close.svg")';
  const out = renameSelf(src, "sheet-tabs");
  assert.match(out, /mod: "glide-sheet-tabs"/);
  assert.match(out, /mods\/glide-sheet-tabs\/foot\.svg/);
  assert.match(out, /mods\/pane\/close\.svg/);
  assert.equal(renameSelf("mods/sheet-tabs/x.svg", "tabs"), "mods/sheet-tabs/x.svg");
});

test("a layout points at the copies that were built, and back again", () => {
  const layout = '{"children":[{"content":{"mod": "sheet-side"}},{"content":{"mod":"sheet-tabs"}},{"content":{"mod":"files"}}]}';
  const pointed = pointLayout(layout, ["sheet-side"]);
  assert.equal(pointed.count, 1);
  assert.match(pointed.text, /"mod": "glide-sheet-side"/);
  assert.match(pointed.text, /"mod":"sheet-tabs"/);
  assert.deepEqual(unpointLayout(pointed.text), { text: layout, count: 1 });
  assert.deepEqual(pointLayout(layout, []), { text: layout, count: 0 });
});

test("building copies clones the list, patches it and renames its own references; removing them cleans up", async () => {
  const home = await mkdtemp(join(tmpdir(), "glide-glow-"));
  await mkdir(join(home, "mods", "sheet-tabs"), { recursive: true });
  await writeFile(join(home, "mods", "sheet-tabs", "main.js"), 'x.when(c.active, el => el.bg(sheetColor ?? t.background).font_medium(); openOverlay({ mod: "sheet-tabs" })');
  await writeFile(join(home, "mods", "sheet-tabs", "foot.svg"), "<svg/>");
  await mkdir(join(home, "mods", "spaces"), { recursive: true });
  await writeFile(join(home, "mods", "spaces", "main.js"), "row.bg(isOn ? t.selected : t.chrome)");
  const built = await buildCopies(home, { log: quiet });
  assert.deepEqual(built, ["sheet-tabs"]);
  const copy = await readFile(join(home, "mods", "glide-sheet-tabs", "main.js"), "utf8");
  assert.match(copy, /__glide\(/);
  assert.match(copy, /mod: "glide-sheet-tabs"/);
  assert.ok(await stat(join(home, "mods", "glide-sheet-tabs", "foot.svg")));
  await assert.rejects(stat(join(home, "mods", "glide-spaces")));
  await removeCopies(home, { log: quiet });
  await assert.rejects(stat(join(home, "mods", "glide-sheet-tabs")));
  assert.ok(await stat(join(home, "mods", "sheet-tabs", "main.js")));
});

test("the helper draws every style and falls back to the bar", () => {
  for (const s of ["soft", "bar", "breathe", "halo"]) assert.ok(HELPER.includes(`style === "${s}"`));
  assert.ok(HELPER.includes('g.glow || "bar"'));
});
