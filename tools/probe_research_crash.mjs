import { spawn } from "node:child_process";
const BASE = "file://" + process.cwd().replace(/\\/g, "/") + "/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9399;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-crash-" + Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, "about:blank"], { stdio: "ignore" });
const killTree = () => { try { spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], { stdio: "ignore" }); } catch (e) {} };
async function target() { for (let i = 0; i < 80; i++) { try { const r = await fetch("http://127.0.0.1:" + PORT + "/json/list"); const t = await r.json(); const p = t.find((x) => x.type === "page" && x.webSocketDebuggerUrl); if (p) return p; } catch (e) {} await sleep(250); } throw new Error("no target"); }
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); this.events = []; }
  static async open(url) { const ws = new WebSocket(url); await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); }); const c = new CDP(ws); ws.addEventListener("message", (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.method === "Runtime.exceptionThrown" || m.method === "Runtime.consoleAPICalled") c.events.push(m); if (m.id && c.waiting.has(m.id)) { const w = c.waiting.get(m.id); c.waiting.delete(m.id); m.error ? w.rej(new Error(JSON.stringify(m.error))) : w.res(m.result); } }); return c; }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => this.waiting.set(id, { res, rej })); }
  async ev(expr, ms = 20000) { const p = this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); const r = await Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("eval timeout")), ms))]); if (r.exceptionDetails) return { __err: r.exceptionDetails.exception?.description || r.exceptionDetails.text }; return r.result.value; }
}
const run = async (url, label) => {
  const t = await target();
  const cdp = await CDP.open(t.webSocketDebuggerUrl);
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");
  await cdp.send("Page.navigate", { url });
  await sleep(3500);
  await cdp.ev("(() => { const b = document.getElementById('welcome_ok_button'); if (b) b.click(); const a = document.getElementById('loading_screen_activate'); if (a && !a.disabled) a.click(); return 1; })()");
  await sleep(1500);
  const before = await cdp.ev("typeof get_research_unleash_exp_multiplier");
  await cdp.ev("(() => { const b = document.getElementById('research_button'); if (b) b.click(); return 1; })()");
  await sleep(1500);
  const errs = cdp.events.filter((e) => e.method === "Runtime.exceptionThrown").map((e) => (e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text || "").split("\n")[0]).slice(0, 5);
  return { label, before, errs };
};
(async () => {
  const base = BASE + "";
  const a = await run(base + "PE-original-backup/index.html", "原始上游");
  const b = await run(base + "index.html?lang=zh", "汉化版");
  const c = await run(process.argv[2] || base + "index.html?lang=zh", "错配副本");
  console.log(JSON.stringify({ original: a, patched: b, mismatch: c }, null, 1));
  killTree();
})().catch((e) => { console.error("ERR", e); killTree(); process.exit(1); });
