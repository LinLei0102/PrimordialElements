import { spawn } from "node:child_process";
const BASE = "file://" + process.cwd().replace(/\\/g, "/") + "/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const GAME = BASE + "index.html?lang=zh";
const PORT = 9388;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-inline-" + Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, GAME], { stdio: "ignore" });
const killTree = () => { try { spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], { stdio: "ignore" }); } catch (e) {} };
async function target() { for (let i = 0; i < 80; i++) { try { const r = await fetch("http://127.0.0.1:" + PORT + "/json/list"); const t = await r.json(); const p = t.find((x) => x.type === "page" && x.webSocketDebuggerUrl); if (p) return p; } catch (e) {} await sleep(250); } throw new Error("no target"); }
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); }
  static async open(url) { const ws = new WebSocket(url); await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); }); const c = new CDP(ws); ws.addEventListener("message", (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && c.waiting.has(m.id)) { const w = c.waiting.get(m.id); c.waiting.delete(m.id); m.error ? w.rej(new Error(JSON.stringify(m.error))) : w.res(m.result); } }); return c; }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => this.waiting.set(id, { res, rej })); }
  async ev(expr, ms = 20000) { const p = this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); const r = await Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("eval timeout")), ms))]); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; }
}
const IMG = '<img class="alignment_icon" alt="rune">';
const samples = [
  "Currently: right-click a rune",
  "Currently: tap a rune's STUDY button",
  "Right-click a rune to start studying it.",
];
(async () => {
  const t0 = await target();
  const cdp = await CDP.open(t0.webSocketDebuggerUrl);
  await cdp.send("Runtime.enable");
  await sleep(1800);
  const out = [];
  for (const html of samples) {
    const shown = await cdp.ev("(() => {" +
      "const d = document.createElement('div'); d.className = 'probe-host'; d.style.cssText = 'position:fixed;left:-9999px;';" +
      "d.innerHTML = " + JSON.stringify(html) + ";" +
      "document.body.appendChild(d);" +
      "return new Promise((res) => setTimeout(() => { res(Array.from(d.childNodes).map((n) => n.nodeType === 3 ? JSON.stringify(n.nodeValue) : '<' + n.tagName + '>').join(' | ')); d.remove(); }, 400));" +
    "})()");
    const direct = await cdp.ev("(function(){ try { return JSON.stringify(window.PE_ZH_STATE.translate(" + JSON.stringify(html.replace(/<[^>]+>/g, "")) + ")); } catch (e) { return 'ERR ' + e.message; } })()");
    out.push(JSON.stringify(html.slice(0, 46)) + "\n   => " + shown + "\n   [translate] " + direct);
  }
  const compat = await cdp.ev("(function(){ try { return JSON.stringify({ has_fn: new Function('return typeof get_unleash_power_multiplier')(), applied: window.PE_ZH_COMPAT || null }); } catch (e) { return 'ERR ' + e.message; } })()");
  console.log("COMPAT " + compat);
  const dbg = await cdp.ev("(function(){ var s = '+57.18% [0.5% ×'; var hits = []; for (var i = 0; i < PE_ZH_PATTERNS.length; i++) { if (PE_ZH_PATTERNS[i][0].exec(s)) hits.push(String(PE_ZH_PATTERNS[i][0]).slice(0, 44)); } return JSON.stringify({ count: PE_ZH_PATTERNS.length, hits: hits, out: PE_ZH_STATE.translate(s) }); })()");
  console.log("DBG " + dbg);
  console.log(out.join("\n"));
  cdp.ws.close(); killTree();
})().catch((e) => { console.error("ERR", e); killTree(); process.exit(1); });
