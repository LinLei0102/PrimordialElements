"use strict";

const SHARD_PERCENT_PER = 10;
const WATER_SHARD_PERCENT_PER = 20;
const EARTH_SHARD_FREE_CRYSTALS = 2;

const shard_bonus_section_element = document.getElementById("shard_bonuses");
const shard_bonus_element = document.getElementById("shard_bonuses_list");

const get_shard_count = name => player.elemental_shards[name] ?? 0;
const get_shard_percent_multiplier = name => 1 + SHARD_PERCENT_PER / 100 * get_shard_count(name);

const get_fire_shard_core_rate_multiplier = () => get_shard_percent_multiplier("fire");
const get_water_shard_capacity_multiplier = () => 1 + WATER_SHARD_PERCENT_PER / 100 * get_shard_count("water");
const get_air_shard_speed_multiplier = () => get_shard_percent_multiplier("air");
const get_earth_shard_free_crystals = () => EARTH_SHARD_FREE_CRYSTALS * get_shard_count("earth");

const SHARD_RUNE_EXP_BASE = 1.2;
const get_shard_rune_exp_multiplier = name => Math.pow(SHARD_RUNE_EXP_BASE, get_shard_count(name));

const SHARD_BONUS_TEXTS = {
    fire: {per: SHARD_PERCENT_PER, unit: "%", label: "Core Essence/sec"},
    earth: {per: EARTH_SHARD_FREE_CRYSTALS, unit: "", label: "free crystals"},
    air: {per: SHARD_PERCENT_PER, unit: "%", label: "ticks/sec"},
    water: {per: WATER_SHARD_PERCENT_PER, unit: "%", label: "max Core Essence"},
};

function get_shard_bonus_text_html(name) {
    const bonus = SHARD_BONUS_TEXTS[name];
    return `${elemental_shard_icon(name)}: +${bonus.per * get_shard_count(name)}${bonus.unit} ${bonus.label}, ×${format_number(get_shard_rune_exp_multiplier(name), 2)} ${rune_icon(name)} exp`;
}

function get_shard_bonus_bracket_html(name) {
    const bonus = SHARD_BONUS_TEXTS[name];
    return `[${elemental_shard_icon(name)} × ${bonus.per}${bonus.unit}, ${SHARD_RUNE_EXP_BASE}^${elemental_shard_icon(name)}]`;
}

// top bar popup: one effect per line, each with its own formula
function get_shard_bonus_html(name) {
    const bonus = SHARD_BONUS_TEXTS[name];
    const icon = elemental_shard_icon(name);
    return `${icon}: +${bonus.per * get_shard_count(name)}${bonus.unit} ${bonus.label} [${icon} × ${bonus.per}${bonus.unit}]`
        + `<br>×${format_number(get_shard_rune_exp_multiplier(name), 2)} ${rune_icon(name)} exp [${SHARD_RUNE_EXP_BASE}^${icon}]`;
}

function get_shard_scaling_html(name) {
    const bonus = SHARD_BONUS_TEXTS[name];
    return `+${bonus.per} × ${elemental_shard_icon(name)}${bonus.unit} ${bonus.label}, ×${SHARD_RUNE_EXP_BASE}^${elemental_shard_icon(name)} ${rune_icon(name)} exp`;
}

let last_shard_bonus_html = null;

let is_shard_bonus_section_shown = null; // null until the first render, which shows/hides without fading

function render_shard_bonus_visibility() {
    const shown = Object.values(player.elemental_shards).some(count => count > 0); // not ALIGNMENTS: cataclysm.js loads later
    if (shown === is_shard_bonus_section_shown) {
        return;
    }
    const is_first_render = is_shard_bonus_section_shown === null;
    is_shard_bonus_section_shown = shown;
    shard_bonus_section_element.hidden = !shown;
    if (!shown) {
        hide_element(shard_bonus_section_element);
    }
    else if (is_first_render) {
        shard_bonus_section_element.style.opacity = 1;
        shard_bonus_section_element.style.visibility = "visible";
    }
    else {
        fade_in(shard_bonus_section_element);
    }
}

// at load too: shard_bonuses_render runs from core_render, which waits for the first Cataclysm, but the CATACLYSM
// tab (and this row in it) is visible before that
render_shard_bonus_visibility();

function shard_bonuses_render() {
    render_shard_bonus_visibility();
    const html = ALIGNMENTS.map(name =>
        `<p class="shard_bonus">${get_shard_bonus_text_html(name)}<span class="hover_hint">${get_shard_bonus_bracket_html(name)}</span></p>`).join("");
    if (html !== last_shard_bonus_html) {
        last_shard_bonus_html = html;
        shard_bonus_element.innerHTML = html;
    }
}
