import { spawn } from "node:child_process";
const BASE = "file://" + process.cwd().replace(/\\/g, "/") + "/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const GAME = BASE + "index.html?lang=zh";
const PORT = 9377;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-lattice-" + Date.now();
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
  await cdp.ev("(() => { player.energy = 1e9; player.crystals_bought = 60; try { unlock_crystals(); unlock_upgrades(); unlock_runic_upgrades(); } catch(e){} player.unlocked_goals.push('go002'); return 1; })()");
  await cdp.ev("(() => { document.getElementById('upgrades_button').click(); return 1; })()");
  await sleep(2500);
  const out = await cdp.ev(String.raw`(() => {
    const rows = [];
    document.querySelectorAll(".hover_hint, .upgrade_description, .upgrade_header").forEach((el) => {
      const t = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (t) rows.push(el.className + " | " + t.slice(0, 140));
    });
    return Array.from(new Set(rows)).slice(0, 14);
  })()`);
  console.log(out.join("\n"));
  cdp.ws.close(); killTree();
})().catch((e) => { console.error("ERR", e); killTree(); process.exit(1); });
