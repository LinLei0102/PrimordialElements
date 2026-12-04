import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * 跟版检查：把新版上游的展示文本，逐条喂给现有的汉化链路，产出差异报告。
 * 用法： node tools/upstream_diff.mjs <上游目录> [--base PE] [--out work/upstream-diff.md]
 */

const args = process.argv.slice(2);
const upstream = args[0];
if (!upstream) { console.error("用法: node tools/upstream_diff.mjs <上游目录> [--base PE]"); process.exit(2); }
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : dflt; };
const base = opt("--base", "PE");
const outFile = opt("--out", "work/upstream-diff.md");

const DOLLAR = String.fromCharCode(36);
const PH = DOLLAR + "{";

/* ---------- 提取（与 tools/extract_strings.py 同一套判据） ---------- */
const DISPLAY_ATTRS = ["title", "placeholder", "aria-label", "alt", "content"];

function lexJs(src) {
  const out = [];
  let i = 0, n = src.length, line = 1;
  while (i < n) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") {
      i += 2;
      while (i + 1 < n && !(src[i] === "*" && src[i + 1] === "/")) { if (src[i] === "\n") line++; i++; }
      i += 2; continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const q = c, start = line;
      i++;
      let buf = "";
      while (i < n && src[i] !== q) {
        if (src[i] === "\\" && i + 1 < n) {
          const nx = src[i + 1];
          buf += ({ n: "\n", t: "\t", "'": "'", '"': '"', "`": "`" })[nx] || ("\\" + nx);
          if (nx === "\n") line++;
          i += 2; continue;
        }
        if (src[i] === "\n") line++;
        buf += src[i]; i++;
      }
      i++;
      out.push({ line: start, text: buf, tmpl: q === "`" });
      continue;
    }
    i++;
  }
  return out;
}

function lexHtml(src) {
  const out = [];
  for (const m of src.matchAll(/>([^<>]+)</g)) {
    const t = m[1].trim();
    if (t) out.push({ line: src.slice(0, m.index).split("\n").length, text: t });
  }
  for (const attr of DISPLAY_ATTRS) {
    const re = new RegExp(attr + '="([^"]*)"', "g");
    for (const m of src.matchAll(re)) {
      const t = m[1].trim();
      if (t) out.push({ line: src.slice(0, m.index).split("\n").length, text: t });
    }
  }
  return out;
}

const looksLikeText = (s) => {
  if (!s || !/[A-Za-z]/.test(s) || s.length < 2) return false;
  if (/^(assets|https?:|data:image)/.test(s)) return false;
  if (/\\/.test(s) || /^[#.]/.test(s) || /^var\(/.test(s)) return false;
  return true;
};

function extract(dir) {
  const items = [];
  const idx = path.join(dir, "index.html");
  if (fs.existsSync(idx)) {
    for (const it of lexHtml(fs.readFileSync(idx, "utf8"))) if (looksLikeText(it.text)) items.push({ f: "index.html", ...it });
  }
  const sdir = path.join(dir, "scripts");
  if (fs.existsSync(sdir)) {
    for (const name of fs.readdirSync(sdir).filter((f) => f.endsWith(".js")).sort()) {
      for (const it of lexJs(fs.readFileSync(path.join(sdir, name), "utf8"))) {
        if (looksLikeText(it.text)) items.push({ f: "scripts/" + name, ...it });
      }
    }
  }
  return items;
}

/* ---------- 载入当前汉化链路 ---------- */
globalThis.window = {};
const zdir = path.join(base, "zh");
for (const f of ["dict/01-ui-shell.js", "dict/02-core.js", "dict/03-runes.js", "dict/04-upgrades.js", "dict/09-merged-drafts.js", "dict/99-patches.js"]) {
  const p = path.join(zdir, f);
  if (fs.existsSync(p)) (0, eval)(fs.readFileSync(p, "utf8"));
}
for (const f of ["zh-patterns-merged.js", "zh-patterns.js", "zh-fragments.js"]) {
  const p = path.join(zdir, f);
  if (fs.existsSync(p)) (0, eval)(fs.readFileSync(p, "utf8"));
}
const DICT = globalThis.window.PE_ZH || {};
const PATTERNS = globalThis.window.PE_ZH_PATTERNS || [];
const FRAG = globalThis.window.PE_ZH_FRAGMENTS || [];
const CJK = /[\u4e00-\u9fff]/;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function translate(s) {
  if (!/[A-Za-z]/.test(s)) return s;
  if (s.includes(PH)) return s;
  const core = s.replace(/\s+/g, " ").trim();
  if (has(DICT, core)) return DICT[core];
  for (const [re, h] of PATTERNS) {
    const m = re.exec(core);
    if (!m) continue;
    let o;
    if (typeof h === "function") o = h.apply(null, m);
    else o = String(h).replace(/\$(\d)/g, (_, d) => (m[Number(d)] == null ? "" : m[Number(d)]));
    if (o == null) continue;
    let f = o;
    for (const [fr, rep] of FRAG) f = f.replace(fr, rep);
    if (!/[A-Za-z]/.test(f)) return f;
  }
  let f = core;
  for (const [fr, rep] of FRAG) { f = f.replace(fr, rep); if (!/[A-Za-z]/.test(f)) break; }
  return f;
}

/* ---------- 比对 ---------- */
const baseItems = extract(base);
const upItems = extract(upstream);
const baseSet = new Set(baseItems.map((i) => i.text));
const upSet = new Set(upItems.map((i) => i.text));

const added = [...upSet].filter((t) => !baseSet.has(t));
const removed = [...baseSet].filter((t) => !upSet.has(t));

const cls = { covered: [], partial: [], missing: [], template: [] };
for (const t of added) {
  if (t.includes(PH)) { cls.template.push(t); continue; }
  const out = translate(t);
  if (out === t) cls.missing.push(t);
  else if (CJK.test(out) && /[A-Za-z]{2}/.test(out)) cls.partial.push(t);
  else cls.covered.push(t);
}

// 词条失效检测：词典键是否还出现在新版源码里
const upSource = (() => {
  let s = "";
  const idx = path.join(upstream, "index.html");
  if (fs.existsSync(idx)) s += fs.readFileSync(idx, "utf8");
  const sdir = path.join(upstream, "scripts");
  if (fs.existsSync(sdir)) for (const f of fs.readdirSync(sdir)) if (f.endsWith(".js")) s += fs.readFileSync(path.join(sdir, f), "utf8");
  return s;
})();
// 含占位符/HTML 的键无法逐字匹配源码，不参与失效判定
const deadKeys = Object.keys(DICT).filter((k) =>
  k.length > 6 && !k.includes(PH) && !k.includes("<") && !upSource.includes(k));

const lines = [];
lines.push("# 跟版差异报告");
lines.push("");
lines.push("- 基线（汉化版）: \`" + base + "\` (" + baseSet.size + " 条唯一字符串)");
lines.push("- 上游（新版）: \`" + upstream + "\` (" + upSet.size + " 条唯一字符串)");
lines.push("- 时间: " + new Date().toISOString());
lines.push("");
lines.push("## 概览");
lines.push("");
lines.push("| 指标 | 数量 |");
lines.push("|---|---|");
lines.push("| 新增字符串 | " + added.length + " |");
lines.push("| ├ 已被现有词典/规则覆盖 | " + cls.covered.length + " |");
lines.push("| ├ 覆盖但仍有英文（半翻） | " + cls.partial.length + " |");
lines.push("| ├ 完全未覆盖（需补译） | " + cls.missing.length + " |");
lines.push("| └ 含插值模板（需渲染态复验） | " + cls.template.length + " |");
lines.push("| 上游删除的字符串 | " + removed.length + " |");
lines.push("| 可能失效的词典键 | " + deadKeys.length + " |");
lines.push("");
const list = (title, arr, limit = 80) => {
  lines.push("## " + title + "（" + arr.length + "）");
  lines.push("");
  if (!arr.length) { lines.push("无。"); lines.push(""); return; }
  for (const s of arr.slice(0, limit)) lines.push("- \`" + s.replace(/\`/g, "'").slice(0, 160) + "\`");
  if (arr.length > limit) lines.push("- …（其余 " + (arr.length - limit) + " 条略）");
  lines.push("");
};
list("需补译（新增且未被覆盖）", cls.missing);
list("半翻（新增且仍有英文）", cls.partial);
list("含插值模板（渲染态复验）", cls.template, 40);
list("上游删除（可用于清理词典）", removed, 40);
list("可能失效的词典键", deadKeys, 40);

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, lines.join("\n"));
console.log("新增 " + added.length + " | 未覆盖 " + cls.missing.length + " | 半翻 " + cls.partial.length +
  " | 模板 " + cls.template.length + " | 删除 " + removed.length + " | 失效键 " + deadKeys.length);
console.log("报告: " + outFile);
if (cls.missing.length) console.log("示例未覆盖:\n  " + cls.missing.slice(0, 10).join("\n  "));
