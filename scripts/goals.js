"use strict";

const current_goal_name_object = document.getElementById("current_goal_name");
const current_goal_requirements_object = document.getElementById("current_goal_requirements");
const current_goal_panel = document.getElementById("current_goal");
const current_goal_progress_object = document.getElementById("current_goal_progress");

class Goal {
    // requirement (optional): {get_html, is_met, get_progress_html?} for goals that aren't one resource's value
    constructor(name, variable, value, unlock_action, description, specific_cryptic_description=null, hide_variable_until_goal=null, requirement=null) {
        this.name = name;
        this.requirement = requirement;
        this.variable = variable;
        this.cryptic_variable = cryptic_string(variable);
        this.hide_variable_until_goal = hide_variable_until_goal;
        this.value = value;
        this.unlock_action = unlock_action;
        this.description = description;
        this.cryptic_name = cryptic_string(this.name);
        if (!specific_cryptic_description){
            this.cryptic_description = cryptic_string(this.description);
        }
        else {
            this.cryptic_description = specific_cryptic_description;
        }
    }
}

const GO003_SECRET = "Elemental";
const go003_secret_html = () => {
    const text = player.decrypted_goals.includes("go004") ? GO003_SECRET : cryptic_string(GO003_SECRET);
    return `<span class="go003_secret">${cipher_html(text)}</span>`;
};

// the earned sum only resets on Cataclysm, which needs goal 4 first, so for goals 3 and 4 it's all-time
const energy_produced_requirement = amount => ({
    get_html: () => `${format_number(amount)} Energy produced in total`,
    is_met: () => player.energy_earned_this_cataclysm >= amount,
    get_progress_html: () => `Currently: ${format_number(Math.floor(player.energy_earned_this_cataclysm))}`,
});

const goals = {
    "go001": new Goal("Something in Barren Wasteldand", "Energy", 2000, unlock_crystals, "Unlock Crystals"),
    "go002": new Goal("Order of Expansion", "Crystals", 10, unlock_upgrades, "Unlock Upgrades"),
    "go003": new Goal(
        "Hints of Primordial Powers", "Energy", 5e5, unlock_runes,
        "Unlock " + go003_secret_html() + " Runes",
        cryptic_string("Unlock ") + go003_secret_html() + cryptic_string(" Runes"),
        null, energy_produced_requirement(5e5)
    ),
    "go004": new Goal("Elemental Attunement", "Energy", 1e8, unlock_realm, "Unlock Elemental Alignment",
        null, null, energy_produced_requirement(1e8)),
    "go005": new Goal("Memory of Undone", "Elemental Shards", 1, unlock_research, "Unlock Primordial Knowledge", null, null, {
        get_html: () => ALIGNMENTS.map(name => `1 ${elemental_shard_icon(name)}`).join(" "),
        is_met: () => ALIGNMENTS.every(name => player.elemental_shards[name] >= 1),
    }),
}

function get_goal_requirement_html(goal_data, variable_html = goal_data.variable) {
    return goal_data.requirement ? goal_data.requirement.get_html() : `${format_number(goal_data.value)} ${variable_html}`;
}

const NO_GOALS_LEFT_TEXT = "Await further " + cryptic_string("directives");

function set_current_goal_text() {
    let new_name;
    let new_requirements;
    if (player.current_goal){
        const goal_data = goals[player.current_goal];
        new_name = `${goal_data.cryptic_name}:`;
        new_requirements = get_goal_requirement_html(goal_data);
    }
    else {
        new_name = NO_GOALS_LEFT_TEXT;
        new_requirements = "";
    }
    current_goal_name_object.innerHTML = cipher_html(new_name);
    current_goal_requirements_object.innerHTML = new_requirements;
    render_current_goal_progress();
}

let last_current_goal_progress = null;

function render_current_goal_progress() {
    const progress = !is_showing_completed_goal && player.current_goal && goals[player.current_goal].requirement?.get_progress_html;
    const html = progress ? progress() : "";
    if (html !== last_current_goal_progress) {
        last_current_goal_progress = html;
        current_goal_progress_object.innerHTML = html;
        current_goal_progress_object.hidden = !html;
    }
}

function decrypt_goal(goal_id) {
    const goal_text_object = document.getElementById(goal_id + "_text");
    const goal_description_object = document.getElementById(goal_id + "_description");
    const goal_data = goals[goal_id];

    show_decrypted(goal_text_object, goal_data.cryptic_name, goal_data.name);
    show_decrypted(goal_description_object, goal_data.cryptic_description, goal_data.description);

    for (const [other_goal_id, other_goal_data] of Object.entries(goals)) {
        if (other_goal_data.hide_variable_until_goal === goal_id) {
            const variable_object = document.getElementById(other_goal_id + "_variable");
            show_decrypted(variable_object, other_goal_data.cryptic_variable, other_goal_data.variable);
        }
    }
}

function update_current_goal()
{
    player.current_goal = null;
    for (const goal_id of Object.keys(goals))
    {
        if ( !player.unlocked_goals.includes(goal_id) )
        {
            player.current_goal = goal_id;
            break;
        }
    }
}

const GOAL_DECRYPT_MS = 2000;
const GOAL_LINGER_MS = 3000;
const completed_goals_to_show = [];
let is_showing_completed_goal = false;

function show_next_completed_goal() {
    if (is_showing_completed_goal) {
        return;
    }
    const goal_id = completed_goals_to_show.shift();
    if (!goal_id) {
        current_goal_panel.classList.remove("goal_completed");
        set_current_goal_text();
        return;
    }

    is_showing_completed_goal = true;
    render_current_goal_progress();
    const goal_data = goals[goal_id];
    current_goal_panel.classList.add("goal_completed");
    show_decrypted(current_goal_name_object, goal_data.cryptic_name + ":", goal_data.name + ":", GOAL_DECRYPT_MS);
    show_decrypted(current_goal_requirements_object, goal_data.cryptic_description, goal_data.description, GOAL_DECRYPT_MS);

    setTimeout(function() {
        is_showing_completed_goal = false;
        show_next_completed_goal();
    }, GOAL_DECRYPT_MS + GOAL_LINGER_MS);
}

function unlock_goal (goal_id) {
    player.unlocked_goals.push(goal_id);
    goals[goal_id].unlock_action()
    update_current_goal();
    completed_goals_to_show.push(goal_id);
    show_next_completed_goal();
}

function goals_tick() {
    if (!player.current_goal){
        return;
    }
    render_current_goal_progress();

    const goal_data = goals[player.current_goal];
    const is_met = goal_data.requirement ? goal_data.requirement.is_met() : resource_interfaces[goal_data.variable].get_value() >= goal_data.value;

    if (is_met) {
        unlock_goal(player.current_goal);
    }
}

update_current_goal();
set_current_goal_text();

function fill_goals_grid() {
    const goals_grid_object = document.getElementById("goals_grid");
    let html = "";
    for (const [goal_id, goal_data] of Object.entries(goals)) {
        const is_decrypted = player.decrypted_goals.includes(goal_id);
        const goal_name = is_decrypted ? goal_data.name : goal_data.cryptic_name;
        const goal_description = is_decrypted ? goal_data.description : goal_data.cryptic_description;
        const is_variable_hidden = goal_data.hide_variable_until_goal && !player.decrypted_goals.includes(goal_data.hide_variable_until_goal);
        const goal_variable = is_variable_hidden ? goal_data.cryptic_variable : goal_data.variable;
        html += (
            `<div class="goal" id="${goal_id}">` +
            `<p class="goal_text" id="${goal_id}_text">${cipher_html(goal_name)}</p>` +
            `<p>${get_goal_requirement_html(goal_data, `<span id="${goal_id}_variable">${cipher_html(goal_variable)}</span>`)}</p>` +
            `<p id="${goal_id}_description">${cipher_html(goal_description)}</p>` +
            "</div>"
        );
    }
    goals_grid_object.innerHTML = html;
}

// after goal 4's own decrypt (and goal 3's, if both happen at once), so nothing re-scrambles it
function reveal_go003_secret() {
    goals.go003.description = goals.go003.description.replace(/<span class="go003_secret">.*?<\/span>/, go003_secret_html());
    setTimeout(() => {
        for (const element of document.querySelectorAll(".go003_secret")) {
            show_decrypted(element, element.textContent, GO003_SECRET);
        }
    }, GOAL_DECRYPT_MS);
}

function goals_render(){
    if (main_tabs_manager.current_tab !== "goals_button"){
        return;
    }
    player.unlocked_goals.forEach(goal_id => {
        if (!player.decrypted_goals.includes(goal_id)){
            player.decrypted_goals.push(goal_id);
            decrypt_goal(goal_id);
            if (goal_id == "go004") {
                reveal_go003_secret();
            }
        }
    })
}

function attach_desrciption_to_goal(goal_id) {
    const goal_data = goals[goal_id];
    const description = `<p>${goal_data.description}</p>`
    document.getElementById(goal_id).innerHTML += description
}

fill_goals_grid()
