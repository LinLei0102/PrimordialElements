"use strict";

const crystal_purchase_button = document.getElementById("crystals_buy");
const crystals_cost_object = document.getElementById("crystals_cost");
const crystals_number_object = document.getElementById("crystals_number");
const crystal_timer_object = document.getElementById("crystal_timer");
const crystals_container = document.getElementById("crystals_container");
const crystal_seconds_per_crystal_object = document.getElementById("crystal_seconds_per_crystal");
const crystal_active_time_object = document.getElementById("crystal_active_time");
const crystal_cooldown_time_object = document.getElementById("crystal_cooldown_time");

const crystal_seconds_per_crystal = 1;
const crystal_cooldown_seconds = 10;
let crystal_cooldown = new Date(now_ms());
let crystals_active_untill = new Date(now_ms());
let are_crystals_generating = false;
let crystal_streak_s = 0;

const crystal_cost_increment = Math.SQRT2;
const BASE_CRYSTAL_COST = 400;

function unlock_crystals() {
    fade_in(crystals_container);
}
if (!player.unlocked_goals.includes("go001")) {
    hide_element(crystals_container);
}

function get_total_crystals () {
    return Math.floor((player.crystals_bought + player.extra_crystals + get_earth_free_crystals() + get_earth_shard_free_crystals()
        + get_feat_free_crystals())
        * get_earth_crystal_multiplier() * get_tribute_crystal_multiplier());
}

function get_current_ctystal_cost() {
    let crystal_cost = BASE_CRYSTAL_COST;
    crystal_cost *= Math.pow(crystal_cost_increment, player.crystals_bought);
    if (player.bought_upgrades.includes("up003")) {
        crystal_cost *= get_current_upgrade_effect("up003");
    }

    return crystal_cost;
}

function get_crystal_seconds_per_crystal() {
    return crystal_seconds_per_crystal;
}

// every crystal gained during a burst extends it, whatever the source: crystals_tick compares the total with the last tick's
let last_total_crystals = null;

function extend_burst_by_new_crystals() {
    const total = get_total_crystals();
    if (are_crystals_generating && last_total_crystals !== null && total > last_total_crystals) {
        crystals_active_untill = new Date(crystals_active_untill.getTime() + (total - last_total_crystals) * get_crystal_seconds_per_crystal() * 1000);
    }
    last_total_crystals = total;
}

function buy_a_crystal() {
    const cost = get_current_ctystal_cost();
    if (player.energy < cost) {
        return;
    }
    player.energy -= cost;
    mark_basic_purchase();
    player.crystals_bought += 1;
}
set_buy_button(crystal_purchase_button, buy_a_crystal);

const crystals_buy_max_button = document.getElementById("crystals_buy_max");
const crystals_buy_max_count_element = document.getElementById("crystals_buy_max_count");
const crystals_buy_max_noun_element = document.getElementById("crystals_buy_max_noun");
const crystals_buy_max_cost_element = document.getElementById("crystals_buy_max_cost");

function buy_max_crystals() {
    while (player.energy >= get_current_ctystal_cost()) {
        buy_a_crystal();
    }
}
crystals_buy_max_button.onclick = buy_max_crystals;

function set_crystal_cooldown () {
    thunder_on_crystals_end();
    are_crystals_generating=false;
    player.air_rush_uses = 0;
    if (player.crystal_skip_primed > 0) {
        player.crystal_skip_primed -= 1;
        if (player.crystal_skip_primed === 0) {
            air_skip_cooldown_effect.start_cooldown();
        }
        return;
    }
    crystal_streak_s = 0;
    const new_time = new Date(now_ms());
    new_time.setSeconds(new_time.getSeconds() + crystal_cooldown_seconds);
    crystal_cooldown = new_time;
}

function are_crystals_on_cooldown() {
    return crystal_cooldown >= new Date(now_ms())
}

function get_crystal_burst_seconds() {
    return get_total_crystals() * get_crystal_seconds_per_crystal();
}

function activate_crystals() {
    const activation_seconds = get_crystal_burst_seconds();
    reset_thunder_charge();

    are_crystals_generating = true;
    crystals_active_untill = new Date(now_ms() + activation_seconds * 1000);
}

function monitor_crystals() {
    if (!player.unlocked_goals.includes("go001"))
    {
        return;
    }
    if (!get_total_crystals())
    {
        return;
    }
    if (!are_crystals_on_cooldown())
    {
        const already_generating = is_generator_powered();

        if (!already_generating)
        {
            activate_crystals();
        }
        else if(are_crystals_generating && (crystals_active_untill < new Date(now_ms()))) {
            set_crystal_cooldown();
        }
    }
}

let crystal_growth_timer = null;
const CRYSTAL_GROWTH_PERIOD_S = 60;
const get_crystal_growth_period_s = () => CRYSTAL_GROWTH_PERIOD_S / get_stability_multiplier() / get_geological_activity_multiplier();

function set_growth_cooldown() {
    crystal_growth_timer = new Date(now_ms() + get_crystal_growth_period_s() * 1000);
}

function get_crystal_growth_remaining_ms() {
    if (!crystal_growth_timer || player.extra_crystals >= get_lattice_cap()) {
        return null;
    }
    return Math.max(0, crystal_growth_timer - now_ms());
}

function crystal_growth_monitor() {
    if (!player.bought_upgrades.includes("up002")) {
        return;
    }
    if (player.extra_crystals >= get_lattice_cap()) {
        crystal_growth_timer = null;
        return;
    }
    if (!crystal_growth_timer){
        set_growth_cooldown();
    }
    else if (crystal_growth_timer < new Date(now_ms())) {
        player.extra_crystals += 1;
        set_growth_cooldown();
    }
}

function crystals_tick(dt) {
    extend_burst_by_new_crystals(); // first: a burst that starts below already counts the current total
    monitor_crystals();
    crystal_growth_monitor();
    if (are_crystals_generating) {
        crystal_streak_s += dt / 1000;
    }
}

const crystal_tooltip_line_1 = document.getElementById("crystal_tooltip_line_1");
const crystal_tooltip_line_2 = document.getElementById("crystal_tooltip_line_2");

function crystals_render() {
    const cost = get_current_ctystal_cost();
    set_text(crystals_cost_object, format_number(Math.ceil(cost)) + " Energy");
    crystal_purchase_button.disabled = player.energy < cost;
    crystals_buy_max_button.disabled = player.energy < cost;
    const buy_max = get_buy_max_preview(cost, crystal_cost_increment);
    set_text(crystals_buy_max_count_element, format_number(buy_max.count));
    set_text(crystals_buy_max_noun_element, buy_max.count === 1 ? "Crystal" : "Crystals");
    set_text(crystals_buy_max_cost_element, format_number(Math.ceil(buy_max.count ? buy_max.total_cost : cost)));

    const bonus_crystals = get_total_crystals() - player.crystals_bought;
    set_text(crystals_number_object, player.crystals_bought + (bonus_crystals ? ` + ${bonus_crystals}` : ""));

    set_text_gliding(crystal_seconds_per_crystal_object, format_seconds(get_crystal_seconds_per_crystal()), crystal_tooltip_line_1);
    set_text_gliding(crystal_active_time_object, format_seconds(get_crystal_burst_seconds()), crystal_tooltip_line_1);
    set_text_gliding(crystal_cooldown_time_object, format_seconds(crystal_cooldown_seconds), crystal_tooltip_line_2);

    const current_time = new Date(now_ms());
    if (crystal_cooldown > current_time){
        set_text(crystal_timer_object, "Recharging: " + ((crystal_cooldown - current_time) / 1000).toFixed(2));
    }
    else if (crystals_active_untill > current_time) {
        set_text(crystal_timer_object, "Active: " + ((crystals_active_untill - current_time) / 1000).toFixed(2));
    }
    else {
        set_text(crystal_timer_object, get_total_crystals() ? "Ready!" : " ");
    }
}
