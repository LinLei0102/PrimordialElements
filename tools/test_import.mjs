import { spawn } from "node:child_process";

const BASE = "file://" + process.cwd().replace(/\\/g, "/") + "/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const URL0 = BASE + "save/import.html";
const PORT = 9355;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-import-" + Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, URL0], { stdio: "ignore" });
const killTree = () => { try { spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], { stdio: "ignore" }); } catch (e) {} };

async function target() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch("http://127.0.0.1:" + PORT + "/json/list");
      const t = await r.json();
      const p = t.find((x) => x.type === "page" && x.webSocketDebuggerUrl);
      if (p) return p;
    } catch (e) {}
    await sleep(250);
  }
  throw new Error("no target");
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); }
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
    const c = new CDP(ws);
    ws.addEventListener("message", (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && c.waiting.has(m.id)) { const w = c.waiting.get(m.id); c.waiting.delete(m.id); m.error ? w.rej(new Error(JSON.stringify(m.error))) : w.res(m.result); }
    });
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.waiting.set(id, { res, rej }));
  }
  async ev(expr, ms = 15000) {
    const p = this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    const r = await Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("eval timeout")), ms))]);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

(async () => {
  const t0 = await target();
  const cdp = await CDP.open(t0.webSocketDebuggerUrl);
  await cdp.send("Runtime.enable");
  await sleep(1200);

  // 1) 预置一份"用户原有存档" + 一个无关设置键
  const seeded = await cdp.ev("(() => { localStorage.setItem('primordial_elements_save', 'MII_DUMMY_USER_SAVE'); localStorage.setItem('primordial_elements_mouseover_mode', '0'); location.reload(); return 1; })()");
  await sleep(1500);
  const statusBefore = await cdp.ev("document.getElementById('status').textContent.replace(/\\s+/g,' ').trim()");
  console.log("STATUS BEFORE:", statusBefore);

  // 2) 点写入
  await cdp.ev("document.getElementById('write').click()");
  await sleep(1500);

  // 3) 等导航到游戏
  let href = "";
  for (let i = 0; i < 40; i++) {
    try { href = await cdp.ev("location.href"); } catch (e) { href = "(context destroyed)"; }
    if (href && href.indexOf("index.html") !== -1) break;
    await sleep(400);
  }
  await sleep(2500);

  // 4) 校验
  const result = await cdp.ev(String.raw`(() => {
    const g = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const out = { href: location.href };
    out.save_len = (g("primordial_elements_save") || "").length;
    out.backup = g("primordial_elements_save_backup_pezh");
    out.lang = g("pe_zh_lang");
    out.mouseover_untouched = g("primordial_elements_mouseover_mode");
    try { out.energy = Math.round(player.energy); out.goals = player.unlocked_goals.length; out.runes = player.runes.fire.level; out.cataclysms = player.cataclysms; out.alignment = player.alignment; } catch (e) { out.player_err = String(e); }
    out.title_text = document.title;
    out.has_zh = /[\u4e00-\u9fff]/.test(document.body.innerText);
    out.sample = document.body.innerText.replace(/\s+/g, " ").slice(0, 160);
    return out;
  })()`);
  console.log("RESULT:", JSON.stringify(result, null, 1));

  // 5) 还原测试
  await cdp.ev("(() => { location.href = '../save/import.html'; return 1; })()");
  await sleep(1500);
  const afterRestore = await cdp.ev("(() => { const b = document.getElementById('restore'); const dis = b.disabled; return { restore_disabled: dis, status: document.getElementById('status').textContent.replace(/\\s+/g,' ').trim() }; })()");
  console.log("RESTORE PANEL:", JSON.stringify(afterRestore));

  cdp.ws.close(); killTree();
})().catch((e) => { console.error("ERR", e); killTree(); process.exit(1); });
