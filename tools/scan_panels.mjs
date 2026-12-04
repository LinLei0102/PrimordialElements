import { spawn } from "node:child_process";
import fs from "node:fs";

const BASE = "file://" + process.cwd().replace(/\\/g, "/") + "/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const URL0 = BASE + "index.html?lang=zh";
const PORT = 9333;
const PROFILE = "C:/Users/Administrator/AppData/Local/Temp/pe-scan-" + Date.now(); // 每次唯一，避免 profile 锁
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, URL0], { stdio: "ignore" });

async function list() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch("http://127.0.0.1:" + PORT + "/json/list");
      const t = await r.json();
      const p = t.find((x) => x.type === "page" && x.webSocketDebuggerUrl);
      if (p) return p;
    } catch (e) { /* not up yet */ }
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
    ws.addEventListener("message", (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.id && c.waiting.has(msg.id)) { const { res, rej } = c.waiting.get(msg.id); c.waiting.delete(msg.id); msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result); }
    });
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.waiting.set(id, { res, rej }));
  }
  async ev(expr, timeout_ms = 20000) {
    const send = this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true });
    const r = await Promise.race([
      send,
      new Promise((_, rej) => setTimeout(() => rej(new Error("eval timeout")), timeout_ms)),
    ]);
    if (r.exceptionDetails) return { __error: r.exceptionDetails.exception?.description || r.exceptionDetails.text };
    return r.result.value;
  }
}

const probe = String.raw`(() => {
  const out = { ready: document.readyState };
  out.has_tabs = typeof window.main_tabs_manager !== "undefined" || (function(){ try { return typeof main_tabs_manager !== "undefined"; } catch(e){ return false; } })();
  out.loading_hidden = document.getElementById("loading_screen")?.hidden;
  out.activate_disabled = document.getElementById("loading_screen_activate")?.disabled;
  try { out.player_energy = player.energy; } catch (e) { out.player_err = String(e); }
  try { out.research_count = RESEARCH_NODES.length; out.research_keys = Object.keys(RESEARCH_NODES[0]); out.research_first = RESEARCH_NODES[0].id ?? RESEARCH_NODES[0].name; } catch (e) { out.research_err = String(e); }
  try { out.goal_ids = Object.keys(goals).slice(0, 3); } catch (e) { out.goals_err = String(e); }
  out.tabs = Array.from(document.querySelectorAll("#main_tabs button, #extra_tab_buttons button")).map((b) => b.id);
  return out;
})()`;

const godmode = String.raw`(() => {
  const log = [];
  const tryit = (name, fn) => { try { fn(); } catch (e) { log.push(name + ": " + e.message); } };
  tryit("energy", () => { player.energy = 1e12; player.energy_earned_this_cataclysm = 1e12; player.max_energy_this_reset = 1e12; player.max_energy_this_cataclysm = 1e12; });
  tryit("upgrades", () => { player.increments_bought = 120; player.max_speed_bought = 40; player.start_speed_bought = 40; player.crystals_bought = 800; player.extra_crystals = 12; player.buy_max_unlocked = true; });
  tryit("condense", () => { player.empty_shards = 5e5; player.has_condensed = true; player.condenses = 12; });
  tryit("cataclysm", () => { player.cataclysms = 6; player.alignment = "fire"; player.cataclysms_by_alignment = {fire: 3, earth: 1, air: 1, water: 1}; });
  tryit("shards", () => { player.elemental_shards = {fire: 4000, earth: 4000, air: 4000, water: 4000}; });
  tryit("realm", () => { player.realm_remnants = 5e7; player.total_realm_remnants = 5e7; player.core_fill = 5e6; player.quintessence = 2e5; player.unleashed = 500; player.best_unleashed = 2e5; });
  tryit("runes", () => { ["fire","earth","water","air"].forEach((r) => { player.runes[r] = { level: 30, progress: 4000, revealed_effects: 20 }; }); });
  tryit("tributes", () => { player.tributes = [80, 80, 80, 80, 80]; player.tributes_unlocked = {fire: 40, earth: 40, air: 40, water: 40}; });
  tryit("infusions", () => { player.infusion_levels = {empower: 25, quicken: 25, expand: 25, etch: 25, recharge: 25}; });
  tryit("goals", () => { player.unlocked_goals = Object.keys(goals); player.decrypted_goals = Object.keys(goals); player.current_goal = Object.keys(goals)[0]; });
  tryit("research", () => {
    const ids = RESEARCH_NODES.map((n) => n.id || n.name || n.key).filter(Boolean);
    player.revealed_research = ids; player.decrypted_research = ids; player.researched_nodes = ids;
  });
  tryit("unlocks", () => { unlock_crystals(); unlock_upgrades(); unlock_runes(); unlock_realm(); unlock_research(); try { unlock_runic_upgrades(); } catch (e) {} });
  tryit("feats", () => { player.feats = Object.keys(feats); player.decrypted_feats = Object.keys(feats); });
  tryit("remnant_upgrades", () => { player.remnant_upgrades = Object.keys(REMNANT_ITEMS); });
  tryit("decrypt_override", () => { show_decrypted = function (el, from, to) { if (el) el.textContent = to; }; });
  return log;
})()`;

const harvest = String.raw`(() => {
  const bad = [];
  const whitelist = /^(AUTO|Lv|English|ASSETS)\b/;   // exp 已译作「经验」，不再列入白名单
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = walker.nextNode())) {
    const raw = n.nodeValue;
    if (!raw || !/[A-Za-z]{2}/.test(raw)) continue;
    if (/[\u4e00-\u9fff]/.test(raw)) continue;
    const s = raw.trim().replace(/\s+/g, " ");
    if (!s) continue;
    if (/^[\d\s.,+\-×()]+[A-Za-z]{0,3}$/.test(s)) continue; // 纯数值（含 Qa/Qi 后缀）跳过
    let el = n.parentElement;
    let path = el ? (el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.split(/\s+/).slice(0,2).join(".") : "")) : "?";
    bad.push(path + " :: " + s.slice(0, 140));
  }
  const uniq = Array.from(new Set(bad));
  return { count: uniq.length, items: uniq.slice(0, 400) };
})()`;

const killTree = () => {
  // 只回收本脚本拉起的进程树，不碰用户自己的浏览器
  try { spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], { stdio: "ignore" }); } catch (e) { /* ignore */ }
};

const harvestMixed = String.raw`(() => {
  const bad = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = walker.nextNode())) {
    const raw = n.nodeValue;
    if (!raw) continue;
    if (!/[\u4e00-\u9fff]/.test(raw) || !/[A-Za-z]{2}/.test(raw)) continue;
    const s = raw.trim().replace(/\s+/g, " ");
    if (!s || /[<>]/.test(s)) continue;
    if (/NaN|Infinity/.test(s)) continue;
    const el = n.parentElement;
    const path = el ? (el.tagName.toLowerCase() + (el.id ? "#" + el.id : "")) : "?";
    bad.push(path + " :: " + s.slice(0, 160));
  }
  const uniq = Array.from(new Set(bad));
  return { count: uniq.length, items: uniq.slice(0, 400) };
})()`;

const merge = (a, b) => {
  const set = new Set([...(a?.items || []), ...(b?.items || [])]);
  return { count: set.size, items: Array.from(set) };
};

const tabScript = (id) => "(() => { const b = document.getElementById('" + id + "'); if (!b) return 'missing'; b.click(); return 'ok'; })()";

(async () => {
  const t = await list();
  const cdp = await CDP.open(t.webSocketDebuggerUrl);
  await cdp.send("Runtime.enable");
  await sleep(1500);
  console.log("PROBE:", JSON.stringify(await cdp.ev(probe), null, 1));

  // 关掉欢迎弹窗 + 等激活按钮可用
  await cdp.ev("(() => { const b = document.getElementById('welcome_ok_button'); if (b) b.click(); return 1; })()");
  for (let i = 0; i < 40; i++) {
    const st = await cdp.ev("(() => { const b = document.getElementById('loading_screen_activate'); return b ? { d: b.disabled, h: document.getElementById('loading_screen').hidden } : 'no'; })()");
    if (st === "no" || (st && st.d === false) || (st && st.h === true)) { await cdp.ev("(() => { const b = document.getElementById('loading_screen_activate'); if (b && !b.disabled) b.click(); return 1; })()"); break; }
    await sleep(300);
  }
  await sleep(1200);
  console.log("GODMODE:", JSON.stringify(await cdp.ev(godmode), null, 1));
  await sleep(800);

  const results = {};
  const panels = [["main", "generator_button"], ["main", "goals_button"], ["main", "feats_button"], ["main", "research_button"], ["main", "settings_button"]];
  const subs = [["sub", "upgrades_button"], ["sub", "runes_button"], ["sub", "realm_button"], ["sub", "remnants_button"]];
  for (const [kind, id] of panels) {
    await cdp.ev(tabScript(id));
    await sleep(900);
    if (id === "generator_button") {
      for (const [, sid] of subs) {
        await cdp.ev(tabScript(sid));
        await sleep(2500);
        const a = await cdp.ev(harvest);
        await sleep(1500);
        const b = await cdp.ev(harvest);
        results[id + "/" + sid] = merge(a, b);
        results[id + "/" + sid + "/mixed"] = await cdp.ev(harvestMixed);
      }
      continue;
    }
    await sleep(2500);
    const a2 = await cdp.ev(harvest);
    await sleep(1500);
    const b2 = await cdp.ev(harvest);
    results[id] = merge(a2, b2);
    results[id + "/mixed"] = await cdp.ev(harvestMixed);
  }
  fs.writeFileSync("work/panel-scan.json", JSON.stringify(results, null, 1));
  for (const [k, v] of Object.entries(results)) console.log("PANEL " + k + " -> " + (v && v.count) + (k.endsWith("/mixed") ? " mixed" : " leftovers"));
  const all = new Set();
  for (const v of Object.values(results)) for (const it of (v.items || [])) all.add(it);
  console.log("TOTAL unique leftovers: " + all.size);
  console.log(Array.from(all).slice(0, 120).join("\n"));
  cdp.ws.close();
  killTree();
  process.exit(0);
})().catch((e) => { console.error("ERR", e); killTree(); process.exit(1); });
