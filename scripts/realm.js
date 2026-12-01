"use strict";

const realm_button = document.getElementById("realm_button");

function unlock_realm() {
    fade_in(realm_button);
}
if (!player.unlocked_goals.includes("go004")) {
    hide_element(realm_button);
}
