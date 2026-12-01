"use strict";

const FEAT_ICON_DIR = "assets/icons/feats/";
const FEAT_EXP_MULTIPLIER = 2;

const feats_grid_element = document.getElementById("feats_grid");

// leaving an alignment always earns its first shard, so owning one means it was done
function cataclysm_feat(title, alignment, icon) {
    return {
        title: title,
        icon: icon,
        condition_html: `Cataclysm while in ${alignment_small_icon(alignment)} realm`,
        is_met: () => player.elemental_shards[alignment] >= 1,
        reward_parts: ["×2", "exp"],
        exp_rune: alignment,
    };
}

const SWEET_MEMORIES_PERCENT_PER_ORDER = 5;
const SELF_CONTROL_FREE_CRYSTALS = 5;
const SELF_CONTROL_FREE_POWER_UPGRADES = 5;

// reward_parts: the rune icon (exp_rune) sits between the first two. Feats with is_met false are awarded by an event (award_feat)
const feats = {
    "fe001": cataclysm_feat("Check out my mixtape", "fire", "fire.png"),
    "fe002": cataclysm_feat("Taken for Granite", "earth", "stone.jpg"),
    "fe003": cataclysm_feat("Air to the Throne", "air", "wind.png"),
    "fe004": cataclysm_feat("Squirtle Cosplay", "water", "water.png"),
    "fe005": {
        title: "Wait, it's all Nodebuster?",
        icon: "always_has_been.jpg",
        is_image_squeezed: true,
        condition_html: "Unlock Primordial Knowledge",
        is_met: () => player.unlocked_goals.includes("go005"),
        reward_parts: [],
        has_star: false,
    },
    "fe006": {
        title: "Maidenless and Runeless",
        icon: "nyet.jpg",
        condition_html: `Cataclysm without any ${shard_icon()}`,
        is_met: () => false,
        reward_parts: ["×2 all rune exp"],
        exp_rune: "all",
    },
    "fe007": {
        title: "Sweet Memories",
        icon: "rember.png",
        condition_html: "Buy every Remnants upgrade",
        is_met: () => Object.keys(REMNANT_ITEMS).every(has_remnant_upgrade),
        reward_parts: [`+[${SWEET_MEMORIES_PERCENT_PER_ORDER}% × log₁₀(Remnants)] Power`],
        get_live_reward: () => `+${format_number((get_feat_power_multiplier() - 1) * 100, 2)}% ` +
            `[${SWEET_MEMORIES_PERCENT_PER_ORDER}% × log₁₀(Remnants)] Power`,
    },
    "fe008": {
        title: "Self Control",
        icon: "monk.jpg",
        condition_html: "Cataclysm without buying any Power, crystal or ticks/sec upgrades",
        is_met: () => false,
        reward_parts: [`+${SELF_CONTROL_FREE_CRYSTALS} free crystals, +${SELF_CONTROL_FREE_POWER_UPGRADES} free Power upgrades`],
    },
};

for (const feat of Object.values(feats)) {
    feat.cryptic_title = cryptic_string(feat.title);
    feat.cryptic_reward_parts = feat.reward_parts.map(cryptic_string);
}

player.feats = player.feats.filter(feat_id => feat_id in feats);
player.decrypted_feats = player.decrypted_feats.filter(feat_id => feat_id in feats);

function get_feat_exp_multiplier(rune_name) {
    return player.feats.reduce((total, feat_id) => [rune_name, "all"].includes(feats[feat_id].exp_rune) ? total * FEAT_EXP_MULTIPLIER : total, 1);
}

const has_feat = feat_id => player.feats.includes(feat_id);

function award_feat(feat_id) {
    if (!has_feat(feat_id)) {
        player.feats.push(feat_id);
    }
}

const get_feat_power_multiplier = () => has_feat("fe007")
    ? 1 + SWEET_MEMORIES_PERCENT_PER_ORDER / 100 * Math.log10(Math.max(1, player.realm_remnants)) : 1;
const get_feat_free_crystals = () => has_feat("fe008") ? SELF_CONTROL_FREE_CRYSTALS : 0;
const get_feat_free_power_upgrades = () => has_feat("fe008") ? SELF_CONTROL_FREE_POWER_UPGRADES : 0;

// judged on the realm being left, before cataclysm() resets it; not on the first Cataclysm, from outside any realm
function check_cataclysm_feats() {
    if (!player.alignment) {
        return;
    }
    if (player.empty_shards === 0) {
        award_feat("fe006");
    }
    if (!player.bought_basics_this_cataclysm) {
        award_feat("fe008");
    }
}

function mark_basic_purchase() {
    player.bought_basics_this_cataclysm = true;
}

function feats_tick() {
    for (const [feat_id, feat] of Object.entries(feats)) {
        if (!player.feats.includes(feat_id) && feat.is_met()) {
            player.feats.push(feat_id);
        }
    }
}

function fill_feats_grid() {
    let html = "";
    for (const [feat_id, feat] of Object.entries(feats)) {
        const is_decrypted = player.decrypted_feats.includes(feat_id);
        const parts = is_decrypted ? feat.reward_parts : feat.cryptic_reward_parts;
        const reward_html = parts.map((part, index) => `<span class="feat_text">${cipher_html(part)}</span>` +
            (index === 0 && feat.exp_rune && feat.exp_rune !== "all" ? ` <span class="feat_reward_icon">${rune_icon(feat.exp_rune)}</span> ` : "")).join("");
        html += (
            `<div class="feat${is_decrypted ? " is_unlocked is_revealed" : ""}${feat.has_star === false ? " no_star" : ""}" id="${feat_id}">` +
            `<div class="feat_art"><img class="feat_image${feat.is_image_squeezed ? " is_squeezed" : ""}" src="${FEAT_ICON_DIR}${feat.icon}" alt=""></div>` +
            // inner span: one flex item, so scrambled glyphs (a span each) wrap at spaces like plain text
            `<p class="feat_title"><span class="feat_title_text">${cipher_html(is_decrypted ? feat.title : feat.cryptic_title)}</span></p>` +
            `<div class="hover_hint">` +
            `<p>${feat.condition_html}</p>` +
            (reward_html ? `<p>${reward_html}</p>` : "") +
            "</div></div>"
        );
    }
    feats_grid_element.innerHTML = html;
}

function decrypt_feat(feat_id) {
    const feat = feats[feat_id];
    const card = document.getElementById(feat_id);
    card.classList.add("is_unlocked");
    show_decrypted(card.querySelector(".feat_title_text"), feat.cryptic_title, feat.title);
    card.querySelectorAll(".feat_text").forEach((element, index) => show_decrypted(element, feat.cryptic_reward_parts[index], feat.reward_parts[index]));
    setTimeout(() => card.classList.add("is_revealed"), GOAL_DECRYPT_MS);
}

let is_feats_tab_shown = null; // null until the first render, which hides it without fading

function render_feats_tab_visibility(button) {
    const shown = player.feats.length > 0;
    if (shown === is_feats_tab_shown) {
        return;
    }
    if (!shown) {
        hide_element(button);
    }
    else if (is_feats_tab_shown === false) {
        fade_in(button);
    }
    is_feats_tab_shown = shown;
}

function feats_render() {
    // looked up here: menus.js, which makes the button, loads later
    const feats_button = document.getElementById("feats_button");
    render_feats_tab_visibility(feats_button);
    const is_open = main_tabs_manager.current_tab === "feats_button";
    feats_button.classList.toggle("has_notification", !is_open && player.feats.some(feat_id => !player.decrypted_feats.includes(feat_id)));
    if (!is_open) {
        return;
    }
    for (const feat_id of player.feats) {
        if (!player.decrypted_feats.includes(feat_id)) {
            player.decrypted_feats.push(feat_id);
            decrypt_feat(feat_id);
        }
        render_live_feat_reward(feat_id);
    }
}

// after the decrypt animation, which writes reward_parts
function render_live_feat_reward(feat_id) {
    const feat = feats[feat_id];
    const card = document.getElementById(feat_id);
    if (!feat.get_live_reward || !card.classList.contains("is_revealed")) {
        return;
    }
    const text = feat.get_live_reward();
    const element = card.querySelector(".feat_text");
    if (element.textContent !== text) {
        element.textContent = text;
    }
}

fill_feats_grid();
