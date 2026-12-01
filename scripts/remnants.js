"use strict";

const remnants_tab_button = document.getElementById("remnants_button");
const remnants_balance_element = document.getElementById("remnants_balance");
const remnants_columns_element = document.getElementById("remnants_columns");

const REMNANT_ROW_COSTS = [5, 10, 20, 40];
const LEARN_1_EXP_PERCENT_PER_CATACLYSM = 5;
// get_current (optional) replaces the price once bought; requires: the card above
const placeholder_item = (column, row) =>
    ({id: `${column}_${row + 1}`, description: "TBD", cost: REMNANT_ROW_COSTS[row], requires: row > 0 ? `${column}_${row}` : null});
const placeholder_items = column => REMNANT_ROW_COSTS.map((cost, row) => placeholder_item(column, row));
const REMNANT_SHOP = {
    expedite: {title: "EXPEDITE", items: [
        {id: "expedite_1", description: "Keep bought Upgrades on Compress", cost: REMNANT_ROW_COSTS[0], requires: null},
        {id: "expedite_2", description: "Keep half of bought min ticks/sec upgrades on Cataclysm", cost: REMNANT_ROW_COSTS[1], requires: "expedite_1"},
        {id: "expedite_3", description: "Keep 1 level of every rune on Cataclysm", cost: REMNANT_ROW_COSTS[2], requires: "expedite_2"},
        {id: "expedite_4", description: "Compress only resets Energy", cost: REMNANT_ROW_COSTS[3], requires: "expedite_3"},
    ]},
    automate: {title: "AUTOMATE", items: [
        {id: "automate_1", description: "Auto-buy toggles for Power and tick speed upgrades", cost: REMNANT_ROW_COSTS[0], requires: null},
        {id: "automate_2", description: "Auto-buy toggles for Crystals and Upgrades", cost: REMNANT_ROW_COSTS[1], requires: "automate_1"},
        {id: "automate_3", description: "Tributes complete on reaching their requirement, no pouring", cost: REMNANT_ROW_COSTS[2], requires: "automate_2"},
        {id: "automate_4", description: "Toggle to auto-Unleash", cost: REMNANT_ROW_COSTS[3], requires: "automate_3"},
    ]},
    expand: {title: "LEARN", items: [
        {id: "expand_1", description: `+${LEARN_1_EXP_PERCENT_PER_CATACLYSM}% rune exp gain per Cataclysm (all time)`, cost: REMNANT_ROW_COSTS[0], requires: null,
            get_current: () => `Currently ×${format_number(get_learn_1_exp_multiplier(), 2)}`},
        {id: "expand_2", description: "Right-click a rune Active to auto-activate it (at most one)", cost: REMNANT_ROW_COSTS[1], requires: "expand_1",
            get_current: get_auto_active_text},
        {id: "expand_3", description: "Defragmentation also divides rune level up requirements", cost: REMNANT_ROW_COSTS[2], requires: "expand_2"},
        {id: "expand_4", description: "Auto-buy toggle for Infusions", cost: REMNANT_ROW_COSTS[3], requires: "expand_3"},
    ]},
};
const REMNANT_ITEMS = Object.fromEntries(Object.values(REMNANT_SHOP).flatMap(column => column.items).map(item => [item.id, item]));

function has_remnant_upgrade(id) {
    return player.remnant_upgrades.includes(id);
}

function get_learn_1_exp_multiplier() {
    return has_remnant_upgrade("expand_1") ? 1 + LEARN_1_EXP_PERCENT_PER_CATACLYSM / 100 * player.cataclysms : 1;
}

function get_auto_active_text() {
    const effect = player.auto_active === null ? null : get_rune_effect_by_id(player.auto_active);
    if (!effect) {
        return "Currently: not selected";
    }
    const rune = effect.rune_name[0].toUpperCase() + effect.rune_name.slice(1);
    return `Currently: ${rune}[${effect.unlock_level}]`;
}

function is_remnant_upgrade_revealed(id) {
    const requires = REMNANT_ITEMS[id].requires;
    return requires === null || has_remnant_upgrade(requires);
}

function can_buy_remnant_upgrade(id) {
    return !has_remnant_upgrade(id) && is_remnant_upgrade_revealed(id) && player.realm_remnants >= REMNANT_ITEMS[id].cost;
}

function buy_remnant_upgrade(id) {
    if (!can_buy_remnant_upgrade(id)) {
        return;
    }
    player.realm_remnants -= REMNANT_ITEMS[id].cost;
    player.remnant_upgrades.push(id);
}

const remnant_cards = {};
const remnant_card_parts = {};
for (const column of Object.values(REMNANT_SHOP)) {
    const column_element = document.createElement("div");
    column_element.className = "remnants_column";
    column_element.innerHTML = `<p class="remnants_column_title">${column.title}</p>`;
    for (const item of column.items) {
        const card = document.createElement("div");
        card.className = "upgrade remnant_upgrade";
        card.innerHTML =
            `<p class="upgrade_description">${item.description}</p>` +
            `<div class="upgrade_cost"><p>${format_number(item.cost)} ${realm_remnant_icon()}</p></div>` +
            `<p class="upgrade_effect"></p>`;
        card.onclick = () => buy_remnant_upgrade(item.id);
        column_element.appendChild(card);
        remnant_cards[item.id] = card;
        const parts = {
            description_element: card.querySelector(".upgrade_description"),
            effect_element: card.querySelector(".upgrade_effect"),
            cryptic_description: encrypt_html(item.description),
            is_revealed: is_remnant_upgrade_revealed(item.id),
        };
        if (!parts.is_revealed) {
            parts.description_element.innerHTML = cipher_html(parts.cryptic_description);
        }
        remnant_card_parts[item.id] = parts;
    }
    remnants_columns_element.appendChild(column_element);
}

let is_remnants_tab_shown = player.cataclysms > 0;
if (!is_remnants_tab_shown) {
    hide_element(remnants_tab_button);
}

// is_engine: in the Engine area, so AUTO ALL switches it
const are_speed_upgrades_unlocked = () => player.unlocked_goals.includes("go002");
const AUTO_BUY_TOGGLES = {
    power: {is_engine: true, is_available: () => has_remnant_upgrade("automate_1")},
    max_speed: {is_engine: true, is_available: () => has_remnant_upgrade("automate_1") && are_speed_upgrades_unlocked()},
    min_speed: {is_engine: true, is_available: () => has_remnant_upgrade("automate_1") && are_speed_upgrades_unlocked()},
    crystals: {is_engine: true, is_available: () => has_remnant_upgrade("automate_2") && player.unlocked_goals.includes("go001")},
    upgrades: {is_engine: false, is_available: () => has_remnant_upgrade("automate_2")},
    infusions: {is_engine: false, is_available: () => has_remnant_upgrade("expand_4")},
};
const is_auto_buying = key => player.auto_buy[key] && AUTO_BUY_TOGGLES[key].is_available();

function show_auto_buy_toggle(toggle, is_shown) {
    toggle.is_shown = is_shown;
    if (is_shown) {
        toggle.element.style.display = "";
        fade_in(toggle.element);
    }
    else {
        toggle.element.style.display = "none";
        hide_element(toggle.element);
    }
}

for (const [key, toggle] of Object.entries(AUTO_BUY_TOGGLES)) {
    toggle.element = document.getElementById(`${key}_auto_buy_toggle`);
    const checkbox = document.getElementById(`${key}_auto_buy_checkbox`); // none for infusions
    toggle.checkbox = checkbox;
    if (checkbox) {
        checkbox.checked = player.auto_buy[key];
        checkbox.onchange = () => { player.auto_buy[key] = checkbox.checked; };
    }
    toggle.is_shown = toggle.is_available();
    if (!toggle.is_shown) {
        show_auto_buy_toggle(toggle, false);
    }
}

const infusion_mode_buttons = document.querySelectorAll("#infusions_auto_buy_toggle .auto_buy_mode");
function render_infusion_auto_mode() {
    const mode = player.auto_buy.infusions ? "on" : "off";
    for (const button of infusion_mode_buttons) {
        const is_selected = button.dataset.mode === mode;
        button.classList.toggle("is_selected", is_selected);
        button.setAttribute("aria-checked", is_selected);
        button.setAttribute("role", "radio");
    }
}
for (const button of infusion_mode_buttons) {
    button.onclick = () => {
        player.auto_buy.infusions = button.dataset.mode === "on";
        render_infusion_auto_mode();
    };
}
render_infusion_auto_mode();

const available_auto_buy_toggles = () => Object.entries(AUTO_BUY_TOGGLES).filter(([key, toggle]) => toggle.is_engine && toggle.is_available());
const all_auto_buy_toggle = {
    element: document.getElementById("all_auto_buy_toggle"),
    checkbox: document.getElementById("all_auto_buy_checkbox"),
    is_available: () => available_auto_buy_toggles().length > 0,
};
all_auto_buy_toggle.checkbox.onchange = () => {
    for (const [key, toggle] of available_auto_buy_toggles()) {
        player.auto_buy[key] = all_auto_buy_toggle.checkbox.checked;
        toggle.checkbox.checked = all_auto_buy_toggle.checkbox.checked;
    }
};
all_auto_buy_toggle.is_shown = all_auto_buy_toggle.is_available();
if (!all_auto_buy_toggle.is_shown) {
    show_auto_buy_toggle(all_auto_buy_toggle, false);
}

function auto_buy_speed_upgrades() {
    const options = [];
    if (is_auto_buying("max_speed")) {
        options.push({get_cost: get_max_speed_upgrade_cost, buy: buy_max_speed_upgrade});
    }
    if (is_auto_buying("min_speed")) {
        options.push({get_cost: get_min_speed_upgrade_cost, buy: buy_min_speed_upgrade});
    }
    while (options.length > 0) {
        const cheapest = options.reduce((a, b) => b.get_cost() < a.get_cost() ? b : a);
        if (player.energy < cheapest.get_cost()) {
            return;
        }
        cheapest.buy();
    }
}

// once a game second, not every tick: offline replay runs millions of ticks
const AUTO_BUY_UPGRADES_INTERVAL_MS = 1000;
let last_auto_buy_upgrades_at = 0;

function auto_buy_upgrades() {
    const now = now_ms();
    if (Math.abs(now - last_auto_buy_upgrades_at) < AUTO_BUY_UPGRADES_INTERVAL_MS) {
        return;
    }
    last_auto_buy_upgrades_at = now;
    const bought = new Set(player.bought_upgrades);
    let has_bought = false;
    for (const id of Object.keys(currently_unlockable_upgrades)) {
        if (!bought.has(id) && buy_upgrade_by_id(id, false)) {
            has_bought = true;
        }
    }
    if (has_bought) {
        draw_upgrades();
    }
}

const AUTO_BUY_INFUSIONS_MAX_PER_TICK = 1000;
function auto_buy_infusions() {
    const ids = Object.keys(INFUSIONS).filter(is_infusion_available);
    for (let bought = 0; ids.length > 0 && bought < AUTO_BUY_INFUSIONS_MAX_PER_TICK; bought++) {
        const cheapest = ids.reduce((a, b) => get_infusion_cost(b) < get_infusion_cost(a) ? b : a);
        if (!buy_infusion(cheapest)) {
            return;
        }
    }
}

// rarer buys first: Power auto-buy would otherwise spend every bit of Energy
function remnants_tick() {
    if (is_auto_buying("upgrades")) {
        auto_buy_upgrades();
    }
    if (is_auto_buying("infusions")) {
        auto_buy_infusions();
    }
    auto_buy_speed_upgrades();
    if (is_auto_buying("crystals")) {
        while (player.energy >= get_current_ctystal_cost()) {
            buy_a_crystal();
        }
    }
    if (is_auto_buying("power")) {
        buy_max_power_upgrades();
    }
}

function remnants_render() {
    if (!is_remnants_tab_shown && player.cataclysms > 0) {
        is_remnants_tab_shown = true;
        fade_in(remnants_tab_button);
    }
    for (const toggle of [...Object.values(AUTO_BUY_TOGGLES), all_auto_buy_toggle]) {
        const is_available = toggle.is_available();
        if (is_available !== toggle.is_shown) {
            show_auto_buy_toggle(toggle, is_available);
        }
    }
    const available = available_auto_buy_toggles();
    all_auto_buy_toggle.checkbox.checked = available.length > 0 && available.every(([key]) => player.auto_buy[key]);
    const is_open = sub_tabs_manager.current_tab === "remnants_button";
    const affordable = Object.keys(REMNANT_ITEMS).filter(can_buy_remnant_upgrade);
    player.seen_affordable_remnants = is_open ? affordable : player.seen_affordable_remnants.filter(id => affordable.includes(id));
    const has_new_affordable = affordable.some(id => !player.seen_affordable_remnants.includes(id));
    remnants_tab_button.classList.toggle("has_notification", is_remnants_tab_shown && has_new_affordable);
    if (!is_open) {
        return;
    }
    set_html_if_changed(remnants_balance_element, `${format_number(player.realm_remnants)} ${realm_remnant_icon()}`);
    for (const [id, card] of Object.entries(remnant_cards)) {
        const parts = remnant_card_parts[id];
        if (!parts.is_revealed && is_remnant_upgrade_revealed(id)) {
            parts.is_revealed = true;
            show_decrypted(parts.description_element, parts.cryptic_description, REMNANT_ITEMS[id].description);
        }
        const is_bought = has_remnant_upgrade(id);
        const get_current = REMNANT_ITEMS[id].get_current;
        set_text(parts.effect_element, is_bought && get_current ? get_current() : "");
        card.classList.toggle("upgrade_bought", is_bought);
        card.classList.toggle("object_clickable", !is_bought && can_buy_remnant_upgrade(id));
        card.classList.toggle("object_non_clickabale", !is_bought && !can_buy_remnant_upgrade(id));
    }
}
