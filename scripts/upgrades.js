"use strict";

const upgrades_container = document.getElementById("upgrades_container");

class Upgrade {
    // description: html, or a function for live numbers (refreshed in upgrades_render)
    constructor(name, description, resource_requirements, style = "default", hint = null){
        this.name = name;
        this.description = description;
        this.resource_requirements = resource_requirements;
        this.style = style;
        this.hint = hint;
    }

    get_description() {
        return typeof this.description === "function" ? this.description() : this.description;
    }

    check_requirements() {
        for (const requirement of this.resource_requirements){
            if (!requirement.check()){
                return false;
            }
        }
        return true;
    }
}

// Stability: ×2 on all three first-row upgrades (Lattice: cap and grow speed)
const STABILITY_MULTIPLIER = 2;
const get_stability_multiplier = () => is_node_researched("earth_1") ? STABILITY_MULTIPLIER : 1;

const REVERB_PER_CRYSTAL = 0.1;
const get_reverb_per_crystal = () => (REVERB_PER_CRYSTAL + get_tribute_3_reverb_per_crystal()) * get_stability_multiplier();
const ACTUATION_PERCENT_PER_POWER_UPGRADE = 5;
const get_actuation_percent = () => (ACTUATION_PERCENT_PER_POWER_UPGRADE + get_earth_actuation_bonus_percent()) * get_stability_multiplier();

const base_upgrades = {
    "up001": new Upgrade(
        "Reverb",
        () => `Increase bonus from Power upgrade by ${format_number(get_reverb_per_crystal(), 2)} per crystal.`,
        [new ResourceRequirement("Energy", 1e4)]
    ),
    "up002": new Upgrade(
        "Crystalline Lattice",
        () => `A bonus crystal grows every ${format_trimmed(get_crystal_growth_period_s(), 2)} seconds. <br> This can go up to ${format_trimmed(get_lattice_per_5_bought(), 2)} per ` +
            `${LATTICE_BOUGHT_PER_CRYSTAL} bought.`,
        [new ResourceRequirement("Energy", 2e4)]
    ),
    "up003": new Upgrade(
        "Actuation",
        () => `Crystals cost ${format_number(get_actuation_percent(), 2)}% less per Power upgrade. (multiplicative)`,
        [new ResourceRequirement("Energy", 4e4)]
    ),

}

const runic_upgrades = {
    "up004": new Upgrade(
        "Runic Math",
        () => {
            const parts = get_attunement_parts();
            const part = (value, rune) => `<span class="nowrap">+${format_number(value)}% ${rune_icon(rune)}</span>`;
            return `Power bonus:<br>${part(parts.earth, "earth")} ${part(parts.water, "water")}<br>` +
                `${part(parts.air, "air")} while crystals are active<br>` +
                `${part(parts.fire, "fire")} for 10s after using a rune effect`;
        },
        [new ResourceRequirement("Energy", 250e3)],
        "default",
        `(${rune_icon("earth")} x √crystals)%<br>` +
        `(${rune_icon("water")}^1.75)%<br>` +
        `(${rune_icon("air")} × max ticks/sec upgrades)%<br>` +
        `(${rune_icon("fire")}: ${rune_icon("fire")} × ${shard_icon()})%`
    ),
    "up005": new Upgrade(
        "Runic Literacy",
        `${is_touch_device ? "Tap a rune's STUDY button" : "Right-click a rune"} to start studying it.<br> Studied rune gains [5 × ${shard_icon()}] exp/sec`,
        [new ResourceRequirement("Energy", 500e3)]
    ),
    "up006": new Upgrade(
        "Defragmentation",
        () => `Rune level up requirements${has_remnant_upgrade("expand_3") ? " and Infusion costs" : ""} are divided<br>by ` +
            // the same value as get_defrag_multiplier, shown before it's bought too
            `${format_number(1 + (20 + 2 * ["fire", "earth", "air", "water"].reduce((sum, rune) => sum + rune_level(rune), 0)) / 100, 2)} ` +
            `[1.2 + 0.02 × (${["fire", "earth", "air", "water"].map(rune_icon).join("")})]`,
        [new ResourceRequirement("Energy", 2e6)]
    ),
}

// Tribute 4 upgrades: shown only while that reward holds (sync_tribute_upgrades)
const TAILWIND_EXP_PERCENT_PER_SQRT_TICK = 10;
const THUNDER_STORE_PERCENT_PER_LEVEL = 1;
const get_thunder_store_share = () => THUNDER_STORE_PERCENT_PER_LEVEL / 100 * rune_level("air");
const air_tribute_upgrades = {
    "air_up001": new Upgrade(
        "Tailwind",
        `+[${TAILWIND_EXP_PERCENT_PER_SQRT_TICK}% × √current ticks/sec] rune exp`,
        [new ResourceRequirement("Energy", 1e8)],
        "air"
    ),
    "air_up002": new Upgrade(
        "Ionization",
        () => `Crystals store <em>bonus</em> ${format_number(THUNDER_STORE_PERCENT_PER_LEVEL * rune_level("air"))}% of all Energy generated.<br>Release it when they run out`,
        [new ResourceRequirement("Energy", 1e9)],
        "air",
        `${THUNDER_STORE_PERCENT_PER_LEVEL}% × ${rune_icon("air")} level`
    ),
    "air_up003": new Upgrade(
        "Alteration",
        "+1 free max ticks/sec upgrade per infusion level",
        [new ResourceRequirement("Energy", 1e10)],
        "air"
    ),
}

const RUNIC_EXPANSION_CAPACITY_DIVISOR = 5e4;
// one wave, two bonuses in opposite phase: Core gain peaks while the Unleash bonus bottoms out
const EBB_AND_FLOW_PERCENT_PER_LEVEL = 1;
const EBB_AND_FLOW_PERIOD_S = 30;
const get_ebb_and_flow_phase = () => (1 - Math.cos(2 * Math.PI * now_ms() / (EBB_AND_FLOW_PERIOD_S * 1000))) / 2;
const get_ebb_and_flow_max_percent = () => has_upgrade("water_up002") ? EBB_AND_FLOW_PERCENT_PER_LEVEL * rune_level("water") : 0;
const get_ebb_and_flow_core_percent = () => get_ebb_and_flow_max_percent() * get_ebb_and_flow_phase();
const get_ebb_and_flow_unleash_percent = () => get_ebb_and_flow_max_percent() * (1 - get_ebb_and_flow_phase());
const RESERVATION_BASE_CAPACITY_PER_INFUSION = 2500;
const water_tribute_upgrades = {
    "water_up001": new Upgrade(
        "Runic Expansion",
        "Rune exp multiplied by max Core Essence",
        [new ResourceRequirement("Energy", 1e8)],
        "water",
        `×(1 + log10(1 + max Core Essence / ${format_number(RUNIC_EXPANSION_CAPACITY_DIVISOR)}))`
    ),
    "water_up002": new Upgrade(
        "Ebb and Flow",
        `+[0 – ${EBB_AND_FLOW_PERCENT_PER_LEVEL}% × ${rune_icon("water")}] Core Essence gain<br>` +
            `+[0 – ${EBB_AND_FLOW_PERCENT_PER_LEVEL}% × ${rune_icon("water")}] all Essence unleashed<br>` +
            `in opposite waves over ${EBB_AND_FLOW_PERIOD_S}s`,
        [new ResourceRequirement("Energy", 1e9)],
        "water"
    ),
    "water_up003": new Upgrade(
        "Reservation",
        `+[${format_number(RESERVATION_BASE_CAPACITY_PER_INFUSION)} × infusion levels] max Core Essence, before all multipliers`,
        [new ResourceRequirement("Energy", 1e10)],
        "water"
    ),
}

const STONE_CARVING_EXP_PERCENT_PER_LEVEL = 1;
const LATTICE_BOUGHT_PER_CRYSTAL = 5;
const GEOLOGICAL_ACTIVITY_PERCENT_PER_LEVEL = 5;
const get_geological_activity_multiplier = () => has_upgrade("earth_up002") ? 1 + GEOLOGICAL_ACTIVITY_PERCENT_PER_LEVEL / 100 * rune_level("earth") : 1;
// always on, not only while crystals run: switching off would shrink Expand's max Core
const STABILISATION_PERCENT_PER_CRYSTAL = 0.2;
const STABILISATION_CRYSTAL_EXPONENT = 0.5;
const earth_tribute_upgrades = {
    "earth_up001": new Upgrade(
        "Stone Carving",
        `+[${STONE_CARVING_EXP_PERCENT_PER_LEVEL}% × (${["fire", "earth", "air", "water"].map(name => rune_icon(name)).join(" + ")})] rune exp`,
        [new ResourceRequirement("Energy", 1e8)],
        "earth"
    ),
    "earth_up002": new Upgrade(
        "Geological Activity",
        () => `+${format_number(GEOLOGICAL_ACTIVITY_PERCENT_PER_LEVEL * rune_level("earth"))}% max crystals and growth speed of Crystalline Lattice`,
        [new ResourceRequirement("Energy", 1e9)],
        "earth",
        `+${GEOLOGICAL_ACTIVITY_PERCENT_PER_LEVEL}% × ${rune_icon("earth")}`
    ),
    "earth_up003": new Upgrade(
        "Stabilisation",
        `+[${STABILISATION_PERCENT_PER_CRYSTAL}% × ${STABILISATION_CRYSTAL_EXPONENT === 0.5 ? "√crystals" : `crystals^${STABILISATION_CRYSTAL_EXPONENT}`}] to ALL infusions base bonuses`,
        [new ResourceRequirement("Energy", 1e10)],
        "earth"
    ),
}

const SMELTING_PERCENT_PER_ORDER = 20;
const SMELTING_ACTIVE_MULTIPLIER = 2;
const SMELTING_LOG_BASE = 3;
const SMELTING_CATACLYSM_ACTIVATIONS_DIVISOR = 100;
const IGNITION_PERCENT_PER_INFUSION = 5;
const THERMAL_PRESSURE_PERCENT_PER_LEVEL = 1;
const THERMAL_PRESSURE_CORE_SHARE = 0.25;
const get_thermal_pressure_unleash_multiplier = () => 1 + THERMAL_PRESSURE_PERCENT_PER_LEVEL / 100 * rune_level("fire");
const fire_tribute_upgrades = {
    "fire_up001": new Upgrade(
        "Smelting",
        () => `+${format_number(get_smelting_percent(), 1)}% rune exp, doubled for 10s after using a rune Active`,
        [new ResourceRequirement("Energy", 1e8)],
        "fire",
        `${SMELTING_PERCENT_PER_ORDER}% × log₃(1 + all time rune activations) × ∛(1 + rune activations this Cataclysm / ${SMELTING_CATACLYSM_ACTIVATIONS_DIVISOR})`
    ),
    "fire_up002": new Upgrade(
        "Thermal Pressure",
        `+[${THERMAL_PRESSURE_PERCENT_PER_LEVEL}% × ${rune_icon("fire")}] all Essence unleashed below ${THERMAL_PRESSURE_CORE_SHARE * 100}% Core Essence`,
        [new ResourceRequirement("Energy", 1e9)],
        "fire"
    ),
    "fire_up003": new Upgrade(
        "Ignition",
        `+[${IGNITION_PERCENT_PER_INFUSION}% × infusion levels] Core Essence gain`,
        [new ResourceRequirement("Energy", 1e10)],
        "fire"
    ),
}

const TRIBUTE_4_UPGRADES = {
    air: air_tribute_upgrades,
    water: water_tribute_upgrades,
    earth: earth_tribute_upgrades,
    fire: fire_tribute_upgrades,
};

function has_upgrade(upgrade_id) {
    return player.bought_upgrades.includes(upgrade_id);
}

const get_runic_expansion_multiplier = () => has_upgrade("water_up001") ? 1 + Math.log10(1 + get_core_capacity() / RUNIC_EXPANSION_CAPACITY_DIVISOR) : 1;
const get_reservation_base_capacity = () => has_upgrade("water_up003") ? RESERVATION_BASE_CAPACITY_PER_INFUSION * get_total_infusion_levels() : 0;
const get_total_rune_levels = () => ["fire", "earth", "air", "water"].reduce((total, name) => total + rune_level(name), 0);
const get_tailwind_exp_percent = () => has_upgrade("air_up001") ? TAILWIND_EXP_PERCENT_PER_SQRT_TICK * Math.sqrt(generator_speed) : 0;
const get_tailwind_exp_multiplier = () => 1 + get_tailwind_exp_percent() / 100;
const get_stone_carving_multiplier =() => has_upgrade("earth_up001") ? 1 + STONE_CARVING_EXP_PERCENT_PER_LEVEL / 100 * get_total_rune_levels() : 1;
const get_lattice_per_5_bought = () => get_stability_multiplier() * get_geological_activity_multiplier();
const get_lattice_cap = () => Math.floor(player.crystals_bought * get_lattice_per_5_bought() / LATTICE_BOUGHT_PER_CRYSTAL);
const get_stabilisation_multiplier = () => has_upgrade("earth_up003") ? 1 + STABILISATION_PERCENT_PER_CRYSTAL / 100
    * Math.pow(get_total_crystals(), STABILISATION_CRYSTAL_EXPONENT) : 1;
const get_total_infusion_levels = () => Object.values(player.infusion_levels).reduce((total, level) => total + level, 0);
const get_smelting_percent = () => SMELTING_PERCENT_PER_ORDER * Math.log(1 + player.total_rune_activations) / Math.log(SMELTING_LOG_BASE)
    * Math.cbrt(1 + player.cataclysm_rune_activations / SMELTING_CATACLYSM_ACTIVATIONS_DIVISOR);
const get_smelting_multiplier = () => has_upgrade("fire_up001")
    ? 1 + get_smelting_percent() / 100 * (is_attunement_fire_active() ? SMELTING_ACTIVE_MULTIPLIER : 1) : 1;
const get_ignition_multiplier = () => has_upgrade("fire_up003") ? 1 + IGNITION_PERCENT_PER_INFUSION / 100 * get_total_infusion_levels() : 1;

const currently_unlockable_upgrades = {
    ...base_upgrades,
}
if (player.has_condensed) {
    Object.assign(currently_unlockable_upgrades, runic_upgrades);
}

function unlock_runic_upgrades() {
    player.has_condensed = true;
    Object.assign(currently_unlockable_upgrades, runic_upgrades);
}

// redraws only on a change
function sync_tribute_upgrades() {
    let changed = false;
    for (const [alignment, upgrades] of Object.entries(TRIBUTE_4_UPGRADES)) {
        const shown = has_tribute_reward(alignment, 3);
        const upgrade_ids = Object.keys(upgrades);
        if (shown === upgrade_ids[0] in currently_unlockable_upgrades) {
            continue;
        }
        changed = true;
        for (const upgrade_id of upgrade_ids) {
            if (shown) {
                currently_unlockable_upgrades[upgrade_id] = upgrades[upgrade_id];
            }
            else {
                delete currently_unlockable_upgrades[upgrade_id];
            }
        }
    }
    if (changed) {
        draw_upgrades();
    }
}

// Ionization: stored per tick, so a short buff only adds its real share instead of being snapshotted for the whole payout
let thunder_charge = 0;

on_generator_ticks(ticks => {
    if (are_crystals_generating && has_upgrade("air_up002")) {
        thunder_charge += get_generation_value() * ticks * get_thunder_store_share();
    }
});

function reset_thunder_charge() {
    thunder_charge = 0;
}

function thunder_on_crystals_end() {
    if (!has_upgrade("air_up002")) {
        return;
    }
    gain_energy(thunder_charge);
    reset_thunder_charge();
}

function get_current_upgrade_effect(upgrade_id) {
    switch (upgrade_id) {
        case "up001":
            return get_reverb_per_crystal() * get_total_crystals();
        case "up002":
            return player.extra_crystals;
        case "up003":
            return Math.pow(1 - get_actuation_percent() / 100, get_power_upgrade_count());
        case "up004":
            return get_attunement_percent();
        case "up005":
            return get_study_rate();
        case "up006":
            return get_defrag_multiplier();
    }
        
}

const power_bought_count_element = document.getElementById("power_bought_count");
const max_speed_upgrade_element = document.getElementById("max_speed_upgrade");
const min_speed_upgrade_element = document.getElementById("min_speed_upgrade");

function unlock_upgrades() {
    fade_in(upgrades_container);
    fade_in(extra_tabs_buttons_container);
    fade_in(power_bought_count_element);
    fade_in(max_speed_upgrade_element);
    fade_in(min_speed_upgrade_element);
}
if (!player.unlocked_goals.includes("go002")) {
    hide_element(upgrades_container);
    hide_element(extra_tabs_buttons_container);
    hide_element(power_bought_count_element);
    hide_element(max_speed_upgrade_element);
    hide_element(min_speed_upgrade_element);
}

function format_upgrade_effect(upgrade_id) {
    const effect = get_current_upgrade_effect(upgrade_id);
    switch (upgrade_id) {
        case "up001":
            return "Currently +" + format_number(effect, 2);
        case "up002": {
            const remaining_ms = get_crystal_growth_remaining_ms();
            return "Currently +" + format_number(effect) + (remaining_ms === null ? "" : ` [next: ${Math.ceil(remaining_ms / 1000)}s]`);
        }
        case "up003":
            return "Currently /" + format_number(1 / effect, 2); // divisor, not ×0.95^n: that reads ×0 after enough Power upgrades
        case "up004":
            return "Currently +" + format_number(effect, 2) + "%";
        case "up006":
            return "Currently /" + format_number(effect, 2); // "/": ÷ looks like + in Roboto Mono
        case "up005": {
            const target = player.study_target;
            return target ? `Currently studying ${rune_icon(target)} ${target} (+${format_number(get_rune_exp_value(effect, target), 2)} exp/sec)` : `Currently: ${is_touch_device ? "tap a rune's STUDY button" : "right-click a rune"}`;
        }
        case "air_up001":
            return `Currently +${format_number(get_tailwind_exp_percent())}% rune exp`;
        case "air_up002":
            return `Currently: stored ${format_number(thunder_charge)} Energy`;
        case "air_up003":
            return `Currently +${format_number(get_alteration_free_max_speed_upgrades())} free max ticks/sec upgrades`;
        case "water_up001":
            return `Currently ×${format_number(get_runic_expansion_multiplier(), 2)} rune exp`;
        case "water_up002":
            return `Currently +${format_number(get_ebb_and_flow_core_percent())}% gain, +${format_number(get_ebb_and_flow_unleash_percent())}% unleashed`;
        case "water_up003":
            return `Currently +${format_number(get_reservation_base_capacity())} before multipliers`;
        case "earth_up001":
            return `Currently +${format_number(STONE_CARVING_EXP_PERCENT_PER_LEVEL * get_total_rune_levels())}% rune exp`;
        case "earth_up002":
            return `Currently 1 each ${format_trimmed(get_crystal_growth_period_s(), 2)} seconds, up to ${format_number(get_lattice_cap())} grown`;
        case "fire_up002":
            return `Currently ×${format_number(get_thermal_pressure_unleash_multiplier(), 2)}`;
        case "fire_up001": {
            return `Currently ×${format_number(get_smelting_multiplier(), 2)} rune exp${is_attunement_fire_active() ? " (doubled)" : ""}`;
        }
        case "fire_up003":
            return `Currently +${format_number(IGNITION_PERCENT_PER_INFUSION * get_total_infusion_levels())}% Core Essence gain`;
        case "earth_up003":
            return `Currently +${format_number((get_stabilisation_multiplier() - 1) * 100, 1)}%`;
    }
    return "Currently " + format_number(effect, 3);
}

function draw_upgrades() {
    let upgrades_grid_object = document.getElementById("upgrades_grid");
    let html = "";
    for (const [upgrade_id, upgrade_data] of Object.entries(currently_unlockable_upgrades)) {
        let object_class = "upgrade upgrade_style_" + upgrade_data.style;
        let requirements = [];
        for (const resource_requirement of upgrade_data.resource_requirements) {
            requirements.push(`<p>${format_number(resource_requirement.value)} ${resource_requirement.name}</p>`);
        }
        let cost = `<div class="upgrade_cost">${requirements.join("")}</div>`;
        let effect = "";

        if (player.bought_upgrades.includes(upgrade_id)){
            object_class += " upgrade_bought";
            cost = "";
            effect = `<p class="upgrade_effect">${format_upgrade_effect(upgrade_id)}</p>`;
        }
        const corners = upgrade_data.style === "default" ? "" :
            ["top_left", "top_right"]
                .map(corner => `<span class="upgrade_corner upgrade_corner_${corner}">${alignment_small_icon(upgrade_data.style)}</span>`).join("");
        html += (
            `<div class="${object_class}" id="${upgrade_id}">` +
            `<p class="upgrade_header">${upgrade_data.name}</p>` +
            `<p class="upgrade_description">${upgrade_data.get_description()}</p>` +
            cost + effect + corners +
            (upgrade_data.hint ? `<span class="hover_hint">${upgrade_data.hint}</span>` : "") +
            `</div>`
        );
    }
    upgrades_grid_object.innerHTML = html;

    for (const upgrade_id of Object.keys(currently_unlockable_upgrades)) {
        if (!player.bought_upgrades.includes(upgrade_id)) {
            document.getElementById(upgrade_id).onclick = buy_upgrade;
        }
    }
    upgrades_render();
}

// one shared tooltip beside the cursor; the cards' own .hover_hint is the source (hidden in CSS).
// Listeners on the grid, which survives redraws
const upgrade_tooltip_element = document.getElementById("upgrade_tooltip");
const UPGRADE_TOOLTIP_OFFSET_PX = 14;
const upgrades_grid_element = document.getElementById("upgrades_grid");

function hide_upgrade_tooltip() {
    upgrade_tooltip_element.hidden = true;
}

upgrades_grid_element.addEventListener("mousemove", event => {
    // looked up on every move: a redraw (buying) replaces the card under a still cursor
    const hint = event.target.closest(".upgrade")?.querySelector(".hover_hint");
    if (!hint) {
        hide_upgrade_tooltip();
        return;
    }
    if (upgrade_tooltip_element.dataset.source_html !== hint.innerHTML) {
        upgrade_tooltip_element.dataset.source_html = hint.innerHTML;
        upgrade_tooltip_element.innerHTML = hint.innerHTML;
    }
    upgrade_tooltip_element.hidden = false;
    const box = upgrade_tooltip_element.getBoundingClientRect();
    let x = event.clientX + UPGRADE_TOOLTIP_OFFSET_PX;
    let y = event.clientY + UPGRADE_TOOLTIP_OFFSET_PX;
    if (x + box.width > window.innerWidth) {
        x = event.clientX - UPGRADE_TOOLTIP_OFFSET_PX - box.width;
    }
    if (y + box.height > window.innerHeight) {
        y = event.clientY - UPGRADE_TOOLTIP_OFFSET_PX - box.height;
    }
    upgrade_tooltip_element.style.transform = `translate(${Math.max(0, x)}px, ${Math.max(0, y)}px)`;
});
upgrades_grid_element.addEventListener("mouseleave", hide_upgrade_tooltip);

const upgrades_tab_button = document.getElementById("upgrades_button");

// compares to the last set string, not innerHTML: the browser rewrites innerHTML
function set_html_if_changed(element, html) {
    if (element && element.dataset.last_text !== html) {
        element.dataset.last_text = html;
        element.innerHTML = html;
    }
}

function upgrades_render() {
    sync_tribute_upgrades(); // may redraw, which calls back here once with the new set
    const any_buyable = Object.entries(currently_unlockable_upgrades).some(
        ([upgrade_id, upgrade_data]) => !player.bought_upgrades.includes(upgrade_id) && upgrade_data.check_requirements());
    upgrades_tab_button.classList.toggle("has_notification", any_buyable);

    for (const [upgrade_id, upgrade_data] of Object.entries(currently_unlockable_upgrades)) {
        let object = document.getElementById(upgrade_id);
        if (!object) {
            continue;
        }

        if (typeof upgrade_data.description === "function") {
            set_html_if_changed(object.querySelector(".upgrade_description"), upgrade_data.get_description());
        }

        if (player.bought_upgrades.includes(upgrade_id)){
            set_html_if_changed(object.querySelector(".upgrade_effect"), format_upgrade_effect(upgrade_id));
            continue;
        }

        if (upgrade_data.check_requirements()) {
            object.classList.add("object_clickable")
            object.classList.remove("object_non_clickabale")
        }
        else {
            object.classList.remove("object_clickable")
            object.classList.add("object_non_clickabale")
        }

    }
}

// is_drawn: false when the caller redraws once after several
function buy_upgrade_by_id(upgrade_id, is_drawn = true) {
    const upgrade_data = currently_unlockable_upgrades[upgrade_id];
    if (!upgrade_data || player.bought_upgrades.includes(upgrade_id)) {
        return false;
    }
    if (!upgrade_data.check_requirements()){
        return false;
    }
    for (const resource_requirement of upgrade_data.resource_requirements){
        resource_interfaces[resource_requirement.name].subtract(resource_requirement.value);
    }
    player.bought_upgrades.push(upgrade_id);
    if (is_drawn) {
        draw_upgrades();
    }
    return true;
}

function buy_upgrade() {
    buy_upgrade_by_id(this.id);
}

// wait for all scripts: effects use later files
window.addEventListener("DOMContentLoaded", draw_upgrades);
