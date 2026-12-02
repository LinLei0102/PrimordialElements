"use strict";

const realm_features_element = document.getElementById("realm_features");
const core_section_element = document.getElementById("elemental_core_section");
const core_frame_element = document.getElementById("core_frame");
const core_fill_element = document.getElementById("core_fill");
const core_amount_element = document.getElementById("core_amount_value");
const core_rate_element = document.getElementById("core_rate");
const core_gathered_element = document.getElementById("core_gathered");
const core_hint_element = document.getElementById("core_hint");
const core_formula_element = document.getElementById("core_formula");
const core_frame_holder_element = document.getElementById("core_frame_holder");
const CORE_FRAME_DIR = "assets/icons/cores/";
const CORE_CAPACITY = 5e4;
const AIR_CORE_BASE_PER_SEC = 20;
const AIR_CORE_PER_TICK = 0.5;
const EARTH_CORE_BASE_PER_SEC = 20;
const EARTH_CORE_PER_CRYSTAL = 0.4;
// 20 × (1 + current Elemental Essence / 20K)^0.6
const WATER_CORE_BASE_PER_SEC = 20;
const WATER_CORE_SCALE = 2e4;
const WATER_CORE_EXPONENT = 0.6;
const get_water_core_per_sec = () => WATER_CORE_BASE_PER_SEC * Math.pow(1 + player.core_fill / WATER_CORE_SCALE, WATER_CORE_EXPONENT);
// 5 × 13 / (13 - 12 × missing share): 5/s full, 65/s empty
const FIRE_CORE_FULL_PER_SEC = 5;
const FIRE_CORE_MISSING_BOOST = 12;
const FIRE_CORE_EMPTY_PER_SEC = FIRE_CORE_FULL_PER_SEC * (1 + FIRE_CORE_MISSING_BOOST);
const CORE_HINTS = {
    air: "Fills steadily, faster with Engine ticks",
    earth: "Fills steadily, faster while crystals are active",
    water: "Fills faster the fuller it is",
    fire: "Fills faster the emptier it is",
};

function get_core_capacity() {
    return player.alignment ? (CORE_CAPACITY + get_reservation_base_capacity()) * get_infusion_capacity_multiplier()
        * get_water_shard_capacity_multiplier() * get_tribute_capacity_multiplier() * get_tribute_3_capacity_multiplier()
        * get_research_unleash_capacity_multiplier() : 0;
}

// the best pool this Cataclysm, not the current one: that drains, and a shrinking max would clamp the fill
const OVERFLOW_ROOT = 4;
const get_research_unleash_capacity_multiplier = () => is_node_researched("water_1") ? Math.pow(get_best_unleash_power_multiplier(), 1 / OVERFLOW_ROOT) : 1;

function get_earth_core_per_sec() {
    return EARTH_CORE_BASE_PER_SEC + (are_crystals_generating ? EARTH_CORE_PER_CRYSTAL * get_total_crystals() : 0);
}

// fill at which fire's rate is half its empty rate
function get_fire_core_slowdown() {
    return get_core_capacity() / FIRE_CORE_MISSING_BOOST;
}

function get_core_fill_percent() {
    const capacity = get_core_capacity();
    return capacity ? player.core_fill / capacity * 100 : 0;
}

// "/": ÷ looks like + in Roboto Mono
function get_core_formula_text() {
    const formulas = {
        air: `${AIR_CORE_BASE_PER_SEC} + ${AIR_CORE_PER_TICK} per Engine tick`,
        earth: `${EARTH_CORE_BASE_PER_SEC} + ${EARTH_CORE_PER_CRYSTAL} × crystals while crystals are active`,
        water: `${WATER_CORE_BASE_PER_SEC} × (1 + Elemental Essence / ${format_number(WATER_CORE_SCALE)})^${WATER_CORE_EXPONENT}`,
        fire: `${FIRE_CORE_FULL_PER_SEC} × ${1 + FIRE_CORE_MISSING_BOOST} / (${1 + FIRE_CORE_MISSING_BOOST} - ${FIRE_CORE_MISSING_BOOST} × ${format_number(Math.round(100 - get_core_fill_percent()))}% missing)`,
    };
    const formula = formulas[player.alignment];
    if (!formula) {
        return "";
    }
    const tribute = get_tribute_1_core_per_sec() > 0 ? ` + ${TRIBUTE_1_FIRE_CORE_PER_SEC}` : "";
    const multiplier = get_core_gain_multiplier();
    const sum = multiplier > 1 ? `(${formula}${tribute}) × ${format_number(multiplier, 2)}` : `${formula}${tribute}`;
    return `+${format_number(get_core_rate(), 2)}/s [${sum}]`;
}

const SPREADING_ROOT = 4;
const get_research_unleash_core_multiplier = () => is_node_researched("fire_1") ? Math.pow(get_unleash_power_multiplier(), 1 / SPREADING_ROOT) : 1;
const get_core_gain_multiplier = () => get_fire_shard_core_rate_multiplier() * get_tribute_3_core_multiplier() * get_ignition_multiplier()
    * get_research_unleash_core_multiplier() * get_recharge_core_multiplier();

// every fill goes through here, so its multipliers speed up all of it
function add_core_fill(amount) {
    const gain = amount > 0 ? amount * get_core_gain_multiplier() : amount;
    const before = player.core_fill;
    player.core_fill = Math.min(get_core_capacity(), player.core_fill + gain);
    player.core_gathered += Math.max(0, player.core_fill - before);
}

// the rate as if there were no cap: what a full core would still be gaining
function get_core_uncapped_rate() {
    return (get_core_base_rate() + get_tribute_core_per_sec()) * get_core_gain_multiplier();
}

on_generator_ticks(ticks => {
    if (player.alignment === "air") {
        add_core_fill(ticks * AIR_CORE_PER_TICK);
    }
});

function core_tick(dt) {
    const seconds = dt / 1000;
    switch (player.alignment) {
        case "air": // ticks add theirs in the listener above
            add_core_fill(AIR_CORE_BASE_PER_SEC * seconds);
            break;
        case "earth":
            add_core_fill(get_earth_core_per_sec() * seconds);
            break;
        case "water":
            add_core_fill(get_water_core_per_sec() * seconds);
            break;
        case "fire": {
            // fill' = r / (1 + fill / b), solved exactly: fill + fill² / 2b grows by r × seconds
            const b = get_fire_core_slowdown();
            const total = player.core_fill + player.core_fill * player.core_fill / (2 * b) + FIRE_CORE_EMPTY_PER_SEC * seconds;
            add_core_fill(b * (Math.sqrt(1 + 2 * total / b) - 1) - player.core_fill);
            break;
        }
    }
    add_core_fill(get_tribute_core_per_sec() * seconds);
}

// must match core_tick's rules
function get_core_rate() {
    if (player.core_fill >= get_core_capacity()) {
        return 0;
    }
    return get_core_uncapped_rate();
}

function get_core_base_rate() {
    switch (player.alignment) {
        case "air":
            return AIR_CORE_BASE_PER_SEC + (is_generator_running() ? AIR_CORE_PER_TICK * generator_speed : 0);
        case "earth":
            return get_earth_core_per_sec();
        case "water":
            return get_water_core_per_sec();
        case "fire":
            return FIRE_CORE_EMPTY_PER_SEC / (1 + player.core_fill / get_fire_core_slowdown());
    }
    return 0;
}

function get_core_rate_text() {
    return `+${format_number(get_core_rate(), 2)}/s`;
}

function reset_core() {
    player.core_fill = 0;
    player.core_gathered = 0;
}

let is_core_section_shown = null; // null until the first render, which shows/hides without fading

function render_core_visibility() {
    const shown = player.cataclysms > 0 && !is_cataclysm_anim_playing;
    if (shown === is_core_section_shown) {
        return;
    }
    const is_first_render = is_core_section_shown === null;
    is_core_section_shown = shown;
    realm_features_element.style.display = shown ? "" : "none";
    if (!shown) {
        hide_element(realm_features_element);
    }
    else if (is_first_render) {
        realm_features_element.style.opacity = 1;
        realm_features_element.style.visibility = "visible";
    }
    else {
        fade_in(realm_features_element);
    }
}

// liquid height (0..1) covering `share` of the round core's area, so half full looks half full.
// A level h cuts the circle at θ = 2·acos(1 − 2h), covering (θ − sin θ) / 2π of it; solved for h by bisection
function get_core_fill_height(share) {
    let low = 0;
    let high = 1;
    for (let step = 0; step < 30; step++) {
        const height = (low + high) / 2;
        const angle = 2 * Math.acos(1 - 2 * height);
        if ((angle - Math.sin(angle)) / (2 * Math.PI) < share) {
            low = height;
        }
        else {
            high = height;
        }
    }
    return (low + high) / 2;
}

function core_render() {
    render_core_visibility();
    if (!is_core_section_shown) {
        return;
    }
    const alignment = player.alignment ?? "fire";
    const core_class = "core_" + alignment;
    if (!core_section_element.classList.contains(core_class)) {
        core_section_element.classList.remove("core_fire", "core_water", "core_earth", "core_air");
        core_section_element.classList.add(core_class);
        core_frame_element.src = `${CORE_FRAME_DIR}${alignment}_core_frame.svg`;
    }
    const capacity = get_core_capacity();
    core_fill_element.style.height = capacity ? (get_core_fill_height(player.core_fill / capacity) * 100).toFixed(2) + "%" : "0%";
    set_text(core_amount_element, capacity ? `${format_number(player.core_fill)}/${format_number(capacity)}` : "");
    set_text(core_rate_element, capacity ? get_core_rate_text() : "");
    set_text(core_gathered_element, capacity && player.alignment === "water" ? `${format_number(player.core_gathered)} gathered this Cataclysm` : "");
    const hint = CORE_HINTS[player.alignment];
    set_html_if_changed(core_hint_element, hint ? `${hint}<br>Hold to unleash` : "");
    core_hint_element.hidden = !hint;
    core_frame_holder_element.classList.toggle("is_held", is_unleash_held);
    const formula_html = get_core_formula_text();
    if (formula_html !== last_core_formula_html) {
        last_core_formula_html = formula_html;
        core_formula_element.innerHTML = formula_html;
    }
    shard_bonuses_render();
}

let last_core_formula_html = null;
