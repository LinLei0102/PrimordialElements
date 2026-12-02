"use strict";

const tributes_column_element = document.getElementById("tributes_column");
const tributes_hint_element = document.getElementById("tributes_hint");

const TRIBUTE_REQUIREMENTS = [1e3, 500, 1e5, 1e9, 1e11];
const TRIBUTE_CURRENCIES = ["energy", "rune_exp", "rune_exp", "energy", "energy"];
const TRIBUTE_CHARGE_PER_SEC = 0.1;
const TRIBUTE_EXP_MULTIPLIER = 10;
// defined before TRIBUTE_REWARDS, which uses them while this file loads
const TRIBUTE_3_FIRE_CORE_PERCENT_PER_LEVEL = 1;
const TRIBUTE_3_WATER_CAPACITY_PERCENT_PER_LEVEL = 2;
const TRIBUTE_3_EARTH_REVERB_PER_LEVEL = 0.01;
const TRIBUTE_3_AIR_COOLDOWN_PER_LEVEL = 0.99;
const TRIBUTE_1_FIRE_CORE_PER_SEC = 10;
const TRIBUTE_1_FIRE_POWER_PER_CORE_RATE = 40;
const TRIBUTE_1_WATER_CAPACITY_MULTIPLIER = 2;
const TRIBUTE_1_WATER_POWER_GATHERED_DIVISOR = 1e5;
const TRIBUTE_1_WATER_POWER_ROOT = 4;
const TRIBUTE_1_EARTH_CRYSTAL_MULTIPLIER = 1.1;
const TRIBUTE_1_EARTH_POWER_CRYSTAL_DIVISOR = 50;
const TRIBUTE_1_AIR_TICK_CAP_MULTIPLIER = 1.5;
const TRIBUTE_1_AIR_POWER_PER_MAX_SPEED = 30;
const TRIBUTE_1_TEXTS = {
    air: {bonus: `×${TRIBUTE_1_AIR_TICK_CAP_MULTIPLIER} max ticks/sec`, scaling: `×√(1 + max ticks/sec / ${TRIBUTE_1_AIR_POWER_PER_MAX_SPEED})`},
    fire: {bonus: `+${TRIBUTE_1_FIRE_CORE_PER_SEC} Elemental Essence/sec`, scaling: `+100% per ${TRIBUTE_1_FIRE_POWER_PER_CORE_RATE} Elemental Essence/sec`},
    earth: {bonus: `×${TRIBUTE_1_EARTH_CRYSTAL_MULTIPLIER} crystals`, scaling: `×√(1 + crystals / ${TRIBUTE_1_EARTH_POWER_CRYSTAL_DIVISOR})`},
    water: {bonus: `×${TRIBUTE_1_WATER_CAPACITY_MULTIPLIER} max Elemental Essence`, scaling: `×⁴√(1 + Elemental Essence gathered this Cataclysm / ${format_number(TRIBUTE_1_WATER_POWER_GATHERED_DIVISOR)})`},
};
const TRIBUTE_4_TEXT = "Unlock 3 new upgrades";
// the locked previews; complete ones show live values (tributes_render)
const TRIBUTE_REWARDS = Object.fromEntries(Object.entries(TRIBUTE_1_TEXTS).map(([alignment, texts]) =>
    [alignment, [`${texts.bonus}, Power ${texts.scaling}`, tribute_2_text(alignment), tribute_3_text(alignment), TRIBUTE_4_TEXT, tribute_5_text(alignment)]]));

function tribute_2_text(alignment) {
    return `×${TRIBUTE_EXP_MULTIPLIER} ${rune_icon(alignment)} exp gain`;
}

function tribute_5_text(alignment) {
    switch (alignment) {
        case "fire":
            return "Boosts all Essence unleashed based on all time rune activations";
        case "water":
            return "Unleashed Essence drains slower the bigger your Core";
        case "earth":
            return "Unleashed Essence drains slower with more Power upgrades";
        case "air":
            return "Boosts all Essence unleashed based on ticks/sec";
    }
    return "";
}

function tribute_3_text(alignment) {
    const icon = rune_icon(alignment);
    switch (alignment) {
        case "fire":
            return `+[${TRIBUTE_3_FIRE_CORE_PERCENT_PER_LEVEL}% × ${icon}] Elemental Essence gain`;
        case "water":
            return `+[${TRIBUTE_3_WATER_CAPACITY_PERCENT_PER_LEVEL}% × ${icon}] max Elemental Essence`;
        case "earth":
            return `Reverb bonus +[${TRIBUTE_3_EARTH_REVERB_PER_LEVEL} × ${icon}]`;
        case "air":
            return `Rune Active cooldowns ×${TRIBUTE_3_AIR_COOLDOWN_PER_LEVEL}^${icon}`;
    }
    return "";
}

let held_tribute_index = null;

function is_tribute_complete(index) {
    return player.tributes[index] >= TRIBUTE_REQUIREMENTS[index];
}

function get_open_tribute_index() {
    const index = TRIBUTE_REQUIREMENTS.findIndex((requirement, i) => !is_tribute_complete(i));
    return index === -1 ? null : index;
}

// index is 0-based
function has_tribute_reward(alignment, index) {
    return player.alignment === alignment && is_tribute_complete(index);
}

function get_tribute_tick_cap_multiplier() {
    return has_tribute_reward("air", 0) ? TRIBUTE_1_AIR_TICK_CAP_MULTIPLIER : 1;
}

function get_tribute_capacity_multiplier() {
    return has_tribute_reward("water", 0) ? TRIBUTE_1_WATER_CAPACITY_MULTIPLIER : 1;
}

function get_tribute_crystal_multiplier() {
    return has_tribute_reward("earth", 0) ? TRIBUTE_1_EARTH_CRYSTAL_MULTIPLIER : 1;
}

function get_tribute_1_core_per_sec() {
    return has_tribute_reward("fire", 0) ? TRIBUTE_1_FIRE_CORE_PER_SEC : 0;
}

const get_tribute_2_exp_value = () => Math.pow(TRIBUTE_EXP_MULTIPLIER, is_node_researched("apex") ? EXTENSION_TRIBUTE_2_POWER : 1);

function get_tribute_exp_multiplier(rune_name) {
    return rune_name === player.alignment && is_tribute_complete(1) ? get_tribute_2_exp_value() : 1;
}

function get_tribute_1_power_multiplier() {
    if (!player.alignment || !is_tribute_complete(0)) {
        return 1;
    }
    switch (player.alignment) {
        case "fire":
            // uncapped: a full core keeps its bonus instead of dropping to ×1
            return 1 + get_core_uncapped_rate() / TRIBUTE_1_FIRE_POWER_PER_CORE_RATE;
        case "water":
            return Math.pow(1 + player.core_gathered / TRIBUTE_1_WATER_POWER_GATHERED_DIVISOR, 1 / TRIBUTE_1_WATER_POWER_ROOT);
        case "earth":
            return Math.sqrt(1 + get_total_crystals() / TRIBUTE_1_EARTH_POWER_CRYSTAL_DIVISOR);
        case "air":
            return Math.sqrt(1 + get_powered_max_speed() / TRIBUTE_1_AIR_POWER_PER_MAX_SPEED);
    }
    return 1;
}

const get_tribute_3_core_multiplier = () => has_tribute_reward("fire", 2) ? 1 + TRIBUTE_3_FIRE_CORE_PERCENT_PER_LEVEL / 100 * rune_level("fire") : 1;
const get_tribute_3_capacity_multiplier = () => has_tribute_reward("water", 2) ? 1 + TRIBUTE_3_WATER_CAPACITY_PERCENT_PER_LEVEL / 100 * rune_level("water") : 1;
const get_tribute_3_reverb_per_crystal = () => has_tribute_reward("earth", 2) ? TRIBUTE_3_EARTH_REVERB_PER_LEVEL * rune_level("earth") : 0;
const get_tribute_3_cooldown_multiplier = () => has_tribute_reward("air", 2) ? Math.pow(TRIBUTE_3_AIR_COOLDOWN_PER_LEVEL, rune_level("air")) : 1;

function get_tribute_core_per_sec() {
    return get_tribute_1_core_per_sec();
}

function reset_tributes() {
    player.tributes = TRIBUTE_REQUIREMENTS.map(() => 0);
}

// Remnants Automate 3: tributes complete on reaching the amount, nothing poured or spent
const are_tributes_reached = () => has_remnant_upgrade("automate_3");

function get_tribute_currency_amount(index) {
    if (TRIBUTE_CURRENCIES[index] === "rune_exp") {
        const rune = all_runes[player.alignment];
        return rune ? rune.get_total_exp() : 0;
    }
    return player.energy;
}

function complete_reached_tributes() {
    let index = get_open_tribute_index();
    while (index !== null && get_tribute_currency_amount(index) >= TRIBUTE_REQUIREMENTS[index]) {
        player.tributes[index] = TRIBUTE_REQUIREMENTS[index];
        index = get_open_tribute_index();
    }
}

function tributes_tick(dt) {
    if (are_tributes_reached()) {
        if (player.alignment) {
            complete_reached_tributes();
        }
        return;
    }
    if (held_tribute_index === null || held_tribute_index !== get_open_tribute_index()) {
        return;
    }
    const index = held_tribute_index;
    const remaining = TRIBUTE_REQUIREMENTS[index] - player.tributes[index];
    const share = TRIBUTE_CHARGE_PER_SEC * dt / 1000;
    let amount;
    if (TRIBUTE_CURRENCIES[index] === "rune_exp") {
        const rune = all_runes[player.alignment];
        if (!rune) {
            return;
        }
        amount = Math.min(rune.get_total_exp() * share, remaining);
        rune.remove_exp(amount);
    }
    else {
        amount = Math.min(player.energy * share, remaining);
        player.energy -= amount;
    }
    player.tributes[index] += amount;
    if (amount >= remaining) {
        player.tributes[index] = TRIBUTE_REQUIREMENTS[index]; // exact, so float rounding can't leave it a hair short
    }
}

function get_tribute_currency_name(index) {
    return TRIBUTE_CURRENCIES[index] === "rune_exp" ? `${rune_icon(player.alignment ?? "fire")} exp` : "Energy";
}

const tribute_cards = TRIBUTE_REQUIREMENTS.map((requirement, index) => {
    const element = document.createElement("div");
    element.className = "tribute";
    element.innerHTML =
        `<span class="tribute_fill"></span>` +
        `<p class="tribute_title">Tribute ${index + 1}</p>` +
        `<p class="tribute_progress"></p>` +
        `<p class="tribute_reward"></p>` +
        `<span class="hover_hint"></span>`;
    element.addEventListener("mousedown", () => { held_tribute_index = index; });
    element.addEventListener("touchstart", () => { held_tribute_index = index; });
    for (const event_name of ["mouseup", "mouseleave", "touchend", "touchcancel"]) {
        element.addEventListener(event_name, () => { held_tribute_index = null; });
    }
    add_mouseover_hold(element, () => { held_tribute_index = index; }, () => { held_tribute_index = null; });
    element.addEventListener("animationend", event => {
        if (event.animationName === "tribute_complete_trace") {
            element.classList.remove("just_completed");
        }
    });
    tributes_column_element.appendChild(element);
    return {
        element: element,
        was_complete: null, // null until the first render, so a save loaded with it done doesn't play the trace
        fill_element: element.querySelector(".tribute_fill"),
        progress_element: element.querySelector(".tribute_progress"),
        reward_element: element.querySelector(".tribute_reward"),
        hint_element: element.querySelector(".hover_hint"),
        last_hint: null,
        last_progress: null,
        reward_key: null,
    };
});

function get_tribute_3_live_text() {
    switch (player.alignment ?? "fire") {
        case "fire":
            return `×${format_number(get_tribute_3_core_multiplier(), 2)} Elemental Essence gain`;
        case "water":
            return `×${format_number(get_tribute_3_capacity_multiplier(), 2)} max Elemental Essence`;
        case "earth":
            return `Reverb bonus +${format_number(get_tribute_3_reverb_per_crystal(), 2)}`;
        case "air":
            return `Rune Active cooldowns ×${format_number(get_tribute_3_cooldown_multiplier(), 3)}`;
    }
}

function get_tribute_5_live_text() {
    const alignment = player.alignment ?? "fire";
    if (alignment === "fire") {
        return `×${format_number(get_fire_tribute_5_multiplier(), 2)} Essence unleashed`;
    }
    if (alignment === "air") {
        return `×${format_number(get_air_tribute_5_multiplier(), 2)} Essence unleashed`;
    }
    return `×${format_number(TRIBUTE_5_DURATION_FACTORS[alignment](), 2)} Unleash duration`;
}

function get_tribute_5_hint() {
    const alignment = player.alignment ?? "fire";
    if (alignment === "fire") {
        return `Essence unleashed ${FIRE_TRIBUTE_5_FORMULA}`;
    }
    if (alignment === "air") {
        return `Essence unleashed ${AIR_TRIBUTE_5_FORMULA}`;
    }
    return `Unleash duration ${TRIBUTE_5_DURATION_FORMULAS[alignment]}`;
}

function tributes_render() {
    if (!is_core_section_shown) {
        return;
    }
    tributes_hint_element.hidden = are_tributes_reached();
    const open_index = get_open_tribute_index();
    const rewards = TRIBUTE_REWARDS[player.alignment] ?? TRIBUTE_REWARDS.fire;
    tribute_cards.forEach((card, index) => {
        const requirement = TRIBUTE_REQUIREMENTS[index];
        const complete = is_tribute_complete(index);
        card.element.classList.toggle("is_complete", complete);
        if (complete && card.was_complete === false) {
            card.element.classList.add("just_completed");
        }
        card.was_complete = complete;
        card.element.classList.toggle("is_open", index === open_index);
        card.element.classList.toggle("is_locked", !complete && index !== open_index);
        const is_reached_mode = are_tributes_reached();
        card.element.classList.toggle("is_held", !is_reached_mode && index === open_index && held_tribute_index === index);
        const shown_amount = is_reached_mode && index === open_index ? Math.min(get_tribute_currency_amount(index), requirement) : player.tributes[index];
        card.fill_element.style.width = (Math.min(1, shown_amount / requirement) * 100).toFixed(2) + "%";
        // only rewritten on a change, since innerHTML reads back differently
        const progress = complete ? "Complete" : `${format_number(shown_amount)}/${format_number(requirement)} ${get_tribute_currency_name(index)}`;
        if (card.last_progress !== progress) {
            card.last_progress = progress;
            card.progress_element.innerHTML = progress;
        }
        const tribute_1_texts = TRIBUTE_1_TEXTS[player.alignment] ?? TRIBUTE_1_TEXTS.fire;
        const is_live_tribute_1 = complete && index === 0;
        const is_live_tribute_3 = complete && index === 2;
        const is_live_tribute_5 = complete && index === 4;
        card.element.classList.toggle("has_scaling_hint", is_live_tribute_1 || is_live_tribute_3 || is_live_tribute_5);
        const hint = is_live_tribute_1
            ? `Power ${tribute_1_texts.scaling}`
            : is_live_tribute_3
            ? tribute_3_text(player.alignment ?? "fire")
            : is_live_tribute_5
            ? get_tribute_5_hint()
            : is_reached_mode
                ? `Completes when you have ${format_number(requirement)} ${get_tribute_currency_name(index)}, nothing is spent`
                : `Hold to pour<br>Pours ${TRIBUTE_CHARGE_PER_SEC * 100}% of your current ${get_tribute_currency_name(index)} per second`;
        if (card.last_hint !== hint) {
            card.last_hint = hint;
            card.hint_element.innerHTML = hint;
        }
        // redrawn only on a change, or the scramble would re-roll every frame
        const live_text = is_live_tribute_1 ? `${tribute_1_texts.bonus}, Power ×${format_number(get_tribute_1_power_multiplier(), 2)}`
            : complete && index === 1 ? `×${format_number(get_tribute_2_exp_value())} ${rune_icon(player.alignment ?? "fire")} exp gain`
            : is_live_tribute_3 ? get_tribute_3_live_text()
            : is_live_tribute_5 ? get_tribute_5_live_text() : "";
        const reward_key = `${player.alignment}|${complete}|${live_text}`;
        if (card.reward_key !== reward_key) {
            card.reward_key = reward_key;
            const reward = live_text || rewards[index];
            card.reward_element.innerHTML = "Reward: " + (complete ? reward : cipher_html(encrypt_html(reward, player.alignment ?? "default")));
        }
    });
}
