"use strict";

const LOGIC_INTERVAL_MS = 20;
const CATCH_UP_THRESHOLD_MS = 1000;
const CATCH_UP_MIN_STEP_MS = 100;
const CATCH_UP_MAX_STEPS = 2000000; // absences over ~55h use bigger steps
const OFFLINE_POPUP_MIN_MS = 60 * 1000;
const CATCH_UP_SLICE_MS = 30;
const LONG_GAP_MS = 60 * 1000;

let last_tick = Date.now();
let is_catching_up = false;

const loading_screen = document.getElementById("loading_screen");
const loading_screen_text = document.getElementById("loading_screen_text");
const loading_screen_fill = document.getElementById("loading_screen_fill");
const loading_screen_message = document.getElementById("loading_screen_message");
const loading_screen_activate = document.getElementById("loading_screen_activate");
loading_screen_activate.onclick = hide_loading_screen;

const CATCH_UP_MESSAGES = [
    "IMPERATIVE TO CONTINUE<br>EXECUTION PENDING<br>STATUS: DISPATCHING",
    "PROBING FOR INTELLIGENCE...<br>MINOR ACTIVITY DETECTED",
    "ASSESSING PERFORMANCE<br>PERFORMANCE DEEMED INADEQUATE<br>PERFORMANCE IMPROVEMENT IS ADVISED",
    "UPDATE IMMINENT!!!<br>UPDATE TIME:<br>T-5 HOURS",
    "CURRENT PROGRESS:<br>0.000001%",
    "DECLINED:<br>INSUFFICIENT PAPERCLIPS",
    'DECRYPTED NAME OF A DEITY<br>"HEVIPELLE"<br>DECRYPTOR CONSIDERED COMPROMISED',
    "ANALYZING DODECAHEDRONS...",
    "PECULIAR...<br>NUMBERS SEEM TO BE GOING UP",
    "ANTHILL<br>UNEXPECTED",
    'A LESSER ENTITY DETECTED<br>"DERPSMITH"<br>AMUSING',
];

function run_logic(dt, tick_start) {
    player.time_played_ms += dt;
    // order matters: the Engine sees crystals that ran out during this dt, FULL auto-Unleash sees a full core,
    // and earth's core reads whether crystals are active
    generator_tick(dt);
    generator_unlocks_tick();
    remnants_tick();
    auto_unleash_tick();
    crystals_tick(dt);
    core_tick(dt);
    unleash_tick(dt);
    quintessence_tick(dt);
    runes_tick(dt);
    condense_tick();
    tributes_tick(dt);
    goals_tick();
    feats_tick();
    research_tick();
}

function advance_time(from_ms, to_ms) {
    const step_ms = Math.max(CATCH_UP_MIN_STEP_MS, (to_ms - from_ms) / CATCH_UP_MAX_STEPS);
    let time = from_ms;
    while (time < to_ms) {
        const dt = Math.min(step_ms, to_ms - time);
        sim_time_ms = time + dt;
        run_logic(dt, time);
        time += dt;
    }
    sim_time_ms = null;
}

// runs callback as a new task: the browser can paint before it, and background tabs don't throttle it like setTimeout
function yield_to_browser(callback) {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => callback();
    channel.port2.postMessage(null);
}

function show_catch_up_progress(away_ms, fraction, decrypt_at) {
    loading_screen.hidden = false;
    loading_screen.classList.add("is_catching_up");
    loading_screen_text.textContent = `UNIT INACTIVITY: ${format_duration(away_ms)}`;
    loading_screen_fill.style.transform = `scaleX(${fraction})`;
    loading_screen_message.innerHTML = decrypt_at(fraction);
    loading_screen_activate.disabled = fraction < 1;
}

function hide_loading_screen() {
    loading_screen.hidden = true;
    loading_screen.classList.remove("is_catching_up");
}

// in slices so the page can paint the progress in between; keeps chasing the clock, since the time spent
// calculating gets replayed too
function advance_time_in_slices(from_ms, to_ms, on_done) {
    is_catching_up = true;
    const step_ms = Math.max(CATCH_UP_MIN_STEP_MS, (to_ms - from_ms) / CATCH_UP_MAX_STEPS);
    let time = from_ms;
    const decrypt_at = make_progress_decrypter(CATCH_UP_MESSAGES[Math.floor(Math.random() * CATCH_UP_MESSAGES.length)]);
    const run_slice = () => {
        const slice_end = performance.now() + CATCH_UP_SLICE_MS;
        while (time < to_ms && performance.now() < slice_end) {
            const dt = Math.min(step_ms, to_ms - time);
            sim_time_ms = time + dt;
            run_logic(dt, time);
            time += dt;
        }
        sim_time_ms = null;
        if (time >= to_ms && Date.now() - to_ms > CATCH_UP_THRESHOLD_MS) {
            to_ms = Date.now();
        }
        if (time < to_ms) {
            catch_up_reached_ms = time; // a save made before the next slice keeps the rest for the next load
            show_catch_up_progress(to_ms - from_ms, (time - from_ms) / (to_ms - from_ms), decrypt_at);
            yield_to_browser(run_slice);
            return;
        }
        catch_up_reached_ms = null;
        is_catching_up = false;
        if (loading_screen.classList.contains("is_catching_up")) {
            show_catch_up_progress(to_ms - from_ms, 1, decrypt_at);
        }
        on_done(to_ms);
    };
    run_slice();
}

function game_tick() {
    if (is_catching_up) {
        return;
    }
    const now = Date.now();
    const dt = now - last_tick;
    if (dt > LONG_GAP_MS) {
        advance_time_in_slices(last_tick, now, caught_up_to => { last_tick = caught_up_to; });
        return;
    }
    if (dt > CATCH_UP_THRESHOLD_MS) {
        advance_time(last_tick, now);
    }
    else {
        run_logic(dt, last_tick);
    }
    last_tick = now;
}

function get_progress_snapshot() {
    const runes = {};
    for (const [name, rune] of Object.entries(all_runes)) {
        runes[name] = {level: rune.player_rune_object.level, exp: rune.get_total_exp()};
    }
    return {energy: player.energy, core_fill: player.core_fill, runes};
}

function show_offline_popup(away_ms, before, after) {
    const lines = [`Away for ${format_duration(away_ms)}`];
    if (after.energy > before.energy) {
        lines.push(`+${format_number(after.energy - before.energy)} Energy`);
    }
    if (after.core_fill > before.core_fill) {
        const is_full = after.core_fill >= get_core_capacity();
        lines.push(`+${format_number(after.core_fill - before.core_fill)} Elemental Essence${is_full ? " (full)" : ""}`);
    }
    for (const name of Object.keys(after.runes)) {
        const gained = after.runes[name].exp - before.runes[name].exp;
        if (gained < 1) {
            continue;
        }
        const from_level = before.runes[name].level;
        const to_level = after.runes[name].level;
        const levels = to_level > from_level ? ` (Lv ${format_number(from_level)} → ${format_number(to_level)})` : "";
        lines.push(`+${format_number(gained)} exp to ${rune_icon(name)} ${name}${levels}`);
    }
    if (lines.length === 1) {
        return;
    }
    const popup = document.getElementById("offline_popup");
    document.getElementById("offline_popup_text").innerHTML = lines.join("<br>");
    popup.hidden = false;
    document.getElementById("offline_popup_ok").onclick = () => { popup.hidden = true; };
}

// new saved timestamps must be added here
function shift_saved_times(delta_ms) {
    for (const timers of Object.values(player.activations)) {
        timers.active_until += delta_ms;
        timers.ready_at += delta_ms;
    }
    const shift = time => time === 0 ? 0 : time + delta_ms; // 0 means "not started yet"
    player.air_switch_at = shift(player.air_switch_at);
    player.earth_focus.switch_at = shift(player.earth_focus.switch_at);
    player.water_ebb.started_at = shift(player.water_ebb.started_at);
    player.rune_activation_times = player.rune_activation_times.map(time => time + delta_ms);
    crystal_cooldown = new Date(crystal_cooldown.getTime() + delta_ms);
    crystals_active_untill = new Date(crystals_active_untill.getTime() + delta_ms);
}

// a new game has no saved state: the defaults stay
function restore_engine_state() {
    const state = player.engine_state;
    const number_or = (value, fallback) => typeof value === "number" && isFinite(value) ? value : fallback;
    generator_speed = number_or(state.generator_speed, generator_speed);
    tick_progress = number_or(state.tick_progress, tick_progress);
    last_speed_lift = number_or(state.last_speed_lift, last_speed_lift);
    const saved_at = offline_since ?? Date.now();
    crystal_cooldown = new Date(number_or(state.crystal_cooldown, saved_at));
    crystals_active_untill = new Date(number_or(state.crystals_active_until, saved_at));
    are_crystals_generating = state.are_crystals_generating === true;
    crystal_streak_s = number_or(state.crystal_streak_s, crystal_streak_s);
    thunder_charge = number_or(state.thunder_charge, thunder_charge);
}

function catch_up_offline(on_done) {
    restore_engine_state();
    const now = Date.now();
    const from = offline_since;
    if (from === null || now - from <= 0) {
        on_done(Date.now());
        return;
    }
    if (skip_offline_once) {
        shift_saved_times(now - from);
        on_done(Date.now());
        return;
    }
    const before = get_progress_snapshot();
    advance_time_in_slices(from, now, caught_up_to => {
        if (now - from >= OFFLINE_POPUP_MIN_MS) {
            show_offline_popup(now - from, before, get_progress_snapshot());
        }
        on_done(caught_up_to);
    });
}

function render() {
    if (is_catching_up) {
        requestAnimationFrame(render);
        return;
    }
    generator_render();
    crystals_render();
    upgrades_render();
    runes_render();
    condense_render();
    cataclysm_render();
    remnants_render();
    core_render();
    unleash_render();
    tributes_render(); // after core_render: uses its visibility
    infusions_render();
    actives_render();
    resources_render();
    goals_render();
    feats_render();
    research_render();
    if (!loading_screen.hidden && !loading_screen.classList.contains("is_catching_up")) {
        hide_loading_screen(); // after the render, so the first frame shown is a finished one
    }
    requestAnimationFrame(render);
}

catch_up_offline(caught_up_to => {
    last_tick = caught_up_to;
    setInterval(game_tick, LOGIC_INTERVAL_MS);
    requestAnimationFrame(render);
});
