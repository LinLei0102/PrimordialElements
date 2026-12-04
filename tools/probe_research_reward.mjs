import { spawn } from "node:child_process";
const BASE = "file://" + process.cwd().replace(/\\/g, "/") + "/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const GAME = BASE + "index.html?lang=zh";
const PORT = 9366;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-probe-" + Date.now();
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
(async () => {
  const t0 = await target();
  const cdp = await CDP.open(t0.webSocketDebuggerUrl);
  await cdp.send("Runtime.enable");
  await sleep(1500);
  await cdp.ev("(() => { const b = document.getElementById('welcome_ok_button'); if (b) b.click(); return 1; })()");
  for (let i = 0; i < 40; i++) {
    const st = await cdp.ev("(() => { const b = document.getElementById('loading_screen_activate'); return b ? { d: b.disabled, h: document.getElementById('loading_screen').hidden } : 'no'; })()");
    if (st === "no" || st.h === true || st.d === false) { await cdp.ev("(() => { const b = document.getElementById('loading_screen_activate'); if (b && !b.disabled) b.click(); return 1; })()"); break; }
    await sleep(300);
  }
  await sleep(1200);
  await cdp.ev("(() => { const ids = RESEARCH_NODES.map(n => n.id); player.revealed_research = ids; player.decrypted_research = ids; player.researched_nodes = ids.slice(0,4); player.unlocked_goals = Object.keys(goals); try { unlock_research(); } catch(e){} try { show_decrypted = function(el, a, b){ if (el) el.textContent = b; }; } catch(e){} return 1; })()");
  await cdp.ev("(() => { document.getElementById('research_button').click(); return 1; })()");
  await sleep(3000);
  const out = await cdp.ev(String.raw`(() => {
    const rows = [];
    document.querySelectorAll(".research_panel_reward, .research_reward_description, .research_reward_name").forEach((el) => {
      rows.push(el.className + " | " + (el.textContent || "").trim().slice(0, 90));
    });
    const hits = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = w.nextNode())) { if (/Compress|压缩/.test(n.nodeValue)) hits.push(n.nodeValue.trim().slice(0, 90)); }
    return { rewards: rows.slice(0, 10), hits: Array.from(new Set(hits)) };
  })()`);
  console.log(JSON.stringify(out, null, 1));
  cdp.ws.close(); killTree();
})().catch((e) => { console.error("ERR", e); killTree(); process.exit(1); });
