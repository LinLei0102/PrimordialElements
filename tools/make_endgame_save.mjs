import { spawn } from "node:child_process";
import fs from "node:fs";

const BASE = "file://" + process.cwd().replace(/\\/g, "/") + "/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const GAME = BASE + "index.html?lang=zh";
const PORT = 9344;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-save-" + Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, GAME], { stdio: "ignore" });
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
  throw new Error("no devtools target");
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
  async ev(expr, ms = 20000) {
    const p = this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    const r = await Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("eval timeout")), ms))]);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

const STATE = String.raw`(() => {
  const log = [];
  const t = (n, f) => { try { f(); } catch (e) { log.push(n + ": " + e.message); } };
  t("energy", () => { player.energy = 5e8; player.energy_earned_this_cataclysm = 5e8; player.max_energy_this_reset = 5e8; player.max_energy_this_cataclysm = 5e8; });
  t("engine", () => { player.increments_bought = 60; player.max_speed_bought = 20; player.start_speed_bought = 20; });
  t("crystals", () => { player.crystals_bought = 240; player.extra_crystals = 6; player.buy_max_unlocked = true; });
  t("condense", () => { player.empty_shards = 2600; player.has_condensed = true; player.condenses = 6; });
  t("cataclysm", () => { player.cataclysms = 3; player.alignment = "fire"; player.cataclysms_by_alignment = {fire: 2, earth: 1, air: 0, water: 0}; });
  t("shards", () => { player.elemental_shards = {fire: 140, earth: 110, air: 95, water: 85}; });
  t("core", () => { player.realm_remnants = 18000; player.total_realm_remnants = 26000; player.core_fill = 90000; player.quintessence = 4200; player.unleashed = 120; player.best_unleashed = 6000; });
  t("runes", () => { ["fire", "earth", "water", "air"].forEach((r) => { player.runes[r] = { level: 12, progress: 640, revealed_effects: 8 }; }); });
  t("tributes", () => { player.tributes = [10, 10, 10, 10, 10]; player.tributes_unlocked = {fire: 12, earth: 12, air: 12, water: 12}; });
  t("infusions", () => { player.infusion_levels = {empower: 5, quicken: 5, expand: 5, etch: 5, recharge: 5}; });
  t("goals", () => { player.unlocked_goals = Object.keys(goals); player.decrypted_goals = Object.keys(goals); player.current_goal = Object.keys(goals)[0]; });
  t("research", () => { const ids = RESEARCH_NODES.map((n) => n.id); player.revealed_research = ids; player.decrypted_research = ids; player.researched_nodes = ids.slice(0, 4); });
  t("feats", () => { player.feats = Object.keys(feats); player.decrypted_feats = Object.keys(feats); });
  t("remnants", () => { player.remnant_upgrades = Object.keys(REMNANT_ITEMS).slice(0, 18); });
  t("unlocks", () => { unlock_crystals(); unlock_upgrades(); unlock_runes(); unlock_realm(); unlock_research(); unlock_runic_upgrades(); });
  return log;
})()`;

(async () => {
  const t0 = await target();
  const cdp = await CDP.open(t0.webSocketDebuggerUrl);
  await cdp.send("Runtime.enable");
  await sleep(1500);
  await cdp.ev("(() => { try { localStorage.clear(); } catch (e) {} const b = document.getElementById('welcome_ok_button'); if (b) b.click(); return 1; })()");
  for (let i = 0; i < 40; i++) {
    const st = await cdp.ev("(() => { const b = document.getElementById('loading_screen_activate'); return b ? { d: b.disabled, h: document.getElementById('loading_screen').hidden } : 'no'; })()");
    if (st === "no" || st.h === true || st.d === false) { await cdp.ev("(() => { const b = document.getElementById('loading_screen_activate'); if (b && !b.disabled) b.click(); return 1; })()"); break; }
    await sleep(300);
  }
  await sleep(1500);
  const log = await cdp.ev(STATE);
  await sleep(2500); // 让主循环跑几拍，把派生字段算成有限值
  const code = await cdp.ev("encode_save()");
  cdp.ws.close(); killTree();
  fs.writeFileSync("/tmp/pe-save-raw.txt", code);
  console.log("STATE ERRORS:", JSON.stringify(log));
  console.log("SAVE BYTES:", code.length);
})().catch((e) => { console.error("ERR", e); killTree(); process.exit(1); });
