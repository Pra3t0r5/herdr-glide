import { readFile, writeFile, readdir, rm, cp, stat } from "node:fs/promises";
import { join } from "node:path";

export const PREFIX = "glide-";

export const LISTS = {
  "sheet-side": { "spaces.js": "spaces", "agents.js": "agents" },
  "sheet-tabs": { "main.js": "tabs" },
  spaces: { "main.js": "spaces" },
  agents: { "main.js": "agents" },
  tabs: { "main.js": "tabs" },
};

export const GLOW_STYLES = ["outline", "soft", "bar", "breathe", "halo"];

export const HELPER = `import { shared as __glideShared, theme as __glideTheme } from "herdr";
import { div as __glideDiv } from "gpui-kit";
const __glideAlpha = (color, alpha) => (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? \`\${color}\${alpha}\` : color);
const __glide = (el, list) => {
  const g = __glideShared("glide");
  const on = Boolean(g) && (list === "tabs" ? g.zone === "tabs" : g.zone === "sidebar" && Boolean(g.cursor) && g.cursor.list === list);
  if (!on) return el;
  const a = __glideTheme().accent;
  const style = g.glow || "bar";
  if (style === "soft") return el.bg(__glideAlpha(a, "1f")).border(1).border_color(__glideAlpha(a, "73"));
  if (style === "bar") {
    const bar = list === "tabs"
      ? __glideDiv().absolute().bottom(1).left(12).right(12).h(2).rounded(1).bg(a)
      : __glideDiv().absolute().left(1).top(6).bottom(6).w(3).rounded(2).bg(a);
    return el.relative().bg(__glideAlpha(a, "14")).child(bar);
  }
  if (style === "breathe") {
    return el.relative().child(__glideDiv().absolute().inset_0().rounded(8).bg(__glideAlpha(a, "40")).loop("opacity", { from: 0.3, to: 1, period: 1600 }));
  }
  if (style === "halo") {
    const ring = (out, alpha, width) => __glideDiv().absolute().top(-out).bottom(-out).left(-out).right(-out).rounded(8 + out).border(width).border_color(__glideAlpha(a, alpha));
    return el.relative().bg(__glideAlpha(a, "1a")).child(ring(2, "61", 2)).child(ring(4, "38", 2)).child(ring(6, "1f", 1));
  }
  return el.bg(__glideAlpha(a, "2e")).border(1).border_color(a).shadow_md();
};
`;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function patchSource(source, list) {
  let count = 0;
  let text = source;
  if (list === "spaces" || list === "agents") {
    text = text.replace(/\.when\(([\w.]+), (\(el\)|el) => el\.bg\(t\.selected\)\)/g, (_m, cond, arg) => {
      count++;
      return `.when(${cond}, ${arg} => __glide(el.bg(t.selected), "${list}"))`;
    });
  } else {
    const sheet = ".when(c.active, el => el.bg(sheetColor ?? t.background).font_medium()";
    if (text.includes(sheet)) {
      text = text.split(sheet).join('.when(c.active, el => __glide(el.bg(sheetColor ?? t.background), "tabs").font_medium()');
      count++;
    }
    const classic = ".bg(c.active ? t.raised : t.chrome)";
    if (text.includes(classic)) {
      text = text.split(classic).join('.bg(c.active ? t.raised : t.chrome).when(c.active, (el) => __glide(el, "tabs"))');
      count++;
    }
  }
  return { text: count ? `${HELPER}${text}` : source, count };
}

export function renameSelf(source, mod) {
  return source
    .split(`mods/${mod}/`).join(`mods/${PREFIX}${mod}/`)
    .replace(new RegExp(`(mod:\\s*)"${escape(mod)}"`, "g"), `$1"${PREFIX}${mod}"`);
}

const MOD_REF = (names) => new RegExp(`("mod"\\s*:\\s*")(${names.map(escape).join("|")})(")`, "g");

export function pointLayout(text, mods) {
  if (!mods.length) return { text, count: 0 };
  let count = 0;
  const out = text.replace(MOD_REF(mods), (_m, a, name, b) => {
    count++;
    return `${a}${PREFIX}${name}${b}`;
  });
  return { text: out, count };
}

export function unpointLayout(text) {
  let count = 0;
  const out = text.replace(MOD_REF(Object.keys(LISTS).map((m) => `${PREFIX}${m}`)), (_m, a, name, b) => {
    count++;
    return `${a}${name.slice(PREFIX.length)}${b}`;
  });
  return { text: out, count };
}

const exists = (path) => stat(path).then(() => true, () => false);

export async function buildCopies(home, { dryRun = false, log = console.log } = {}) {
  const built = [];
  for (const [mod, files] of Object.entries(LISTS)) {
    const source = join(home, "mods", mod);
    if (!(await exists(source))) continue;
    const target = join(home, "mods", `${PREFIX}${mod}`);
    const patched = {};
    let total = 0;
    for (const [file, list] of Object.entries(files)) {
      const path = join(source, file);
      if (!(await exists(path))) continue;
      const { text, count } = patchSource(await readFile(path, "utf8"), list);
      patched[file] = text;
      total += count;
    }
    if (!total) {
      log(`glow     ${mod}: this Herdr draws its selection another way; left as is (the ring stays)`);
      continue;
    }
    log(`glow     ${dryRun ? "would build" : "built"} ${PREFIX}${mod} (${total} selection${total === 1 ? "" : "s"})`);
    built.push(mod);
    if (dryRun) continue;
    await rm(target, { recursive: true, force: true });
    await cp(source, target, { recursive: true, filter: (src) => !/(\.d\.ts|jsconfig\.json)$/.test(src) });
    for (const name of await readdir(target)) {
      if (!name.endsWith(".js")) continue;
      const path = join(target, name);
      const base = patched[name] ?? (await readFile(path, "utf8"));
      await writeFile(path, renameSelf(base, mod));
    }
  }
  return built;
}

export async function removeCopies(home, { dryRun = false, log = console.log } = {}) {
  for (const mod of Object.keys(LISTS)) {
    const target = join(home, "mods", `${PREFIX}${mod}`);
    if (!(await exists(target))) continue;
    log(`glow     ${dryRun ? "would remove" : "removed"} ${PREFIX}${mod}`);
    if (!dryRun) await rm(target, { recursive: true, force: true });
  }
}
