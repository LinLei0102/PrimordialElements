import fs from "node:fs";
import path from "node:path";

globalThis.window = {};
const dir = "zh";
for (const f of ["dict/01-ui-shell.js","dict/02-core.js","dict/03-runes.js","dict/04-upgrades.js","dict/09-merged-drafts.js","dict/99-patches.js"]) {
  (0, eval)(fs.readFileSync(path.join(dir, f), "utf8"));
}
(0, eval)(fs.readFileSync(path.join(dir, "zh-patterns-merged.js"), "utf8"));
(0, eval)(fs.readFileSync(path.join(dir, "zh-patterns.js"), "utf8"));
(0, eval)(fs.readFileSync(path.join(dir, "zh-fragments.js"), "utf8"));

const DICT = window.PE_ZH || {};
const PATTERNS = window.PE_ZH_PATTERNS || [];
const FRAG = window.PE_ZH_FRAGMENTS || [];
const CJK = /[\u4e00-\u9fff]/;
const norm = (s) => { const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/); return { lead: m[1], trail: m[3], core: m[2].replace(/\s+/g, " ") }; };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function tr(s) {
  if (!/[A-Za-z]/.test(s)) return s;
  if (s.indexOf("$" + "{") !== -1) return s;
  const n = norm(s);
  if (has(DICT, n.core)) return DICT[n.core];
  for (const [re, h] of PATTERNS) {
    const m = re.exec(n.core);
    if (!m) continue;
    let out;
    if (typeof h === "function") out = h.apply(null, m);
    else out = String(h).replace(/\$(\d)/g, (_, d) => (m[Number(d)] == null ? "" : m[Number(d)]));
    if (out != null) return out;
  }
  let f = n.core;
  for (const [re, rep] of FRAG) { f = f.replace(re, rep); if (!/[A-Za-z]/.test(f)) break; }
  return f;
}

const slices = fs.readdirSync("work/slices").filter((f) => f.endsWith(".json"));
const rows = [];
let tot = 0, full = 0, part = 0, none = 0, tmpl = 0;
for (const f of slices) {
  const items = JSON.parse(fs.readFileSync(path.join("work/slices", f), "utf8"));
  let a = 0, b = 0, c = 0, t = 0;
  for (const it of items) {
    if (it.t.indexOf("$" + "{") !== -1) { t++; continue; }
    const out = tr(it.t);
    if (!/[A-Za-z]/.test(out)) a++;
    else if (CJK.test(out)) b++;
    else c++;
  }
  tot += items.length; tmpl += t; full += a; part += b; none += c;
  rows.push([f.replace(".json", ""), items.length, a, b, c, t]);
}
rows.sort((x, y) => y[1] - x[1]);
console.log("module           all  zh    mixed  en   template");
for (const r of rows) console.log(String(r[0]).padEnd(16), String(r[1]).padStart(4), String(r[2]).padStart(5), String(r[3]).padStart(6), String(r[4]).padStart(4), String(r[5]).padStart(9));
const plainTotal = tot - tmpl;
console.log("\nplain strings:", plainTotal, " fully-zh:", full, " mixed:", part, " untouched:", none,
  " => zh-coverage", ((full + part) / plainTotal * 100).toFixed(1) + "%", " pure-zh", (full / plainTotal * 100).toFixed(1) + "%");
console.log("template strings (need rendered path):", tmpl);
fs.writeFileSync("work/coverage.json", JSON.stringify({ rows, tot, full, part, none, tmpl }, null, 1));
