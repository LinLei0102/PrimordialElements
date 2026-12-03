"use strict";

// shown as "Compress"

const condense_buttons = [...document.querySelectorAll(".condense_button")].map(button => ({
    button: button,
    fill_element: button.querySelector(".condense_fill"),
    gain_element: button.querySelector(".condense_gain"),
    next_element: button.querySelector(".condense_next"),
    rates_element: button.querySelector(".condense_rates"),
    locked_element: button.querySelector(".condense_locked"),
}));
let condense_held_button = condense_buttons[0].button;

const CONDENSE_MIN_ENERGY = 5e5;
const CONDENSE_MIN_LOG10 = Math.log10(CONDENSE_MIN_ENERGY);
const CONDENSE_SHARDS_PER_ORDER = 2;
const get_condense_energy = () => player.energy_earned_this_cataclysm;
const CONDENSE_HOLD_MS = 2000;
const EXP_PER_SHARD = 10;

let condense_hold_started_at = null;

document.getElementById("rune_held_scaling").innerHTML = `[${EXP_PER_SHARD} × ${shard_icon()}]`;

const FORGE_SHARDS_PER_ORDER = 3;
const get_shard_formula_multiplier = () => is_node_researched("merge_1") ? FORGE_SHARDS_PER_ORDER : CONDENSE_SHARDS_PER_ORDER;

function get_condense_shards(energy) {
    return energy < CONDENSE_MIN_ENERGY ? 0 : 1 + Math.floor((Math.log10(energy) - CONDENSE_MIN_LOG10) * get_shard_formula_multiplier());
}

function get_energy_for_shards(shards) {
    let energy = Math.pow(10, CONDENSE_MIN_LOG10 + Math.max(0, shards - 1) / get_shard_formula_multiplier());
    while (get_condense_shards(energy) < shards) {
        energy *= 1 + 1e-12; // rounding in log10 can land just under the boundary
    }
    return energy;
}

function condense_tick() {
    player.max_energy_this_reset = Math.max(player.max_energy_this_reset, player.energy);
    player.max_energy_this_cataclysm = Math.max(player.max_energy_this_cataclysm, player.energy);
}

function can_condense() {
    return get_condense_shards(get_condense_energy()) > player.empty_shards;
}

function condense() {
    if (!can_condense()) {
        return;
    }
    const old_speed = all_runes.fire.get_fill_increment();
    const is_first_compress = player.empty_shards === 0;
    player.empty_shards = get_condense_shards(get_condense_energy());
    if (is_first_compress) {
        player.all_time_best.first_compress_shards = Math.max(player.all_time_best.first_compress_shards, player.empty_shards);
    }
    player.condenses += 1;
    unlock_runic_upgrades();
    play_condense_animation(old_speed);
    reset_condense_layer(has_remnant_upgrade("expedite_1"), has_remnant_upgrade("expedite_4"));
}

// Cataclysm uses it too, always clearing everything
function reset_condense_layer(keep_upgrades = false, is_energy_only = false) {
    player.energy = 0;
    player.max_energy_this_reset = 0;
    if (is_energy_only) {
        draw_upgrades();
        return;
    }
    player.increments_bought = 0;
    player.max_speed_bought = 0;
    player.start_speed_bought = 0;
    stop_generator();

    player.crystals_bought = 0;
    if (!keep_upgrades) {
        player.extra_crystals = 0; // Crystalline Lattice's grown crystals stay with the upgrades (Expedite 1)
    }
    player.crystal_skip_primed = 0;
    player.air_rush_uses = 0;
    are_crystals_generating = false;
    crystal_cooldown = new Date(now_ms());
    crystals_active_untill = new Date(now_ms());
    crystal_growth_timer = null;
    crystal_streak_s = 0;

    if (!keep_upgrades) {
        player.bought_upgrades = [];
    }
    draw_upgrades();
}

// visual only: the real reset has already happened
const CONDENSE_ANIM_MS = 1350;
const CONDENSE_PARTICLE_SOURCES = ["energy_number", "production_value", "increment_upgrade_value", "crystals_number"];
const CONDENSE_PARTICLES_PER_SOURCE = 3;
let held_rate_count_up = null; // {from, started_at}

function play_condense_animation(old_speed) {
    if (!has_remnant_upgrade("expedite_4")) {
        play_engine_drain();
    }
    play_condense_particles_and_count_up(old_speed);
}

function play_engine_drain() {
    const energy_container = document.getElementById("energy_container");
    energy_container.classList.remove("condense_drain");
    void energy_container.offsetWidth; // restart the CSS animation
    energy_container.classList.add("condense_drain");
    // drop the class when done, or the dim replays whenever the tab is shown again
    energy_container.addEventListener("animationend", function on_end(event) {
        if (event.animationName !== "condense_drain") {
            return;
        }
        energy_container.classList.remove("condense_drain");
        energy_container.removeEventListener("animationend", on_end);
    });
}

function play_condense_particles_and_count_up(old_speed) {
    const target = condense_held_button.getBoundingClientRect();
    const target_x = target.left + target.width / 2;
    const target_y = target.top + target.height / 2;
    for (const id of CONDENSE_PARTICLE_SOURCES) {
        const source = document.getElementById(id);
        const rect = source.getBoundingClientRect();
        if (rect.width === 0 || getComputedStyle(source).visibility === "hidden") {
            continue;
        }
        for (let i = 0; i < CONDENSE_PARTICLES_PER_SOURCE; i++) {
            const x = rect.left + Math.random() * rect.width;
            const y = rect.top + Math.random() * rect.height;
            launch_particle(x, y, target_x, target_y, 900 + Math.random() * 300, Math.random() * 225);
        }
    }

    held_rate_count_up = {from: old_speed, started_at: Date.now()};
    document.getElementById("rune_held_rate").animate(
        [{transform: "scale(1)"}, {transform: "scale(1.15)"}, {transform: "scale(1)"}],
        {duration: 600, delay: CONDENSE_ANIM_MS - 450});
}

function get_condense_display_rate(actual_rate) {
    if (!held_rate_count_up) {
        return actual_rate;
    }
    const progress = (Date.now() - held_rate_count_up.started_at) / CONDENSE_ANIM_MS;
    if (progress >= 1) {
        held_rate_count_up = null;
        return actual_rate;
    }
    return held_rate_count_up.from + (actual_rate - held_rate_count_up.from) * progress;
}

function start_condense_hold(event) {
    if (can_condense()) {
        condense_hold_started_at = Date.now();
        condense_held_button = event.currentTarget;
    }
}

function cancel_condense_hold() {
    condense_hold_started_at = null;
    for (const {fill_element} of condense_buttons) {
        fill_element.style.transform = "scaleX(0)";
    }
}

for (const {button} of condense_buttons) {
    button.addEventListener("mousedown", start_condense_hold);
    button.addEventListener("touchstart", start_condense_hold);
    for (const event_name of ["mouseup", "mouseleave", "touchend", "touchcancel"]) {
        button.addEventListener(event_name, cancel_condense_hold);
    }
}

const condense_resets_element = document.getElementById("condense_resets");

function condense_render() {
    set_text(condense_resets_element, has_remnant_upgrade("expedite_4") ? "Energy"
        : has_remnant_upgrade("expedite_1") ? "Energy, Power upgrades and crystals" : "Energy, Power upgrades, crystals and upgrades");
    const earned = get_condense_energy();
    const first_shard_energy = get_energy_for_shards(1);
    const locked = earned < first_shard_energy && player.empty_shards === 0;
    const after = Math.max(player.empty_shards, get_condense_shards(earned));
    const enabled = can_condense();
    for (const element of condense_buttons) {
        if (element.rates_element.hidden !== locked) {
            element.rates_element.hidden = locked;
            element.locked_element.hidden = !locked;
        }
        if (locked) {
            set_text(element.locked_element, `Earn ${format_number(Math.ceil(first_shard_energy - earned))} more Energy`);
        }
        set_text(element.gain_element, format_number(after - player.empty_shards));
        set_text(element.next_element, format_number(Math.ceil(get_energy_for_shards(after + 1) - earned)));
        element.button.disabled = !enabled;
    }
    if (condense_hold_started_at === null) {
        return;
    }
    if (!enabled) {
        cancel_condense_hold();
        return;
    }
    const fraction = Math.min(1, (Date.now() - condense_hold_started_at) / CONDENSE_HOLD_MS);
    for (const {fill_element} of condense_buttons) {
        fill_element.style.transform = `scaleX(${fraction})`;
    }
    if (fraction >= 1) {
        condense();
        cancel_condense_hold();
    }
}
