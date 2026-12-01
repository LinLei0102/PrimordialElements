"use strict";


const resources_panel_element = document.getElementById("resources_panel");
const resources_energy_element = document.getElementById("resources_energy_value");
const resources_runes_element = document.getElementById("resources_runes");
const resources_shards_element = document.getElementById("resources_shards");
const resources_remnants_value_element = document.getElementById("resources_remnants_value");
resources_remnants_value_element.insertAdjacentHTML("beforebegin", realm_remnant_icon());
const resources_empty_shards_value_element = document.getElementById("resources_empty_shards_value");
resources_empty_shards_value_element.insertAdjacentHTML("beforebegin", shard_icon());

function build_resource_items(row_element, get_icon) {
    const values = {};
    for (const name of ALIGNMENTS) {
        const item = document.createElement("span");
        item.className = "resources_item";
        item.innerHTML = `${get_icon(name)}<span></span>`;
        row_element.appendChild(item);
        values[name] = item.lastElementChild;
    }
    return values;
}

const resources_rune_values = build_resource_items(resources_runes_element, rune_icon);
const resources_shard_values = build_resource_items(resources_shards_element, elemental_shard_icon);

const resources_shard_details = {};
for (const name of ALIGNMENTS) {
    const detail = document.createElement("span");
    detail.className = "resources_detail";
    resources_shard_values[name].parentElement.appendChild(detail);
    resources_shard_details[name] = {element: detail, count: null};
}

function render_shard_details() {
    for (const name of ALIGNMENTS) {
        const detail = resources_shard_details[name];
        if (detail.count !== get_shard_count(name)) {
            detail.count = get_shard_count(name);
            detail.element.innerHTML = get_shard_bonus_html(name);
        }
    }
}

const STATUS_LINE_GAP_PX = 12;

function update_status_space() {
    const space = is_resources_panel_shown ? resources_panel_element.offsetHeight + 6 + STATUS_LINE_GAP_PX : 0;
    document.documentElement.style.setProperty("--status_space", `${space}px`);
}

window.addEventListener("resize", update_status_space);

let is_resources_panel_shown = null; // null until the first render, which shows/hides without fading

const resources_after_cataclysm_elements = document.querySelectorAll(".resources_after_cataclysm");
let are_cataclysm_resources_shown = null;

function render_cataclysm_resources_visibility() {
    const shown = player.cataclysms > 0;
    if (shown === are_cataclysm_resources_shown) {
        return;
    }
    const is_first_render = are_cataclysm_resources_shown === null;
    are_cataclysm_resources_shown = shown;
    for (const element of resources_after_cataclysm_elements) {
        element.style.display = shown ? "" : "none";
        if (shown && !is_first_render) {
            element.style.opacity = 0;
            fade_in(element);
        }
    }
    update_status_space();
}

function render_resources_visibility() {
    render_cataclysm_resources_visibility();
    const shown = player.has_condensed && !is_cataclysm_anim_playing;
    if (shown === is_resources_panel_shown) {
        return;
    }
    const is_first_render = is_resources_panel_shown === null;
    is_resources_panel_shown = shown;
    resources_panel_element.style.display = shown ? "" : "none";
    update_status_space();
    if (!shown) {
        hide_element(resources_panel_element);
    }
    else if (is_first_render) {
        resources_panel_element.style.opacity = 1;
        resources_panel_element.style.visibility = "visible";
    }
    else {
        fade_in(resources_panel_element);
    }
}

function resources_render() {
    render_resources_visibility();
    if (!is_resources_panel_shown) {
        return;
    }
    set_text(resources_energy_element, format_number(player.energy));
    set_text(resources_empty_shards_value_element, format_number(player.empty_shards));
    for (const name of ALIGNMENTS) {
        set_text(resources_rune_values[name], format_number(player.runes[name].level));
        set_text(resources_shard_values[name], format_number(player.elemental_shards[name]));
    }
    set_text(resources_remnants_value_element, format_number(player.realm_remnants));
    render_shard_details();
}
