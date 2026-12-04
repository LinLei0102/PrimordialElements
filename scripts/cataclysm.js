"use strict";

const cataclysm_buttons = [...document.querySelectorAll(".cataclysm_button")];
const cataclysm_fill_elements = cataclysm_buttons.map(button => button.querySelector(".cataclysm_fill"));
const cataclysm_preview_elements = cataclysm_buttons.map(button => button.querySelector(".cataclysm_preview"));
const cataclysm_modal = document.getElementById("cataclysm_modal");
const cataclysm_choices_element = document.getElementById("cataclysm_choices");
const cataclysm_confirm_button = document.getElementById("cataclysm_confirm_button");

const CATACLYSM_MIN_ENERGY = 1e8;
const get_cataclysm_energy = () => player.energy_earned_this_cataclysm;
const CATACLYSM_HOLD_MS = 2000;
const ALIGNMENTS = ["fire", "earth", "air", "water"];

const ELEMENTAL_SHARD_MIN_LOG10 = 8;
const ELEMENTAL_SHARD_STEP_LOG10 = 2;

let cataclysm_hold_started_at = null;
let selected_alignment = null;
let last_cataclysm_preview = null;

function can_cataclysm() {
    return get_cataclysm_energy() >= CATACLYSM_MIN_ENERGY;
}

// the tiny nudge keeps exact powers of 100 from rounding just under a step
function get_elemental_shard_gain(energy) {
    if (energy < Math.pow(10, ELEMENTAL_SHARD_MIN_LOG10)) {
        return 0;
    }
    return 1 + Math.floor((Math.log10(energy) - ELEMENTAL_SHARD_MIN_LOG10) / ELEMENTAL_SHARD_STEP_LOG10 + 1e-9);
}

function get_energy_for_elemental_shards(shards) {
    return Math.pow(10, ELEMENTAL_SHARD_MIN_LOG10 + ELEMENTAL_SHARD_STEP_LOG10 * (shards - 1));
}

// only a new best for that element adds any
function get_new_elemental_shards(name, energy) {
    return Math.max(0, get_elemental_shard_gain(energy) - player.elemental_shards[name]);
}

function cataclysm(alignment) {
    check_cataclysm_feats();
    player.bought_basics_this_cataclysm = false;
    if (player.alignment) {
        player.elemental_shards[player.alignment] += get_new_elemental_shards(player.alignment, get_cataclysm_energy());
        player.cataclysms_by_alignment[player.alignment] += 1;
    }
    const remnants_gained = get_elemental_shard_gain(get_cataclysm_energy());
    player.realm_remnants += remnants_gained;
    player.total_realm_remnants += remnants_gained;
    player.max_energy_this_cataclysm = 0;
    player.energy_earned_this_cataclysm = 0;
    const kept_min_speed_bought = has_remnant_upgrade("expedite_2") ? Math.floor(player.start_speed_bought / 2) : 0;
    reset_condense_layer();
    player.start_speed_bought = kept_min_speed_bought;
    player.empty_shards = 0;
    reset_tributes();
    reset_core();
    reset_unleash();

    // edit in place: the Rune objects keep references to these
    const kept_level = has_remnant_upgrade("expedite_3") ? 1 : 0;
    for (const rune_object of Object.values(all_runes)) {
        const rune = rune_object.player_rune_object;
        rune.level = kept_level;
        rune.progress = 0; // revealed_effects is kept: seen effects stay readable, shown as off until their level again
        rune_object.last_fill_percentage = null;
        rune_object.build_effect_table();
    }

    // must match the defaults in game.js
    player.activations = {};
    player.rune_activation_times = [];
    player.water_ebb = {started_at: 0, half_period_s: 0};
    player.air_target = "air";
    player.air_next_target = null;
    player.air_switch_at = 0;
    player.earth_focus = {target: "earth", switch_at: 0};

    player.alignment = alignment;
    player.cataclysms += 1;
    player.cataclysm_started_at = now_ms();
    player.cataclysm_rune_activations = 0;
    is_alignment_glow_waiting = true;
}

const alignment_glow_element = document.getElementById("alignment_glow");
let is_alignment_glow_waiting = false; // during a Cataclysm: stays off until the reset animation ends

function fade_out_alignment_glow(duration_ms) {
    is_alignment_glow_waiting = true;
    alignment_glow_element.style.transition = `opacity ${duration_ms}ms linear`;
}

function render_alignment_glow() {
    if (is_alignment_glow_waiting && !is_cataclysm_anim_playing) {
        is_alignment_glow_waiting = false;
        alignment_glow_element.style.transition = "";
    }
    const visible = player.alignment !== null && !is_alignment_glow_waiting && main_tabs_manager.current_tab === "generator_button";
    if (visible) {
        const glow_class = "alignment_glow_" + player.alignment;
        if (alignment_glow_element.className.replace(" is_visible", "") !== glow_class) {
            alignment_glow_element.className = glow_class;
            void alignment_glow_element.offsetWidth;
        }
    }
    alignment_glow_element.classList.toggle("is_visible", visible);
}

function start_cataclysm_hold() {
    if (can_cataclysm() && cataclysm_modal.hidden) {
        cataclysm_hold_started_at = Date.now();
    }
}

function cancel_cataclysm_hold() {
    if (!cataclysm_modal.hidden) {
        return;
    }
    cataclysm_hold_started_at = null;
    for (const fill of cataclysm_fill_elements) {
        fill.style.transform = "scaleX(0)";
    }
}

for (const button of cataclysm_buttons) {
    button.addEventListener("mousedown", start_cataclysm_hold);
    button.addEventListener("touchstart", start_cataclysm_hold);
    for (const event_name of ["mouseup", "mouseleave", "touchend", "touchcancel"]) {
        button.addEventListener(event_name, cancel_cataclysm_hold);
    }
}

function open_cataclysm_modal() {
    cataclysm_modal.hidden = false;
    select_alignment(null);
}

function close_cataclysm_modal() {
    cataclysm_modal.hidden = true;
    select_alignment(null);
    cancel_cataclysm_hold();
}

function select_alignment(name) {
    selected_alignment = name;
    for (const choice of cataclysm_choices_element.querySelectorAll(".cataclysm_choice")) {
        choice.classList.toggle("is_selected", choice.dataset.alignment === name);
    }
    cataclysm_choices_element.classList.toggle("has_selection", name !== null);
    cataclysm_confirm_button.disabled = !name;
}

const ALIGNMENT_DESCRIPTIONS = {
    fire: "Fast<br>Burst",
    earth: "Steady<br>Crystals",
    air: "Steady<br>Combos",
    water: "Steady<br>Volume",
};

cataclysm_choices_element.innerHTML = ALIGNMENTS.map(name =>
    `<button class="cataclysm_choice cataclysm_choice_${name}" data-alignment="${name}">${alignment_icon(name)}` +
    `<span class="cataclysm_choice_description">${ALIGNMENT_DESCRIPTIONS[name]}</span></button>`).join("");
for (const choice of cataclysm_choices_element.querySelectorAll(".cataclysm_choice")) {
    choice.addEventListener("click", () => select_alignment(choice.dataset.alignment));
}
select_alignment(null);

cataclysm_confirm_button.addEventListener("click", () => {
    if (!selected_alignment) {
        return;
    }
    const alignment = selected_alignment;
    close_cataclysm_modal();
    play_cataclysm_animation(alignment, () => cataclysm(alignment));
});

cataclysm_modal.addEventListener("click", event => {
    if (event.target === cataclysm_modal) {
        close_cataclysm_modal();
    }
});

function render_cataclysm_preview(enabled) {
    let html = "";
    if (!enabled) {
        html = `Earn ${format_number(Math.ceil(CATACLYSM_MIN_ENERGY - get_cataclysm_energy()))} more Energy`;
    }
    else {
        const energy = get_cataclysm_energy();
        const still_needed = shards => format_number(Math.ceil(get_energy_for_elemental_shards(shards) - energy));
        const gain = get_elemental_shard_gain(energy);
        const remnants_html = `+${format_number(gain)} ${realm_remnant_icon()}`;
        const remnants_next = still_needed(gain + 1);
        if (!player.alignment) {
            html = `${remnants_html} [next: ${remnants_next} Energy]`;
        }
        else {
            const best = Math.max(player.elemental_shards[player.alignment], gain);
            const shards_html = `+${format_number(get_new_elemental_shards(player.alignment, energy))} ${elemental_shard_icon(player.alignment)}`;
            const shards_next = still_needed(best + 1);
            html = remnants_next === shards_next
                ? `${remnants_html} ${shards_html}<br>[next: ${remnants_next} Energy]`
                : `${remnants_html} [next: ${remnants_next} Energy]<br>${shards_html} [next: ${shards_next} Energy]`;
        }
    }
    if (html !== last_cataclysm_preview) {
        last_cataclysm_preview = html;
        for (const preview of cataclysm_preview_elements) {
            preview.innerHTML = html;
        }
    }
}

const cataclysm_shard_hint_element = document.getElementById("cataclysm_shard_hint");
let last_cataclysm_shard_hint = null;

function render_cataclysm_shard_hint(enabled) {
    const html = enabled && player.alignment ? `Shard bonus: ${get_shard_scaling_html(player.alignment)}` : "";
    if (html !== last_cataclysm_shard_hint) {
        last_cataclysm_shard_hint = html;
        cataclysm_shard_hint_element.innerHTML = html;
    }
}

const cataclysm_panel_element = document.getElementById("cataclysm_panel");
const actives_panel_for_size = document.getElementById("actives_panel");
const CATACLYSM_PANEL_GAP_PX = 12;
let is_cataclysm_panel_shown = null; // null until the first render, which shows/hides without fading

const CATACLYSM_PANEL_TABS = {
    compress: {title: "Compress", icon: shard_icon()},
    cataclysm: {title: "Cataclysm", icon: `<svg class="rune_icon infusion_icon" role="img" aria-label="cataclysm"><use href="#infusion_icon"></use></svg>`},
};
const cataclysm_panel_tabs_element = document.getElementById("cataclysm_panel_tabs");
const cataclysm_panel_panes = [...cataclysm_panel_element.querySelectorAll(".cataclysm_panel_pane")];
let cataclysm_panel_tab = "cataclysm";

for (const [name, tab] of Object.entries(CATACLYSM_PANEL_TABS)) {
    const button = document.createElement("button");
    button.className = "actives_tab_button";
    button.dataset.tab = name;
    button.title = tab.title;
    button.innerHTML = tab.icon;
    button.addEventListener("click", () => { cataclysm_panel_tab = name; });
    cataclysm_panel_tabs_element.appendChild(button);
}

function render_cataclysm_panel_tabs() {
    for (const button of cataclysm_panel_tabs_element.children) {
        button.classList.toggle("is_active", button.dataset.tab === cataclysm_panel_tab);
    }
    for (const pane of cataclysm_panel_panes) {
        pane.hidden = pane.dataset.pane !== cataclysm_panel_tab;
    }
}

function render_cataclysm_panel() {
    const shown = player.cataclysms > 0 && !is_cataclysm_anim_playing;
    cataclysm_panel_element.style.display = shown && main_tabs_manager.current_tab === "generator_button" ? "" : "none";
    if (shown !== is_cataclysm_panel_shown) {
        const is_first_render = is_cataclysm_panel_shown === null;
        is_cataclysm_panel_shown = shown;
        if (!shown) {
            hide_element(cataclysm_panel_element);
        }
        else if (is_first_render) {
            cataclysm_panel_element.style.opacity = 1;
            cataclysm_panel_element.style.visibility = "visible";
        }
        else {
            fade_in(cataclysm_panel_element);
        }
    }
    if (shown) {
        render_cataclysm_panel_tabs();
        fit_cataclysm_panel();
    }
}

function fit_cataclysm_panel() {
    if (getComputedStyle(cataclysm_panel_element).position !== "absolute") {
        cataclysm_panel_element.style.right = "";
        cataclysm_panel_element.style.height = "";
        return;
    }
    const actives_height = actives_panel_for_size.getBoundingClientRect().height;
    if (actives_height > 0) {
        cataclysm_panel_element.style.height = actives_height + "px";
    }
    const boxes = [current_goal_container, document.getElementById("energy_container")].map(box => box.getBoundingClientRect()).filter(rect => rect.width > 0);
    if (boxes.length === 0) {
        return;
    }
    const boxes_left = Math.min(...boxes.map(rect => rect.left));
    cataclysm_panel_element.style.right = Math.ceil(document.documentElement.clientWidth - boxes_left - window.scrollX + CATACLYSM_PANEL_GAP_PX) + "px";
}

const cataclysm_rune_reset_element = document.getElementById("cataclysm_rune_reset");

function cataclysm_render() {
    render_alignment_glow();
    render_cataclysm_panel();
    set_text(cataclysm_rune_reset_element, has_remnant_upgrade("expedite_3") ? "rune levels above 1" : "all rune levels");
    const enabled = can_cataclysm();
    for (const button of cataclysm_buttons) {
        button.disabled = !enabled;
    }
    render_cataclysm_preview(enabled);
    render_cataclysm_shard_hint(enabled);
    if (cataclysm_hold_started_at === null || !cataclysm_modal.hidden) {
        return;
    }
    if (!enabled) {
        cancel_cataclysm_hold();
        return;
    }
    const fraction = Math.min(1, (Date.now() - cataclysm_hold_started_at) / CATACLYSM_HOLD_MS);
    for (const fill of cataclysm_fill_elements) {
        fill.style.transform = `scaleX(${fraction})`;
    }
    if (fraction >= 1) {
        open_cataclysm_modal();
    }
}
