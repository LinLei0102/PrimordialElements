// ==UserScript==
// @name         Primordial Elements · 加速劫持 SpeedHijack
// @namespace    pe.zh.speedhack
// @version      1.0.0
// @description  劫持 run_logic 的 dt 与 now_ms 的游戏时钟，给 Primordial Elements 加实时倍速面板：暂停 / 0–500× / 全时钟倍速（冷却与时间锁同步加速）
// @author       YG
// @match        file:///*/PE/index.html*
// @match        file:///*/index.html*
// @match        http://localhost/*/*
// @match        http://127.0.0.1/*/*
// @match        https://pretorianunit.github.io/PrimordialElements/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

/*
 * 挂钩点（全部来自本体源码，不改任何文件）：
 *
 *   PE/scripts/loop.js   function run_logic(dt, tick_start)   —— 唯一的逻辑推进入口
 *   PE/scripts/loop.js   function game_tick()                 —— 20ms 定时器，dt 由 Date.now() 求差
 *   PE/scripts/utils.js  function now_ms()                    —— 游戏时钟：sim_time_ms ?? Date.now()
 *   PE/scripts/save.js   function encode_save()               —— 存档唯一出口（含状态里的绝对时间戳）
 *
 * 两个正交旋钮：
 *   1) 逻辑倍速：run_logic 收到的 dt × N（超过 MAX_STEP_MS 自动切片，保证积分精度）
 *   2) 全时钟倍速：now_ms() 返回「真实时间 + 累计偏移」，偏移按 (N-1)×真实时间增长，
 *      于是所有以 now_ms() 记账的绝对时间戳（晶石冷却/爆发、符文冷却与激活窗口、贡品解密、
 *      残迹、升级）跟着一起跑。Date.now() 本身不动 —— saved_at 仍是真实时间，离线结算不会被污染。
 *
 * 存档安全：全时钟模式下，encode_save 输出前把玩家状态里那些 now_ms() 时间戳按当前偏移一次性扣回到
 * 真实时间轴，所以关掉脚本继续玩也不会出现「冷却在几小时后」的存档。
 */

(function () {
    "use strict";

    /* ================= 0. 常量与配置 ================= */

    const VERSION = "1.0.0";
    const STORE_KEY = "pe_speedhack_v1";
    const PRESETS = [0, 1, 2, 5, 10, 25, 50, 100, 250, 500];
    const MAX_SPEED = 500;
    const MAX_STEP_MS = 250;   // 单次 run_logic 的最大模拟步长，保证积分精度（大 dt 自动切片）
    const MAX_SUBSTEP = 4096;  // 单个真实 tick 内最多拆多少步，防卡死
    const REPLAY_DT_MS = 90;   // 真实 dt ≥ 90ms 视为「离线/追赶回放」，默认不乘倍速
    const NATIVE_NOW = Date.now.bind(Date);

    const DEFAULTS = {
        speed: 1,        // 当前倍速
        clock: true,     // 全时钟倍速
        replay: false,   // 追赶（离线回放）也乘倍速
        hud: true,       // 显示面板
        last_nonzero: 1, // 暂停前的倍速，用于恢复
        folded: false,
        x: null, y: null,
    };

    const cfg = load_cfg();

    let installed = false;
    let originals = null;              // { run_logic, now_ms, encode_save }
    let anchor_real = NATIVE_NOW();    // 时钟偏移锚点
    let anchor_offset = 0;

    const stats = { tick_ms: 0, calls: 0, rate: 0 };
    let panel = null;
    let hud_timer = 0;

    /* ================= 1. 配置读写 ================= */

    function clamp_speed(value) {
        const number = typeof value === "number" ? value : parseFloat(value);
        if (!isFinite(number)) return 1;
        return Math.min(MAX_SPEED, Math.max(0, number));
    }

    function load_cfg() {
        const next = Object.assign({}, DEFAULTS);
        try {
            const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
            if (raw && typeof raw === "object") Object.assign(next, raw);
        } catch (error) { /* 隐私模式/坏数据：用默认值 */ }
        next.speed = clamp_speed(next.speed);
        next.clock = next.clock !== false;
        next.replay = next.replay === true;
        next.hud = next.hud !== false;
        try {
            const params = new URLSearchParams(location.search);
            if (params.has("pe_speed")) next.speed = clamp_speed(params.get("pe_speed"));
            if (params.has("pe_clock")) next.clock = params.get("pe_clock") !== "0";
        } catch (error) { /* 老浏览器 */ }
        return next;
    }

    let save_timer = 0;
    function save_cfg() {
        if (save_timer) return;
        save_timer = setTimeout(() => {
            save_timer = 0;
            try {
                localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
            } catch (error) { /* 忽略 */ }
        }, 200);
    }

    /* ================= 2. 虚拟时钟 ================= */

    // 只有全时钟模式、且倍速 > 1 时，虚拟时间才相对真实时间超前
    function clock_factor() {
        return cfg.clock && cfg.speed > 1 ? cfg.speed - 1 : 0;
    }

    function current_offset() {
        return anchor_offset + (NATIVE_NOW() - anchor_real) * clock_factor();
    }

    function reanchor() {
        anchor_offset = current_offset();
        anchor_real = NATIVE_NOW();
    }

    /* ================= 3. 挂钩 ================= */

    function try_install(force) {
        if (installed) return true;
        if (typeof window.run_logic !== "function" || typeof window.now_ms !== "function") return false;

        const run_logic_original = window.run_logic;
        const now_ms_original = window.now_ms;
        const encode_save_original = typeof window.encode_save === "function" ? window.encode_save : null;

        // —— 3.1 逻辑步长劫持 ——
        window.run_logic = function (dt, tick_start) {
            const speed = cfg.speed;
            if (!(speed > 0) || !(dt > 0)) return;                      // 0× = 逻辑完全冻结
            const effective = (cfg.replay || dt < REPLAY_DT_MS) ? speed : 1;
            const started = performance.now();
            let total = dt * effective;
            try {
                if (total <= MAX_STEP_MS) {
                    run_logic_original.call(this, total, tick_start);
                } else {
                    // 大 dt 切片：避免「本应 5 秒的推进」被单个 5000ms 步长一步跨过去，
                    // 使得每秒速率型积分与 unleash 这类 min(1, rate*dt) 的逻辑保持正确
                    let left = total;
                    let guard = 0;
                    while (left > 1e-6 && guard++ < MAX_SUBSTEP) {
                        const step = Math.min(MAX_STEP_MS, left);
                        run_logic_original.call(this, step, tick_start);
                        left -= step;
                    }
                }
            } finally {
                const cost = performance.now() - started;
                stats.tick_ms = stats.tick_ms ? stats.tick_ms * 0.9 + cost * 0.1 : cost;
                stats.calls += 1;
            }
        };

        // —— 3.2 游戏时钟劫持（仅全时钟模式生效）——
        window.now_ms = function () {
            const base = now_ms_original.call(this);   // 追赶回放时是 sim_time，其余是 Date.now()
            if (!cfg.clock) return base;
            return base + current_offset();
        };

        // —— 3.3 存档时间戳归零，保证关掉脚本后不出现「冷却在未来」——
        if (encode_save_original) {
            window.encode_save = function () {
                const code = encode_save_original.apply(this, arguments);
                if (!cfg.clock) return code;
                const offset = current_offset();
                if (!(offset > 1000)) return code;
                try {
                    const data = JSON.parse(atob(code));
                    shift_saved_times(data.player, offset);
                    return btoa(JSON.stringify(data));
                } catch (error) {
                    return code;   // 理论上不会发生：失败就交回原样存档
                }
            };
        }

        originals = { run_logic: run_logic_original, now_ms: now_ms_original, encode_save: encode_save_original };
        installed = true;
        return true;
    }

    // 与 loop.js 的 shift_saved_times 同构，但只作用在「即将写盘的副本」上，不动活状态
    function shift_saved_times(player, offset) {
        if (!player || typeof player !== "object") return;
        const into_past = time => (typeof time === "number" && time > 0 ? Math.min(time - offset, NATIVE_NOW()) : time);
        const state = player.engine_state;
        if (state) {
            state.crystal_cooldown = into_past(state.crystal_cooldown);
            state.crystals_active_until = into_past(state.crystals_active_until);
        }
        if (player.activations && typeof player.activations === "object") {
            for (const timers of Object.values(player.activations)) {
                if (!timers) continue;
                timers.active_until = into_past(timers.active_until);
                timers.ready_at = into_past(timers.ready_at);
            }
        }
        player.air_switch_at = into_past(player.air_switch_at);
        if (player.earth_focus) player.earth_focus.switch_at = into_past(player.earth_focus.switch_at);
        if (player.water_ebb) player.water_ebb.started_at = into_past(player.water_ebb.started_at);
        if (Array.isArray(player.rune_activation_times)) {
            player.rune_activation_times = player.rune_activation_times.map(into_past);
        }
    }

    function uninstall() {
        if (!installed || !originals) return;
        window.run_logic = originals.run_logic;
        window.now_ms = originals.now_ms;
        if (originals.encode_save) window.encode_save = originals.encode_save;
        installed = false;
    }

    /* ================= 4. 控制 API ================= */

    function set_speed(value) {
        reanchor();                       // 切换瞬间重新锚定，时间不跳变
        cfg.speed = clamp_speed(value);
        if (cfg.speed > 0) cfg.last_nonzero = cfg.speed;
        save_cfg();
        paint();
    }

    function step_preset(direction) {
        const index = PRESETS.findIndex(preset => preset >= cfg.speed - 1e-9);
        const next = direction > 0
            ? PRESETS[Math.min(PRESETS.length - 1, (index < 0 ? 0 : index) + 1)]
            : PRESETS[Math.max(0, (index < 0 ? PRESETS.length : index) - 1)];
        set_speed(next);
    }

    function toggle_pause() {
        set_speed(cfg.speed > 0 ? 0 : (cfg.last_nonzero || 1));
    }

    function set_clock(enabled) {
        reanchor();                       // 开关全时钟时也不制造时间跳变
        cfg.clock = enabled !== false;
        save_cfg();
        paint();
    }

    function set_replay(enabled) {
        cfg.replay = enabled === true;
        save_cfg();
        paint();
    }

    function status() {
        return {
            version: VERSION,
            installed,
            speed: cfg.speed,
            clock: cfg.clock,
            replay: cfg.replay,
            offset_ms: Math.round(current_offset()),
            tick_ms: Math.round(stats.tick_ms * 100) / 100,
            calls_per_s: stats.rate,
        };
    }

    /* ================= 5. 面板 ================= */

    const CSS = "" +
        "#pe-speedhack{position:fixed;z-index:200;left:12px;bottom:12px;width:246px;padding:8px 10px 10px;" +
        "background:rgba(6,10,14,.92);border:2px solid #4CAF50;border-radius:4px;color:#d8e6d8;" +
        "font:12px/1.5 'Roboto Mono',ui-monospace,Consolas,monospace;box-shadow:0 6px 18px rgba(0,0,0,.55);" +
        "user-select:none;-webkit-user-select:none;}" +
        "#pe-speedhack.is-folded{width:auto;padding-bottom:8px;}" +
        "#pe-speedhack.is-folded .psh-body{display:none;}" +
        "#pe-speedhack .psh-head{display:flex;align-items:center;gap:6px;cursor:move;}" +
        "#pe-speedhack .psh-title{flex:1;letter-spacing:.06em;color:#8fce8f;font-size:11px;}" +
        "#pe-speedhack .psh-value{color:#ffd479;font-size:13px;min-width:52px;text-align:right;}" +
        "#pe-speedhack button{font:inherit;background:#0b1410;color:#cfe3cf;border:1px solid #3f6b45;" +
        "border-radius:3px;padding:1px 6px;cursor:pointer;}" +
        "#pe-speedhack button:hover{border-color:#4CAF50;color:#fff;}" +
        "#pe-speedhack button.is-on{background:#1d3a24;border-color:#4CAF50;color:#eaffe6;}" +
        "#pe-speedhack .psh-row{display:flex;align-items:center;gap:6px;margin-top:6px;}" +
        "#pe-speedhack input[type=range]{flex:1;accent-color:#4CAF50;height:14px;margin:0;}" +
        "#pe-speedhack .psh-presets{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;}" +
        "#pe-speedhack .psh-presets button{min-width:34px;padding:1px 3px;}" +
        "#pe-speedhack label{display:flex;align-items:center;gap:5px;margin-top:6px;cursor:pointer;font-size:11px;}" +
        "#pe-speedhack input[type=checkbox]{accent-color:#4CAF50;margin:0;}" +
        "#pe-speedhack .psh-stat{margin-top:7px;padding-top:6px;border-top:1px solid #21371f;" +
        "color:#7f9a80;font-size:10.5px;white-space:pre-line;}";

    function mount() {
        if (panel || !document.body || !cfg.hud) return;
        if (!try_install()) return;

        const style = document.createElement("style");
        style.id = "pe-speedhack-style";
        style.textContent = CSS;
        document.head.appendChild(style);

        panel = document.createElement("div");
        panel.id = "pe-speedhack";
        panel.setAttribute("translate", "no");
        panel.innerHTML =
            '<div class="psh-head">' +
                '<span class="psh-title">PE 加速</span>' +
                '<span class="psh-value">1×</span>' +
                '<button class="psh-fold" title="收起 / 展开">–</button>' +
            '</div>' +
            '<div class="psh-body">' +
                '<div class="psh-row"><button data-step="-1" title="降一档">−</button>' +
                    '<input type="range" class="psh-range" min="0" max="' + MAX_SPEED + '" step="1">' +
                    '<button data-step="1" title="升一档">+</button></div>' +
                '<div class="psh-presets"></div>' +
                '<label><input type="checkbox" class="psh-clock">全时钟倍速（冷却/时间锁）</label>' +
                '<label><input type="checkbox" class="psh-replay">追赶离线也按倍速</label>' +
                '<div class="psh-stat"></div>' +
            '</div>';

        const presets = panel.querySelector(".psh-presets");
        for (const preset of PRESETS) {
            const button = document.createElement("button");
            button.dataset.preset = String(preset);
            button.textContent = preset + "×";
            presets.appendChild(button);
        }

        panel.querySelector(".psh-fold").addEventListener("click", () => {
            cfg.folded = !cfg.folded;
            panel.classList.toggle("is-folded", cfg.folded);
            panel.querySelector(".psh-fold").textContent = cfg.folded ? "+" : "–";
            save_cfg();
        });

        panel.querySelector(".psh-range").addEventListener("input", event => set_speed(Number(event.target.value)));
        for (const button of panel.querySelectorAll("[data-preset]")) {
            button.addEventListener("click", () => set_speed(Number(button.dataset.preset)));
        }
        for (const button of panel.querySelectorAll("[data-step]")) {
            button.addEventListener("click", () => step_preset(Number(button.dataset.step)));
        }
        panel.querySelector(".psh-clock").addEventListener("change", event => set_clock(event.target.checked));
        panel.querySelector(".psh-replay").addEventListener("change", event => set_replay(event.target.checked));

        if (cfg.folded) {
            panel.classList.add("is-folded");
            panel.querySelector(".psh-fold").textContent = "+";
        }
        if (typeof cfg.x === "number" && typeof cfg.y === "number") {
            panel.style.left = Math.max(0, Math.min(innerWidth - 80, cfg.x)) + "px";
            panel.style.top = Math.max(0, Math.min(innerHeight - 40, cfg.y)) + "px";
            panel.style.bottom = "auto";
        }

        make_draggable(panel);
        document.body.appendChild(panel);
        paint();
        hud_timer = setInterval(paint_stats, 500);

        document.addEventListener("keydown", on_key, true);
    }

    function make_draggable(element) {
        const head = element.querySelector(".psh-head");
        let drag = null;
        head.addEventListener("pointerdown", event => {
            if (event.target.closest("button")) return;
            const rect = element.getBoundingClientRect();
            drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
            head.setPointerCapture(event.pointerId);
        });
        head.addEventListener("pointermove", event => {
            if (!drag) return;
            const x = Math.max(0, Math.min(innerWidth - 70, event.clientX - drag.dx));
            const y = Math.max(0, Math.min(innerHeight - 30, event.clientY - drag.dy));
            element.style.left = x + "px";
            element.style.top = y + "px";
            element.style.bottom = "auto";
            cfg.x = x; cfg.y = y;
        });
        head.addEventListener("pointerup", () => {
            if (!drag) return;
            drag = null;
            save_cfg();
        });
    }

    function paint() {
        if (!panel) return;
        panel.querySelector(".psh-value").textContent = (cfg.speed === 0 ? "暂停" : cfg.speed + "×");
        panel.querySelector(".psh-range").value = String(cfg.speed);
        panel.querySelector(".psh-clock").checked = cfg.clock;
        panel.querySelector(".psh-replay").checked = cfg.replay;
        for (const button of panel.querySelectorAll("[data-preset]")) {
            button.classList.toggle("is-on", Number(button.dataset.preset) === cfg.speed);
        }
        document.title = (cfg.speed === 0 ? "[暂停] " : cfg.speed > 1 ? "[" + cfg.speed + "×] " : "") + "Primordial Elements";
        paint_stats();
    }

    let rate_calls = 0;
    let rate_since = NATIVE_NOW();
    function paint_stats() {
        if (!panel) return;
        const elapsed = NATIVE_NOW() - rate_since;
        if (elapsed >= 400) {
            stats.rate = Math.round(((stats.calls - rate_calls) * 1000) / elapsed);
            rate_calls = stats.calls;
            rate_since = NATIVE_NOW();
        }
        const offset = current_offset();
        const seconds = Math.round(offset / 1000);
        const ahead = seconds > 0 ? "超前 " + format_span(seconds) : "同步";
        panel.querySelector(".psh-stat").textContent =
            "逻辑 " + (Math.round(stats.tick_ms * 100) / 100) + " ms/tick · " + stats.rate + " tick/s\n" +
            "时钟 " + ahead + (cfg.clock ? "" : "（全时钟关）");
    }

    function format_span(seconds) {
        if (seconds < 60) return seconds + "s";
        if (seconds < 3600) return Math.floor(seconds / 60) + "m";
        if (seconds < 86400) return (seconds / 3600).toFixed(1) + "h";
        return (seconds / 86400).toFixed(1) + "d";
    }

    function on_key(event) {
        if (!event.altKey || event.ctrlKey || event.metaKey) return;
        const target = event.target;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
        const key = event.key.toLowerCase();
        if (key === "arrowup" || key === "=" || key === "+") { step_preset(1); event.preventDefault(); }
        else if (key === "arrowdown" || key === "-" || key === "_") { step_preset(-1); event.preventDefault(); }
        else if (key === "0") { set_speed(1); event.preventDefault(); }
        else if (key === "p") { toggle_pause(); event.preventDefault(); }
        else if (key === "s") { toggle_hud(); event.preventDefault(); }
        else if (key === "c") { set_clock(!cfg.clock); event.preventDefault(); }
    }

    function toggle_hud() {
        cfg.hud = !cfg.hud;
        save_cfg();
        if (!cfg.hud) {
            if (hud_timer) { clearInterval(hud_timer); hud_timer = 0; }
            if (panel) { panel.remove(); panel = null; }
        } else {
            mount();
        }
    }

    /* ================= 6. 启动 ================= */

    let probe = 0;
    let waited = 0;
    function boot() {
        if (try_install()) {
            if (probe) { clearInterval(probe); probe = 0; }
            if (document.body) mount();
            else document.addEventListener("DOMContentLoaded", mount, { once: true });
            return;
        }
        waited += 100;
        if (waited > 15000) {   // 15s 还认不出游戏：撤掉自己，不留在别的页面上
            if (probe) { clearInterval(probe); probe = 0; }
            uninstall();
        }
    }

    boot();
    probe = setInterval(boot, 100);

    document.addEventListener("pagehide", () => {
        reanchor();
        try { localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); } catch (error) { /* 忽略 */ }
    });

    window.PE_SPEED = {
        version: VERSION,
        install: try_install,
        uninstall,
        status,
        set: set_speed,
        step: step_preset,
        clock: set_clock,
        replay: set_replay,
        pause: toggle_pause,
        toggle_hud,
        config: cfg,
    };
})();
