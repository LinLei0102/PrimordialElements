import { spawn } from "node:child_process";
import fs from "node:fs";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9411;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-save-research-" + Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, "about:blank"], { stdio: "ignore" });
const killTree = () => { try { spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], { stdio: "ignore" }); } catch (e) {} };
async function target() { for (let i = 0; i < 80; i++) { try { const r = await fetch("http://127.0.0.1:" + PORT + "/json/list"); const t = await r.json(); const p = t.find((x) => x.type === "page" && x.webSocketDebuggerUrl); if (p) return p; } catch (e) {} await sleep(250); } throw new Error("no target"); }
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); this.errors = []; this.logs = []; }
  static async open(url) { const ws = new WebSocket(url); await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); }); const c = new CDP(ws); ws.addEventListener("message", (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.method === "Runtime.exceptionThrown") c.errors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || "").split("\n")[0]); if (m.method === "Runtime.consoleAPICalled") { const t = (m.params.args || []).map((a) => a.value || a.description || "").join(" "); if (/兼容层/.test(t)) c.logs.push(t.slice(0, 120)); } if (m.id && c.waiting.has(m.id)) { const w = c.waiting.get(m.id); c.waiting.delete(m.id); m.error ? w.rej(new Error(JSON.stringify(m.error))) : w.res(m.result); } }); return c; }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => this.waiting.set(id, { res, rej })); }
  async ev(expr, ms = 20000) { const p = this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); const r = await Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("eval timeout")), ms))]); if (r.exceptionDetails) return { __err: r.exceptionDetails.exception?.description || r.exceptionDetails.text }; return r.result.value; }
}
(async () => {
  const url = process.argv[2];
  const save = fs.readFileSync(process.argv[3] || "save/endgame-19d34a1.txt", "utf8").trim();
  const t = await target();
  const cdp = await CDP.open(t.webSocketDebuggerUrl);
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");
  await cdp.send("Page.navigate", { url });
  await sleep(2500);
  // 先写入残局存档再重载，模拟玩家已有研究进度
  await cdp.ev("(() => { try { localStorage.setItem('primordial_elements_save', " + JSON.stringify(save) + "); } catch (e) {} try { reload_without_saving(); } catch (e) { location.reload(); } return 1; })()");
  await sleep(3500);
  await cdp.ev("(() => { const a = document.getElementById('loading_screen_activate'); if (a && !a.disabled) a.click(); const w = document.getElementById('welcome_ok_button'); if (w) w.click(); return 1; })()");
  await sleep(1500);
  cdp.errors.length = 0;
  await cdp.ev("(() => { const b = document.getElementById('research_button'); if (b) b.click(); return 1; })()");
  await sleep(2000);
  const info = await cdp.ev(String.raw`(() => ({
    cards: document.querySelectorAll('.research_node').length,
    bodies: document.querySelectorAll('.research_body').length,
    researched: (typeof player !== 'undefined' ? player.researched_nodes.length : -1),
    sample: (document.querySelector('.research_panel_reward') || {}).textContent ? document.querySelector('.research_panel_reward').textContent.slice(0, 60) : '(空)',
    compat: window.PE_ZH_COMPAT || null,
    early: window.PE_ZH_EARLY_SHIMS || null
  }))()`);
  console.log(JSON.stringify({ url, errors: cdp.errors.slice(0, 4), logs: cdp.logs.slice(0, 3), info }, null, 1));
  cdp.ws.close(); killTree();
})().catch((e) => { console.error("ERR", e); killTree(); process.exit(1); });
