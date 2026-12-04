// 用真实 Edge + CDP 验证 userscript/pe-speedhack.user.js：
//   1) 逻辑倍速：player.time_played_ms 的增长率 ≈ 设定倍速
//   2) 0× 冻结：时间不再推进
//   3) 全时钟倍速：now_ms() 的增长率 ≈ 设定倍速
//   4) 存档：encode_save 里 saved_at 是真实时间，状态时间戳不落在未来
// 用法：在仓库根目录 node tools/test_speedhack.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const ROOT = process.cwd();
const GAME = "file:///" + path.join(ROOT, "index.html").replace(/\\/g, "/") + "?lang=zh";
const USERSCRIPT = path.join(ROOT, "userscript/pe-speedhack.user.js");
const PORT = 9341;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-speed-" + Date.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));

const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, "about:blank"], { stdio: "ignore" });

async function findTarget() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch("http://127.0.0.1:" + PORT + "/json/list");
      const list = await r.json();
      const page = list.find(t => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch (e) { /* 还没起来 */ }
    await sleep(250);
  }
  throw new Error("devtools target not found");
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); }
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
    const c = new CDP(ws);
    ws.addEventListener("message", ev => {
      let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.id && c.waiting.has(msg.id)) {
        const { res, rej } = c.waiting.get(msg.id); c.waiting.delete(msg.id);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      }
    });
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.waiting.set(id, { res, rej }));
  }
  async ev(expression, timeout_ms = 20000) {
    const sent = this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true });
    const r = await Promise.race([sent, new Promise((_, rej) => setTimeout(() => rej(new Error("eval timeout")), timeout_ms))]);
    if (r.exceptionDetails) return { __error: r.exceptionDetails.exception?.description || r.exceptionDetails.text };
    return r.result.value;
  }
}

const killTree = () => {
  try { spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], { stdio: "ignore" }); } catch (e) { /* ignore */ }
};

const results = [];
const record = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log((ok ? "PASS  " : "FAIL  ") + name + "  " + JSON.stringify(detail));
};

const main = async () => {
  const target = await findTarget();
  const cdp = await CDP.open(target.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");

  const source = fs.readFileSync(USERSCRIPT, "utf8");
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source });
  await cdp.send("Page.navigate", { url: GAME });

  let ready = false;
  for (let i = 0; i < 120; i++) {
    const status = await cdp.ev("(window.PE_SPEED && PE_SPEED.status()) || null");
    if (status && status.installed) { ready = true; break; }
    await sleep(250);
  }
  record("userscript 挂钩成功", ready, await cdp.ev("(window.PE_SPEED && PE_SPEED.status()) || 'missing'"));
  if (!ready) return;

  const measure_logic = async (speed, real_ms) => {
    await cdp.ev("PE_SPEED.set(" + speed + ")");
    await sleep(400);
    const a = await cdp.ev("player.time_played_ms");
    await sleep(real_ms);
    const b = await cdp.ev("player.time_played_ms");
    return { ratio: Math.round(((b - a) / real_ms) * 100) / 100, delta: Math.round(b - a), real_ms };
  };

  const base = await measure_logic(1, 1500);
  record("1× 基准速率", base.ratio > 0.85 && base.ratio < 1.15, base);

  for (const speed of [5, 25, 100]) {
    const got = await measure_logic(speed, 1500);
    const ok = got.ratio > speed * 0.8 && got.ratio < speed * 1.2;
    record(speed + "× 逻辑倍速", ok, got);
  }

  const frozen = await measure_logic(0, 1500);
  record("0× 冻结", frozen.delta === 0, frozen);

  await cdp.ev("PE_SPEED.set(25)");
  await sleep(800);
  const now_rate = await cdp.ev("(() => { const a = now_ms(); return new Promise(r => setTimeout(() => r({ delta: now_ms() - a, real: 1200 }), 1200)); })()");
  record("全时钟 now_ms 增长率", !!now_rate && now_rate.delta > 20000, now_rate);

  const save = await cdp.ev(`(() => {
    const code = encode_save();
    const data = JSON.parse(atob(code));
    const now = Date.now();
    const stamps = [];
    if (data.player.engine_state) stamps.push(data.player.engine_state.crystal_cooldown, data.player.engine_state.crystals_active_until);
    for (const t of Object.values(data.player.activations || {})) stamps.push(t.active_until, t.ready_at);
    const future = stamps.filter(t => typeof t === "number" && t > now + 5000);
    return { saved_ahead_ms: data.saved_at - now, future_stamps: future.length, stamps: stamps.length };
  })()`);
  record("存档时间戳未污染", !!save && Math.abs(save.saved_ahead_ms) < 5000 && save.future_stamps === 0, save);

  await cdp.ev("PE_SPEED.set(100)");
  await sleep(1500);
  const stat = await cdp.ev("PE_SPEED.status()");
  record("100× 单 tick 逻辑耗时可控", !!stat && stat.tick_ms < 15, stat);

  const hud = await cdp.ev("(() => { const el = document.getElementById('pe-speedhack'); return el ? { value: el.querySelector('.psh-value').textContent, stat: el.querySelector('.psh-stat').textContent } : null; })()");
  record("面板已渲染", !!hud, hud);

  await cdp.ev("PE_SPEED.set(1)");
  console.log("");
  console.log("结果: " + results.filter(r => r.ok).length + "/" + results.length + " 通过");
  if (results.some(r => !r.ok)) process.exitCode = 1;
};

main().catch(error => {
  console.error("ERROR " + (error && error.stack || error));
  process.exitCode = 1;
}).finally(async () => {
  await sleep(200);
  killTree();
});
