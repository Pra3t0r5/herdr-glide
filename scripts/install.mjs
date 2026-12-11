#!/usr/bin/env node
import { readFile, writeFile, readdir, rm, cp, mkdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { buildCopies, removeCopies, pointLayout, unpointLayout, PREFIX } from "./integrate.mjs";

export const MOD = "glide";
export const FOLDERS = { glide: "Glide", "glide-badge": "Glide badge" };
export const BLOCK = `{ "id": "glide", "type": "block", "size": { "px": 0 }, "content": { "mod": "glide" } }`;
export const BINDINGS = [
  { chord: "cmd-alt-left", action: "glide.left", was: "pane.go:left" },
  { chord: "cmd-alt-right", action: "glide.right", was: "pane.go:right" },
  { chord: "cmd-alt-up", action: "glide.up", was: "pane.go:up" },
  { chord: "cmd-alt-down", action: "glide.down", was: "pane.go:down" },
  { chord: "cmd-shift-t", action: "glide.reopen", was: null },
  { chord: "cmd-shift-s", action: "glide.sidebar", was: null },
  { chord: "cmd-shift-c", action: "glide.copy", was: null },
];

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const exists = (path) => stat(path).then(() => true, () => false);

const readJson = async (path, fallback) => ((await exists(path)) ? JSON.parse(await readFile(path, "utf8")) : fallback);

export function planKeys(keys, { force = false, remove = false } = {}) {
  const next = structuredClone(keys ?? {});
  next.global = { ...(next.global ?? {}) };
  const changed = [];
  const conflicts = [];
  for (const { chord, action, was } of BINDINGS) {
    const current = next.global[chord];
    if (remove) {
      if (current !== action) continue;
      if (was) next.global[chord] = was;
      else delete next.global[chord];
      changed.push(chord);
      continue;
    }
    if (current === action) continue;
    if (current === undefined || current === was || force) {
      next.global[chord] = action;
      changed.push(chord);
    } else {
      conflicts.push(`${chord} is "${current}"`);
    }
  }
  return { keys: next, changed, conflicts };
}

function hasGlide(node) {
  if (!node || typeof node !== "object") return false;
  if (node.content && node.content.mod === MOD) return true;
  return Array.isArray(node.children) && node.children.some(hasGlide);
}

export function addBlock(text) {
  const tree = JSON.parse(text);
  if (hasGlide(tree)) return { text, status: "present" };
  if (!Array.isArray(tree.children)) return { text, status: "no-children" };
  const at = text.indexOf('"children"');
  const open = at < 0 ? -1 : text.indexOf("[", at);
  const spliced = open < 0 ? null : `${text.slice(0, open + 1)}${BLOCK},${text.slice(open + 1)}`;
  if (spliced) {
    try {
      const check = JSON.parse(spliced);
      if (check.children[0]?.content?.mod === MOD && check.children.length === tree.children.length + 1) return { text: spliced, status: "added" };
    } catch {}
  }
  tree.children.unshift(JSON.parse(BLOCK));
  return { text: `${JSON.stringify(tree, null, 2)}\n`, status: "added" };
}

export function removeBlock(text) {
  const tree = JSON.parse(text);
  if (!hasGlide(tree)) return { text, status: "absent" };
  const exact = `${BLOCK},`;
  if (text.includes(exact)) {
    const stripped = text.replace(exact, "");
    try {
      if (!hasGlide(JSON.parse(stripped))) return { text: stripped, status: "removed" };
    } catch {}
  }
  const prune = (node) => {
    if (Array.isArray(node.children)) node.children = node.children.filter((c) => !(c?.content?.mod === MOD)).map(prune);
    return node;
  };
  return { text: `${JSON.stringify(prune(tree), null, 2)}\n`, status: "removed" };
}

async function personalLayouts(home) {
  const installed = await readJson(join(home, "installed.json"), {});
  const shipped = new Set(Object.keys(installed).filter((k) => k.startsWith("layout:")).map((k) => k.slice(7)));
  const dir = join(home, "layouts");
  if (!(await exists(dir))) return [];
  const names = (await readdir(dir)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
  return names.filter((n) => !shipped.has(n)).map((n) => ({ name: n, path: join(dir, `${n}.json`) }));
}

export async function install(home, { force = false, dryRun = false, integrate = false, log = console.log } = {}) {
  if (!(await exists(join(home, "keys.json")))) throw new Error(`no ${join(home, "keys.json")}: open Herdr once so it writes its keys, then run this again`);
  for (const [folder, title] of Object.entries(FOLDERS)) {
    const own = await readJson(join(home, "mods", folder, "mod.json"), null);
    if (own && own.title !== title) throw new Error(`${join(home, "mods", folder)} holds another mod ("${own.title}"); move it before installing Glide`);
  }
  for (const folder of Object.keys(FOLDERS)) {
    const target = join(home, "mods", folder);
    log(`mod      ${dryRun ? "would copy" : "copy"} mods/${folder} -> ${target}`);
    if (dryRun) continue;
    await mkdir(join(home, "mods"), { recursive: true });
    await rm(target, { recursive: true, force: true });
    await cp(join(REPO, "mods", folder), target, { recursive: true, filter: (src) => !/(\.d\.ts|jsconfig\.json)$/.test(src) });
  }

  const keysPath = join(home, "keys.json");
  const plan = planKeys(await readJson(keysPath, {}), { force });
  for (const c of plan.conflicts) log(`keys     kept ${c}: rerun with --force to bind it to Glide`);
  log(`keys     ${plan.changed.length ? `${dryRun ? "would bind" : "bound"} ${plan.changed.join(", ")}` : "already bound"}`);
  if (plan.changed.length && !dryRun) await writeFile(keysPath, `${JSON.stringify(plan.keys, null, 2)}\n`);

  const glow = integrate ? await buildCopies(home, { dryRun, log }) : [];
  for (const layout of await personalLayouts(home)) {
    const before = await readFile(layout.path, "utf8");
    const after = addBlock(before);
    const pointed = pointLayout(after.text, glow);
    const note = pointed.count ? `, ${dryRun ? "would point" : "points"} ${pointed.count} list${pointed.count === 1 ? "" : "s"} at the glow copies` : "";
    log(`layout   ${layout.name}: ${after.status === "added" && dryRun ? "would add" : after.status}${note}`);
    if ((after.status === "added" || pointed.count) && !dryRun) await writeFile(layout.path, pointed.text);
  }
  return plan;
}

export async function uninstall(home, { dryRun = false, log = console.log } = {}) {
  for (const [folder, title] of Object.entries(FOLDERS)) {
    const target = join(home, "mods", folder);
    const own = await readJson(join(target, "mod.json"), null);
    if (!own || own.title !== title) continue;
    log(`mod      ${dryRun ? "would remove" : "removed"} ${target}`);
    if (!dryRun) await rm(target, { recursive: true, force: true });
  }
  const keysPath = join(home, "keys.json");
  if (await exists(keysPath)) {
    const plan = planKeys(await readJson(keysPath, {}), { remove: true });
    log(`keys     ${plan.changed.length ? `${dryRun ? "would unbind" : "unbound"} ${plan.changed.join(", ")} (pane.go back on the arrows)` : "nothing bound to Glide"}`);
    if (plan.changed.length && !dryRun) await writeFile(keysPath, `${JSON.stringify(plan.keys, null, 2)}\n`);
  }
  for (const layout of await personalLayouts(home)) {
    const before = await readFile(layout.path, "utf8");
    const after = removeBlock(before);
    const unpointed = unpointLayout(after.text);
    if (after.status === "removed") log(`layout   ${layout.name}: ${dryRun ? "would remove" : "removed"} the Glide block`);
    if (unpointed.count) log(`layout   ${layout.name}: ${dryRun ? "would point" : "points"} ${unpointed.count} list${unpointed.count === 1 ? "" : "s"} back at Herdr's own`);
    if ((after.status === "removed" || unpointed.count) && !dryRun) await writeFile(layout.path, unpointed.text);
  }
  await removeCopies(home, { dryRun, log });
}

async function main(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const homeArg = argv.find((a) => a.startsWith("--home="));
  const home = homeArg ? homeArg.slice(7) : process.env.HERDR_APP_HOME || join(homedir(), ".config", "herdr-app");
  if (flags.has("--help")) {
    console.log("usage: install.mjs [--integrate] [--uninstall] [--force] [--dry-run] [--home=<herdr-app home>]");
    return 0;
  }
  if (!(await exists(home))) {
    console.error(`no Herdr app home at ${home}: open Herdr once, or pass --home=<folder>`);
    return 1;
  }
  const dryRun = flags.has("--dry-run");
  if (flags.has("--uninstall")) {
    await uninstall(home, { dryRun });
    return 0;
  }
  await install(home, { force: flags.has("--force"), dryRun, integrate: flags.has("--integrate") });
  if (dryRun) return 0;
  const copies = flags.has("--integrate") ? (await readdir(join(home, "mods"))).filter((n) => n.startsWith(PREFIX) && n !== "glide-badge") : [];
  for (const folder of [...Object.keys(FOLDERS), ...copies]) {
    const check = spawnSync("herdr-app", ["check", join(home, "mods", folder)], { encoding: "utf8" });
    if (check.error) {
      console.log("check    herdr-app is not on PATH: run `herdr-app check` on each mod yourself");
      break;
    }
    console.log(`check    ${(check.stdout || check.stderr).trim()}`);
    if (check.status !== 0) return check.status;
  }
  console.log("done     cmd+option+arrows glide past the terminals; cmd+shift+t reopens, cmd+shift+s toggles the sidebar, cmd+shift+c copies where you are");
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
    console.error(`glide: ${error.message}`);
    process.exit(1);
  });
}
