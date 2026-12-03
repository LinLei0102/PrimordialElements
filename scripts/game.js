"use strict";

const player = {
    energy: 0,
    increments_bought: 0,
    max_speed_bought: 0,
    start_speed_bought: 0, // Acceleration upgrades
    crystals_bought: 0,
    extra_crystals: 0,
    current_goal: null,
    unlocked_goals: [],
    decrypted_goals: [],
    bought_upgrades: [],
    buy_max_unlocked: false,
    runes: {
        fire: {level: 0, progress: 0, revealed_effects: 0},
        earth: {level: 0, progress: 0, revealed_effects: 0},
        water: {level: 0, progress: 0, revealed_effects: 0},
        air: {level: 0, progress: 0, revealed_effects: 0},
    },
    air_target: "air",
    air_switch_at: 0,
    air_next_target: null,
    activations: {}, // {effect_id: {active_until, ready_at}} in ms
    crystal_skip_primed: 0,
    air_rush_uses: 0,
    water_ebb: {started_at: 0, half_period_s: 0},
    cataclysm_started_at: Date.now(),
    rune_activation_times: [], // last 10s only
    total_rune_activations: 0, // never reset
    cataclysm_rune_activations: 0,
    empty_shards: 0,
    has_condensed: false, // never reset
    study_target: null,
    auto_active: null, // kept through Cataclysm
    auto_unleash_mode: "off",
    auto_unleash_full_percent: "100",
    max_energy_this_reset: 0, // since the last Compress
    max_energy_this_cataclysm: 0, // kept through Compress
    energy_earned_this_cataclysm: 0, // never lowered by spending
    elemental_shards: {fire: 0, earth: 0, air: 0, water: 0}, // never reset
    realm_remnants: 0, // never reset
    total_realm_remnants: 0, // all-time gained, never reduced
    remnant_upgrades: [], // never reset
    seen_affordable_remnants: [], // no notification dot for these
    researched_nodes: [], // never reset
    revealed_research: [], // never reset
    decrypted_research: [], // never reset
    all_time_best: {energy_in_cataclysm: 0, ticks_per_sec: 0, rune_levels: {fire: 0, earth: 0, air: 0, water: 0}, first_compress_shards: 0, crystals: 0, max_core: 0}, // never reset
    auto_buy: {power: false, max_speed: false, min_speed: false, crystals: false, upgrades: false, infusions: false},
    feats: [], // never reset
    // true until the first cataclysm() clears it, so the run before the first Cataclysm never counts for Self Control
    bought_basics_this_cataclysm: true,
    decrypted_feats: [], // never reset
    earth_focus: {target: "earth", switch_at: 0},
    alignment: null,
    // stats, never reset
    time_played_ms: 0,
    cataclysms: 0,
    cataclysms_by_alignment: {fire: 0, earth: 0, air: 0, water: 0},
    condenses: 0,
    core_fill: 0,
    core_gathered: 0, // never lowered by unleashing
    unleashed: 0,
    best_unleashed: 0,
    quintessence: 0, // never reset
    infusion_levels: {empower: 0, quicken: 0, expand: 0, etch: 0, recharge: 0}, // never reset
    tributes: [0, 0, 0, 0, 0], // kept through Compress, cleared by Cataclysm
    tributes_unlocked: {fire: 0, earth: 0, air: 0, water: 0}, // never reset
    engine_state: {}, // ticks/sec and crystal timers, copied in by save.js and back out by loop.js
};
load_saved_game(); // before anything below reads player

// every Energy gain goes through here; spending doesn't lower energy_earned_this_cataclysm
function gain_energy(amount) {
    player.energy += amount;
    player.energy_earned_this_cataclysm += amount;
}

const resource_interfaces = {
    "Energy": {
        get_value: function(){return player.energy},
        add: function(value){gain_energy(value);},
        subtract: function(value){player.energy -= value;},
        multiply: function(value){player.energy *= value;},
        divide: function(value){player.energy /= value;},
    },
    "Crystals": {
        get_value: function(){return player.crystals_bought},
        add: function(value){player.crystals_bought += value;},
        subtract: function(value){player.crystals_bought -= value;},
        multiply: function(value){player.crystals_bought *= value;},
        divide: function(value){player.crystals_bought /= value;},
    },
    "Rune Levels": {
        get_value: function(){
            return Object.values(player.runes).reduce((sum, rune) => sum + rune.level, 0);
        },
    },
}

class ResourceRequirement{
    constructor(name, value){
        this.name = name;
        this.value = value;
    }

    check() {
        return resource_interfaces[this.name].get_value() >= this.value;
    }
}

const POWER_UPGRADE_SCALING = 1.17;

const farm_button = document.getElementById("farm_button");
const farm_speed_element = document.getElementById("speed");
const increment_upgrade_button = document.getElementById("increment_upgrade_button");
const increment_upgrade_cost_object = document.getElementById("increment_upgrade_cost");
const increment_upgrade_value_object = document.getElementById("increment_upgrade_value");
const energy_number_object = document.getElementById("energy_number");
const production_value_object = document.getElementById("production_value");
const power_production_element = document.getElementById("power_production");
const power_upgrades_bought_object = document.getElementById("power_upgrades_bought");
const power_buy_max_button = document.getElementById("power_buy_max_button");
const power_buy_max_count_element = document.getElementById("power_buy_max_count");
const power_buy_max_noun_element = document.getElementById("power_buy_max_noun");
const power_buy_max_cost_element = document.getElementById("power_buy_max_cost");

const BUY_MAX_UNLOCK_ENERGY = 100;

const BASE_POWER = 1;

// free Power upgrades count everywhere bought ones do except the Power upgrade's own price; Empower multiplies the
// whole count, bought and free
function get_free_power_upgrades() {
    const free = get_earth_free_power_upgrades() + get_feat_free_power_upgrades();
    return free + Math.floor((player.increments_bought + free) * (get_empower_power_upgrade_multiplier() - 1));
}
const get_power_upgrade_count = () => player.increments_bought + get_free_power_upgrades();

function get_generation_value() {
    let generation_value = BASE_POWER;
    generation_value += get_per_increment_value() * get_power_upgrade_count();
    generation_value *= get_fire_power_multiplier() * get_water_power_multiplier() * get_earth_power_multiplier() * get_air_power_multiplier();
    generation_value *= get_attunement_power_multiplier();
    generation_value *= get_tribute_1_power_multiplier();
    generation_value *= get_unleash_power_multiplier();
    generation_value *= get_feat_power_multiplier();

    return generation_value;
}

function get_per_increment_value() {
    let increment_upgrade_value = 1;

    if (player.bought_upgrades.includes("up001")) {
        increment_upgrade_value += get_current_upgrade_effect("up001");
    }

    return increment_upgrade_value;
}

function get_increment_upgrade_cost() {
    return 10 * Math.pow(POWER_UPGRADE_SCALING, player.increments_bought);
}

// `ticks` is usually 1 but can be large (offline catch-up), so listeners must scale by it
const generator_tick_listeners = [];
function on_generator_ticks(listener) {
    generator_tick_listeners.push(listener);
}

function run_generator_ticks(ticks) {
    gain_energy(get_generation_value() * ticks);
    for (const listener of generator_tick_listeners) {
        listener(ticks);
    }
}

function increase_increment()
{
    const cost = get_increment_upgrade_cost();
    if (player.energy < cost) {
        return;
    }
    player.energy -= cost;
    mark_basic_purchase();
    player.increments_bought += 1;
}
set_buy_button(increment_upgrade_button, increase_increment);

// ceil: never show a price you can't pay yet
function format_energy_cost(cost) {
    return format_number(Math.ceil(cost)) + " Energy";
}

function get_buy_max_preview(first_cost, scaling) {
    let count = 0;
    let total_cost = 0;
    const cost_of = n => first_cost * Math.pow(scaling, n);
    while (player.energy - total_cost >= cost_of(count)) {
        total_cost += cost_of(count);
        count += 1;
    }
    return {count, total_cost};
}

function buy_max_power_upgrades() {
    while (player.energy >= get_increment_upgrade_cost()) {
        increase_increment();
    }
}
power_buy_max_button.onclick = buy_max_power_upgrades;

if (!player.buy_max_unlocked) {
    hide_element(power_buy_max_button);
}

function generator_unlocks_tick() {
    if (!player.buy_max_unlocked && player.energy >= BUY_MAX_UNLOCK_ENERGY) {
        player.buy_max_unlocked = true;
        fade_in(power_buy_max_button);
    }
}

// Powered, the speed ramps toward the max; unpowered, it idles at the min.
// A lift raises the max and current speed together; when it ends, the decay brings the speed down.

const BASE_MAX_SPEED = 10;
const BASE_MIN_SPEED = 1;
const SPEED_DECAY_BASE = 1;
const SPEED_DECAY_PER_GAP = 1.3;
const UNPOWERED_DECAY_MULTIPLIER = 2;
const UNPOWERED_GRACE_DECAY_MULTIPLIER = 0.05;
const UNPOWERED_DECAY_EASE_START_MS = 660;
const UNPOWERED_DECAY_EASE_END_MS = 2000;

const MAX_SPEED_UPGRADE_BASE_COST = 1e3;
const MIN_SPEED_UPGRADE_BASE_COST = 2e3;
const SPEED_UPGRADE_SCALING = 10;
const MAX_SPEED_PER_UPGRADE = 1;
const ACCELERATION_MULTIPLIER_PER_UPGRADE = 1.5;

// free max upgrades count everywhere bought ones do except the max upgrade's own price
const get_momentum_free_max_speed_upgrades = () => is_node_researched("air_1") ? player.start_speed_bought : 0;
const get_alteration_free_max_speed_upgrades = () => has_upgrade("air_up003") ? get_total_infusion_levels() : 0;
const get_free_max_speed_upgrades = () => get_momentum_free_max_speed_upgrades() + get_alteration_free_max_speed_upgrades();
const get_max_speed_upgrade_count = () => player.max_speed_bought + get_free_max_speed_upgrades();

function get_max_speed_upgrade_cost() {
    return MAX_SPEED_UPGRADE_BASE_COST * Math.pow(SPEED_UPGRADE_SCALING, player.max_speed_bought);
}

function get_min_speed_upgrade_cost() {
    return MIN_SPEED_UPGRADE_BASE_COST * Math.pow(SPEED_UPGRADE_SCALING, player.start_speed_bought);
}

function buy_max_speed_upgrade() {
    const cost = get_max_speed_upgrade_cost();
    if (player.energy < cost) {
        return;
    }
    player.energy -= cost;
    mark_basic_purchase();
    player.max_speed_bought += 1;
}

function buy_min_speed_upgrade() {
    const cost = get_min_speed_upgrade_cost();
    if (player.energy < cost) {
        return;
    }
    player.energy -= cost;
    mark_basic_purchase();
    player.start_speed_bought += 1;
}

const max_speed_upgrade_button = document.getElementById("max_speed_upgrade_button");
const max_speed_upgrade_cost_object = document.getElementById("max_speed_upgrade_cost");
const min_speed_upgrade_button = document.getElementById("min_speed_upgrade_button");
const min_speed_upgrade_cost_object = document.getElementById("min_speed_upgrade_cost");
const max_speed_value_object = document.getElementById("max_speed_value_number");
const min_speed_value_object = document.getElementById("min_speed_value_number");
const max_speed_bought_object = document.getElementById("max_speed_bought_number");
const min_speed_bought_object = document.getElementById("min_speed_bought_number");
set_buy_button(max_speed_upgrade_button, buy_max_speed_upgrade);
set_buy_button(min_speed_upgrade_button, buy_min_speed_upgrade);

let is_button_held = false;
let generator_speed = 0;
let tick_progress = 0; // fraction of a tick carried between logic steps
let last_speed_lift = 1;
let unpowered_ms = 0;

function is_generator_powered() {
    return is_button_held || are_crystals_generating;
}

function is_generator_running() {
    return generator_speed > 0;
}

function get_speed_lift_multiplier() {
    return get_fire_tick_speed_multiplier();
}

function get_max_speed() {
    return is_generator_powered() ? get_powered_max_speed() : get_min_speed();
}

function get_min_speed() {
    return Math.min(get_powered_max_speed(), get_uncapped_min_speed());
}

function get_powered_max_speed() {
    return (BASE_MAX_SPEED + MAX_SPEED_PER_UPGRADE * get_max_speed_upgrade_count())
        * get_tribute_tick_cap_multiplier()
        * get_air_tick_cap_multiplier()
        * get_infusion_speed_multiplier()
        * get_air_shard_speed_multiplier()
        * get_speed_lift_multiplier();
}

function get_uncapped_min_speed() {
    return BASE_MIN_SPEED * get_infusion_speed_multiplier() * get_air_shard_speed_multiplier();
}

function get_acceleration_multiplier() {
    return Math.pow(ACCELERATION_MULTIPLIER_PER_UPGRADE, player.start_speed_bought);
}

function get_per_second_production() {
    return get_generation_value() * generator_speed;
}

// per-tick ramp factor: 1.08 at 1 tick/sec without Acceleration, shrinking as the speed grows
function get_energy_speedup() {
    return Math.pow(1.08, get_acceleration_multiplier() * Math.pow(1 / generator_speed, 1.5));
}

// solved exactly (not stepped), so big offline steps can't overshoot
function decay_speed_gap(gap, rate_multiplier, dt) {
    const rate = SPEED_DECAY_PER_GAP * rate_multiplier;
    const offset = SPEED_DECAY_BASE / SPEED_DECAY_PER_GAP;
    return Math.max(0, (gap + offset) * Math.exp(-rate * dt / 1000) - offset);
}

// After letting go the decay multiplier holds at the grace value, then smoothsteps up to the full
// unpowered value between the ease start and end. This is its integral over time since letting go.
function get_unpowered_decay_integral(t) {
    const low = UNPOWERED_GRACE_DECAY_MULTIPLIER;
    const high = UNPOWERED_DECAY_MULTIPLIER;
    const ease_ms = UNPOWERED_DECAY_EASE_END_MS - UNPOWERED_DECAY_EASE_START_MS;
    const x = Math.min(1, Math.max(0, (t - UNPOWERED_DECAY_EASE_START_MS) / ease_ms));
    const after_ms = Math.max(0, t - UNPOWERED_DECAY_EASE_END_MS);
    return low * t + (high - low) * (ease_ms * (x ** 3 - x ** 4 / 2) + after_ms);
}

function decay_unpowered_speed_gap(gap, dt) {
    const weighted_dt = get_unpowered_decay_integral(unpowered_ms + dt) - get_unpowered_decay_integral(unpowered_ms);
    return decay_speed_gap(gap, 1, weighted_dt);
}

function stop_generator() {
    generator_speed = 0;
    tick_progress = 0;
}

function generator_tick(dt) {
    if (!is_generator_powered() && is_generator_running() && get_total_crystals() && !are_crystals_on_cooldown()) {
        activate_crystals();
    }
    const powered = is_generator_powered();
    if (generator_speed < get_min_speed()) {
        generator_speed = get_min_speed();
    }

    const lift = get_speed_lift_multiplier();
    if (lift > last_speed_lift && is_generator_running()) {
        generator_speed *= lift / last_speed_lift;
    }
    last_speed_lift = lift;

    const max_speed = get_max_speed();
    if (generator_speed > max_speed) {
        const gap = generator_speed - max_speed;
        generator_speed = max_speed + (powered ? decay_speed_gap(gap, 1, dt) : decay_unpowered_speed_gap(gap, dt));
    }
    unpowered_ms = powered ? 0 : unpowered_ms + dt;
    if (!is_generator_running()) {
        tick_progress = 0;
        return;
    }

    tick_progress += generator_speed * dt / 1000;
    const ticks = Math.floor(tick_progress);
    if (ticks === 0) {
        return;
    }
    tick_progress -= ticks;
    run_generator_ticks(ticks);
    for (let i = 0; i < ticks && generator_speed < max_speed; i++) {
        generator_speed = Math.min(max_speed, generator_speed * get_energy_speedup());
    }
}

const GLOW_SLOWEST_HALF_PULSE_S = 2.4; // at 1 tick/sec
const GLOW_FASTEST_HALF_PULSE_S = 0.6; // at 10+ ticks/sec; must match style.css

function update_held_glow_speed() {
    const is_focused = is_generator_powered();
    if (farm_button.classList.contains("is_focused") !== is_focused) {
        farm_button.classList.toggle("is_focused", is_focused);
    }
    if (!is_focused) {
        return;
    }
    const glow = farm_button.getAnimations().find(a => a.animationName === "held_glow_pulse");
    if (!glow) {
        return;
    }
    const ramp = Math.min(1, Math.max(0, (generator_speed - 1) / 9));
    const half_pulse_s = GLOW_SLOWEST_HALF_PULSE_S + (GLOW_FASTEST_HALF_PULSE_S - GLOW_SLOWEST_HALF_PULSE_S) * ramp;
    const rate = GLOW_FASTEST_HALF_PULSE_S / half_pulse_s;
    // changing playbackRate keeps the current position, so the glow never jumps
    if (Math.abs(glow.playbackRate - rate) > 0.001) {
        glow.playbackRate = rate;
    }
}

function button_is_held() {
    is_button_held = true;
    update_held_glow_speed();
}

function button_is_not_held() {
    is_button_held = false;
    update_held_glow_speed();
}

farm_button.addEventListener("mousedown", function(event) {
    if (event.button === 0) {
        button_is_held();
    }
}, false);
window.addEventListener("mouseup", function(event) {
    if (event.button === 0) {
        button_is_not_held();
    }
}, false);

window.addEventListener("blur", button_is_not_held, false);

farm_button.addEventListener("touchstart", button_is_held, false);
window.addEventListener("touchend", button_is_not_held, false);
window.addEventListener("touchcancel", button_is_not_held, false);
add_mouseover_hold(farm_button, button_is_held, button_is_not_held);

farm_speed_element.style.visibility = "hidden";

function generator_render() {
    set_text(energy_number_object, "Energy: " + format_number(player.energy));
    update_held_glow_speed();

    const speed_visibility = is_generator_running() ? "visible" : "hidden";
    if (farm_speed_element.style.visibility !== speed_visibility) {
        farm_speed_element.style.visibility = speed_visibility;
    }
    if (is_generator_running()) {
        set_text(farm_speed_element, format_number(generator_speed, 2) + " ticks/sec");
    }

    const upgrade_cost = get_increment_upgrade_cost();
    set_text(increment_upgrade_cost_object, format_energy_cost(upgrade_cost));
    increment_upgrade_button.disabled = player.energy < upgrade_cost;
    power_buy_max_button.disabled = player.energy < upgrade_cost;
    const buy_max = get_buy_max_preview(upgrade_cost, POWER_UPGRADE_SCALING);
    const shown_cost = buy_max.count ? buy_max.total_cost : upgrade_cost;
    set_text(power_buy_max_count_element, format_number(buy_max.count));
    set_text(power_buy_max_noun_element, buy_max.count === 1 ? "upgrade" : "upgrades");
    set_text(power_buy_max_cost_element, format_number(Math.ceil(shown_cost)));
    const free_power = get_free_power_upgrades();
    set_text(power_upgrades_bought_object, format_number(player.increments_bought) + (free_power ? ` (+${format_number(free_power)} free)` : ""));

    const max_speed_cost = get_max_speed_upgrade_cost();
    set_text(max_speed_upgrade_cost_object, format_energy_cost(max_speed_cost));
    max_speed_upgrade_button.disabled = player.energy < max_speed_cost;
    const min_speed_cost = get_min_speed_upgrade_cost();
    set_text(min_speed_upgrade_cost_object, format_energy_cost(min_speed_cost));
    min_speed_upgrade_button.disabled = player.energy < min_speed_cost;
    set_text(max_speed_value_object, format_number(get_powered_max_speed(), 2));
    set_text(min_speed_value_object, format_number(get_acceleration_multiplier(), 2));
    const free_max_speed = get_free_max_speed_upgrades();
    set_text(max_speed_bought_object, format_number(player.max_speed_bought) + (free_max_speed ? ` (+${format_number(free_max_speed)} free)` : ""));
    set_text(min_speed_bought_object, format_number(player.start_speed_bought));

    set_text(increment_upgrade_value_object, format_number(get_per_increment_value(), 2));
    set_text_gliding(production_value_object, format_number(get_generation_value(), 2), power_production_element);
}
