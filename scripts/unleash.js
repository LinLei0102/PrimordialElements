"use strict";

// Power ×(1 + u^UNLEASH_EXPONENT), u = unleashed / UNLEASH_SCALE. The pool drains a flat B per second plus half of
// itself every H seconds: dU/dt = −(B + kU), k = ln 2 / H
const UNLEASH_POUR_PER_SEC = 0.25;
const UNLEASH_SCALE = 1e3;
const UNLEASH_EXPONENT = 0.7;
const UNLEASH_BASE_DRAIN_PER_SEC = 100; // B
const UNLEASH_BASE_HALF_LIFE_S = 30; // H
const FIRE_UNLEASH_ACTIVATIONS_DIVISOR = 10;
const get_fire_tribute_5_multiplier = () => 1 + Math.log10(1 + player.total_rune_activations / FIRE_UNLEASH_ACTIVATIONS_DIVISOR);
const FIRE_TRIBUTE_5_FORMULA = `×(1 + log10(1 + all time rune activations / ${FIRE_UNLEASH_ACTIVATIONS_DIVISOR}))`;
const WATER_UNLEASH_CORE_BASE = 5e4;
const WATER_UNLEASH_LOG_BASE = 3;
const EARTH_UNLEASH_POWER_UPGRADES_PER_DOUBLING = 200;
const AIR_UNLEASH_TICKS_DIVISOR = 200;
const get_air_tribute_5_multiplier = () => 1 + Math.sqrt(generator_speed / AIR_UNLEASH_TICKS_DIVISOR);
const AIR_TRIBUTE_5_FORMULA = `×(1 + √(ticks/sec / ${AIR_UNLEASH_TICKS_DIVISOR}))`;
function get_tribute_5_pour_multiplier() {
    if (has_tribute_reward("fire", 4)) {
        return get_fire_tribute_5_multiplier();
    }
    return has_tribute_reward("air", 4) ? get_air_tribute_5_multiplier() : 1;
}

const unleash_section_element = document.getElementById("unleash_section");
const unleash_button = document.getElementById("unleash_button");
const unleash_text_element = document.getElementById("unleash_text");
let is_unleash_held = false;

const UNLEASH_MIN_ESSENCE = 1000;
const is_unleash_available = () => Boolean(player.alignment);
const can_unleash = () => is_unleash_available() && player.core_fill >= UNLEASH_MIN_ESSENCE;

const UNLEASH_HINT = `Hold to pour Elemental Essence into the realm<br>` +
    `Pours ${UNLEASH_POUR_PER_SEC * 100}% of your current Elemental Essence per second`;
const UNLEASH_LOCKED_HINT = `Reach ${format_number(UNLEASH_MIN_ESSENCE)} Essence first`;

// no hint in the actives panel: its scrolling list would clip it
function setup_unleash_button(button, has_hint = true, allow_mouseover = true) {
    if (has_hint) {
        button.insertAdjacentHTML("beforeend", `<span class="hover_hint unleash_hint">${UNLEASH_HINT}</span>`);
    }
    button.addEventListener("mousedown", () => { is_unleash_held = can_unleash(); });
    button.addEventListener("touchstart", () => { is_unleash_held = can_unleash(); });
    for (const event_name of ["mouseup", "mouseleave", "touchend", "touchcancel"]) {
        button.addEventListener(event_name, () => { is_unleash_held = false; });
    }
    if (allow_mouseover) {
        add_mouseover_hold(button, () => { is_unleash_held = can_unleash(); }, () => { is_unleash_held = false; });
    }
}
setup_unleash_button(unleash_button);
setup_unleash_button(document.getElementById("elemental_core"), false, false);

const get_unleashed_units = () => player.unleashed / UNLEASH_SCALE;

// Confluence: exponent + GAIN × h / (h + HALF), h = hours in this Cataclysm
const CONFLUENCE_EXPONENT_GAIN = 0.045;
const CONFLUENCE_HALF_HOURS = 2;
const get_cataclysm_hours = () => Math.max(0, now_ms() - player.cataclysm_started_at) / 3.6e6;
const get_unleash_exponent = () => {
    if (!is_node_researched("merge_2")) {
        return UNLEASH_EXPONENT;
    }
    const hours = get_cataclysm_hours();
    return UNLEASH_EXPONENT + CONFLUENCE_EXPONENT_GAIN * hours / (hours + CONFLUENCE_HALF_HOURS);
};
const get_unleash_power_multiplier = () => 1 + Math.pow(get_unleashed_units(), get_unleash_exponent());
// the best pool this Cataclysm, so Overflow never shrinks as the pool drains
const get_best_unleash_power_multiplier = () => 1 + Math.pow(player.best_unleashed / UNLEASH_SCALE, get_unleash_exponent());
const get_research_unleash_exp_multiplier = () => is_node_researched("origin") ? Math.sqrt(get_unleash_power_multiplier()) : 1;
const TRIBUTE_5_DURATION_FACTORS = {
    water: () => 1 + Math.log(Math.max(1, get_core_capacity() / WATER_UNLEASH_CORE_BASE)) / Math.log(WATER_UNLEASH_LOG_BASE),
    earth: () => 1 + get_power_upgrade_count() / EARTH_UNLEASH_POWER_UPGRADES_PER_DOUBLING,
};
const TRIBUTE_5_DURATION_FORMULAS = {
    water: `×(1 + log₃(max Elemental Essence / ${format_number(WATER_UNLEASH_CORE_BASE)}))`,
    earth: `×(1 + Power upgrades / ${EARTH_UNLEASH_POWER_UPGRADES_PER_DOUBLING})`,
};
// slows both parts of the drain: B ÷ this, H × this
function get_unleash_duration_multiplier() {
    return Object.entries(TRIBUTE_5_DURATION_FACTORS).reduce(
        (total, [alignment, factor]) => total * (has_tribute_reward(alignment, 4) ? factor() : 1), 1);
}
const get_unleash_half_life_s = () => UNLEASH_BASE_HALF_LIFE_S * get_unleash_duration_multiplier();
const get_unleash_flat_drain_per_sec = () => UNLEASH_BASE_DRAIN_PER_SEC / get_unleash_duration_multiplier();

// dU/dt = −(B + kU) solved exactly: U + B/k shrinks by e^(−kt)
function get_unleash_drained(unleashed, seconds) {
    const k = Math.LN2 / get_unleash_half_life_s();
    const offset = get_unleash_flat_drain_per_sec() / k;
    return Math.max(0, (unleashed + offset) * Math.exp(-k * seconds) - offset);
}

// until it's all drained, if nothing changes
function get_unleash_seconds_left() {
    const k = Math.LN2 / get_unleash_half_life_s();
    const offset = get_unleash_flat_drain_per_sec() / k;
    return Math.log((player.unleashed + offset) / offset) / k;
}

// for display, at the current fill; unleash() itself splits a pour by where it comes from
function get_unleash_pour_multiplier() {
    let multiplier = get_tribute_5_pour_multiplier();
    if (has_upgrade("fire_up002") && player.core_fill < THERMAL_PRESSURE_CORE_SHARE * get_core_capacity()) {
        multiplier *= get_thermal_pressure_unleash_multiplier();
    }
    if (has_upgrade("water_up002") && player.core_fill > (1 - HIGH_TIDE_CORE_SHARE) * get_core_capacity()) {
        multiplier *= get_high_tide_unleash_multiplier();
    }
    return multiplier;
}

// amount: taken from the top of the Core (call before lowering core_fill). Thermal Pressure and High Tide count
// only the part of the pour from their band
function unleash(amount) {
    if (amount <= 0) {
        return;
    }
    const capacity = get_core_capacity();
    const top = player.core_fill;
    const bottom = top - amount;
    const overlap = (low, high) => Math.max(0, Math.min(top, high) - Math.max(bottom, low));
    let counted = amount;
    if (has_upgrade("fire_up002")) {
        counted += overlap(0, THERMAL_PRESSURE_CORE_SHARE * capacity) * (get_thermal_pressure_unleash_multiplier() - 1);
    }
    if (has_upgrade("water_up002")) {
        counted += overlap((1 - HIGH_TIDE_CORE_SHARE) * capacity, capacity) * (get_high_tide_unleash_multiplier() - 1);
    }
    player.unleashed += counted * get_tribute_5_pour_multiplier();
    player.best_unleashed = Math.max(player.best_unleashed, player.unleashed);
}

const AUTO_UNLEASH_MODES = ["off", "asap", "full"];
const AUTO_UNLEASH_FULL_PERCENTS = ["10", "25", "100"];
const has_auto_unleash = () => has_remnant_upgrade("automate_4");
const get_auto_unleash_mode = () => has_auto_unleash() ? player.auto_unleash_mode : "off";

// runs before the core fills this tick, so FULL sees a full core
function auto_unleash_tick() {
    const mode = get_auto_unleash_mode();
    const capacity = get_core_capacity();
    if (mode === "off" || !is_unleash_available() || is_unleash_held || !capacity || player.core_fill <= 0) {
        return;
    }
    if (mode === "full" && player.core_fill < capacity) {
        return;
    }
    const amount = mode === "full" ? capacity * Number(player.auto_unleash_full_percent) / 100 : player.core_fill;
    unleash(amount);
    player.core_fill -= amount;
}

const auto_unleash_mode_toggles = [];

function create_auto_unleash_mode_toggle() {
    const toggle = document.createElement("div");
    toggle.className = "auto_buy_toggle auto_buy_toggle_inline unleash_auto_toggle";
    toggle.setAttribute("role", "radiogroup");
    toggle.setAttribute("aria-label", "Auto-Unleash");
    toggle.innerHTML = `AUTO<span class="auto_buy_modes">` +
        AUTO_UNLEASH_MODES.map(mode => `<button type="button" class="auto_buy_mode" role="radio" data-mode="${mode}">${mode.toUpperCase()}</button>`).join("") +
        `</span><span class="auto_buy_modes auto_unleash_percents" role="radiogroup" aria-label="FULL unleashes">` +
        AUTO_UNLEASH_FULL_PERCENTS.map(percent => `<button type="button" class="auto_buy_mode" role="radio" data-percent="${percent}">${percent}%</button>`).join("") +
        `</span>`;
    for (const button of toggle.querySelectorAll(".auto_buy_mode")) {
        button.onclick = () => {
            if (button.dataset.mode) {
                player.auto_unleash_mode = button.dataset.mode;
            }
            else {
                player.auto_unleash_full_percent = button.dataset.percent;
            }
            render_auto_unleash_mode_toggles();
        };
    }
    paint_auto_unleash_mode_toggle(toggle); // not in the page yet, so render_auto_unleash_mode_toggles would drop it
    auto_unleash_mode_toggles.push(toggle);
    return toggle;
}

function paint_auto_unleash_mode_toggle(toggle) {
    toggle.hidden = !has_auto_unleash();
    toggle.querySelector(".auto_unleash_percents").hidden = player.auto_unleash_mode !== "full";
    for (const button of toggle.querySelectorAll(".auto_buy_mode")) {
        const is_selected = button.dataset.mode
            ? button.dataset.mode === player.auto_unleash_mode
            : button.dataset.percent === player.auto_unleash_full_percent;
        button.classList.toggle("is_selected", is_selected);
        button.setAttribute("aria-checked", is_selected);
    }
}

function render_auto_unleash_mode_toggles() {
    // the actives panel rebuilds its list: drop the copies it threw away
    for (let i = auto_unleash_mode_toggles.length - 1; i >= 0; i--) {
        if (!auto_unleash_mode_toggles[i].isConnected) {
            auto_unleash_mode_toggles.splice(i, 1);
        }
    }
    auto_unleash_mode_toggles.forEach(paint_auto_unleash_mode_toggle);
}

unleash_button.after(create_auto_unleash_mode_toggle());

// drain first, then pour: the drain is exact for any dt
function unleash_tick(dt) {
    if (player.unleashed > 0) {
        player.unleashed = get_unleash_drained(player.unleashed, dt / 1000);
    }
    if (is_unleash_held && is_unleash_available()) {
        const amount = player.core_fill * Math.min(1, UNLEASH_POUR_PER_SEC * dt / 1000);
        unleash(amount);
        player.core_fill -= amount;
    }
}

function reset_unleash() {
    player.unleashed = 0;
    player.best_unleashed = 0;
    is_unleash_held = false;
}

// has_hint: the hover formula; not in the actives panel, whose scrolling list would clip it
function get_unleash_text(has_hint = false) {
    // always 3 lines (style.css reserves their height), so growing numbers wrap instead of moving the layout
    const pour_multiplier = get_unleash_pour_multiplier();
    const has_exp_boost = is_node_researched("origin");
    const exp_text = has_exp_boost ? `, ×${format_number(get_research_unleash_exp_multiplier(), 2)} rune exp` : "";
    const has_core_boost = is_node_researched("fire_1");
    const core_text = has_core_boost ? `, ×${format_number(get_research_unleash_core_multiplier(), 2)} Essence gain` : "";
    let text = player.unleashed > 0
        ? `Unleashed ${format_number(player.unleashed)}, ${format_duration(get_unleash_seconds_left() * 1000)} left<br>` +
            `×${format_number(get_unleash_power_multiplier(), 2)} Power${exp_text}${core_text}`
        : "Nothing unleashed<br>&nbsp;";
    text += pour_multiplier > 1 ? `<br>×${format_number(pour_multiplier, 2)} all Essence unleashed` : "<br>&nbsp;";
    if (!has_hint) {
        return text;
    }
    const scale = format_number(UNLEASH_SCALE);
    const exp_formula = has_exp_boost ? "Rune exp ×√(Power multiplier)<br>" : "";
    const core_formula = has_core_boost ? `Elemental Essence gain ×(Power multiplier)^(1/${SPREADING_ROOT})<br>` : "";
    return text + `<span class="hover_hint">Power ×(1 + (Unleashed / ${scale})^${format_number(get_unleash_exponent(), 3)})<br>${exp_formula}${core_formula}` +
        `Drains ${format_number(get_unleash_flat_drain_per_sec(), 1)}/s + half every ${format_number(get_unleash_half_life_s(), 1)}s</span>`;
}

function unleash_render() {
    render_auto_unleash_mode_toggles();
    unleash_section_element.hidden = !is_unleash_available();
    if (unleash_section_element.hidden) {
        return;
    }
    unleash_button.classList.toggle("is_held", is_unleash_held);
    unleash_button.disabled = !can_unleash() && !is_unleash_held;
    set_html_if_changed(unleash_button.querySelector(".unleash_hint"), unleash_button.disabled ? UNLEASH_LOCKED_HINT : UNLEASH_HINT);
    set_html_if_changed(unleash_text_element, get_unleash_text(true));
}
