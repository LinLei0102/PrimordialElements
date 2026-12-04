"use strict";

function set_text(element, text) {
    text = String(text);
    if (element.textContent !== text) {
        element.textContent = text;
    }
}

function launch_particle(x, y, target_x, target_y, duration_ms, delay_ms = 0) {
    const dx = target_x - x;
    const dy = target_y - y;
    const bend = (Math.random() - 0.5) * 80;
    const dot = document.createElement("div");
    dot.className = "condense_particle";
    dot.style.left = x + "px";
    dot.style.top = y + "px";
    document.body.appendChild(dot);
    dot.animate([
        {transform: "translate(0, 0)", opacity: 1},
        {transform: `translate(${dx / 2 + bend}px, ${dy / 2}px)`, opacity: 1},
        {transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0},
    ], {duration: duration_ms, delay: delay_ms, easing: "ease-in", fill: "backwards"})
        .onfinish = () => dot.remove();
}

// set_text for centred text that changes length: glides to its new position instead of jumping (FLIP).
// glide: the element(s) that re-centre, e.g. the whole line around a number, or each item of a centred row
function set_text_gliding(element, text, glide = element, duration_ms = 300) {
    text = String(text);
    if (element.textContent === text) {
        return;
    }
    // from empty (the first render) it just appears in place
    const length_changed = element.textContent !== "" && element.textContent.length !== text.length;
    if (!length_changed) {
        element.textContent = text; // same length in monospace: nothing moves
        return;
    }
    const targets = Array.isArray(glide) ? glide : [glide];
    const old_lefts = targets.map(target => target.getBoundingClientRect().left); // mid-glide included
    element.textContent = text;
    for (const target of targets) {
        target.style.transition = "none";
        target.style.transform = "none"; // measure the new layout spot, not a glide still in progress
    }
    targets.forEach((target, index) => {
        const dx = old_lefts[index] - target.getBoundingClientRect().left;
        target.style.transform = dx === 0 ? "" : `translateX(${dx}px)`;
    });
    void document.body.offsetWidth; // flush, so the transitions start from there
    for (const target of targets) {
        target.style.transition = `transform ${duration_ms}ms ease-out`;
        target.style.transform = "";
    }
}

// ln Γ(x) for x > 0: Stirling's series, shifted up to x ≥ 7 first so it's accurate (~1e-12)
function log_gamma(x) {
    let shift = 0;
    while (x < 7) {
        shift -= Math.log(x);
        x += 1;
    }
    const inverse_square = 1 / (x * x);
    return shift + (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI)
        + (1 / 12 - inverse_square * (1 / 360 - inverse_square * (1 / 1260 - inverse_square / 1680))) / x;
}

// (a + step) × (a + 2·step) × … × (a + n·step), without a loop: stepⁿ × Γ(a/step + n + 1) / Γ(a/step + 1)
function rising_product(a, step, n) {
    const start = a / step + 1;
    return Math.exp(n * Math.log(step) + log_gamma(start + n) - log_gamma(start));
}

const NUMBER_SUFFIXES = ["", "K", "M", "B", "T", "Qa", "Qi"];

// Always rounds down, so 999999 shows as 999K, never 1000K.
// decimals always keep their zeros ("102.30", not "102.3"), so live values don't change width
function format_number(value, decimals = 0) {
    if (value < 10000) {
        if (decimals > 0) {
            return value.toFixed(decimals);
        }
        return Math.floor(value).toString();
    }
    const tier = Math.floor(Math.log10(value) / 3);
    // past Qi: "3.17e24" (toExponential would print "3.17e+24" and round up)
    if (tier >= NUMBER_SUFFIXES.length) {
        let exponent = Math.floor(Math.log10(value));
        let mantissa = Math.floor(value / Math.pow(10, exponent) * 100) / 100; // rounds down, like the suffixes
        if (mantissa >= 10) { // float edge: log10 came out a hair low
            mantissa /= 10;
            exponent += 1;
        }
        return `${mantissa.toFixed(2)}e${exponent}`;
    }
    const scaled = value / Math.pow(1000, tier);
    const suffix_decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    const factor = Math.pow(10, suffix_decimals);
    return (Math.floor(scaled * factor) / factor).toFixed(suffix_decimals) + NUMBER_SUFFIXES[tier];
}

// format_number without trailing zeros: 16.00 → 16, 3.60 → 3.6
const format_trimmed = (value, decimals) => format_number(value, decimals).replace(/\.0+$|(\.\d*?)0+$/, "$1");

let sim_time_ms = null; // set while replaying missed time
let catch_up_reached_ms = null; // how far a sliced catch-up has replayed, so a save made meanwhile is stamped with it

// game clock: use instead of Date.now(), so offline catch-up sees the replayed time
function now_ms() {
    return sim_time_ms ?? Date.now();
}

function format_duration(ms) {
    const total_s = Math.floor(ms / 1000);
    const parts = [[Math.floor(total_s / 86400), "d"], [Math.floor(total_s / 3600) % 24, "h"], [Math.floor(total_s / 60) % 60, "m"], [total_s % 60, "s"]];
    const first = parts.findIndex(([value]) => value > 0);
    return first === -1 ? "0s" : parts.slice(first, first + 2).map(([value, unit]) => value + unit).join(" ");
}

function format_seconds(seconds) {
    seconds = Math.round(seconds * 100) / 100;
    return `${seconds} ${seconds === 1 ? "second" : "seconds"}`;
}

const capitalize = text => text[0].toUpperCase() + text.slice(1);

// phones and tablets: no right-click, so those actions get small corner buttons instead
// both checks: some desktop browsers (embedded previews) report no hover despite having a mouse and no touch screen
const is_touch_device = navigator.maxTouchPoints > 0 && matchMedia("(hover: none) and (pointer: coarse)").matches;

// a small button inside a holdable element: pressing it mustn't count as holding the element
function create_corner_button(class_name, text, on_press) {
    const button = document.createElement("button");
    button.className = `corner_button ${class_name}`;
    button.textContent = text;
    button.hidden = true; // shown by its render once the upgrade it belongs to is owned
    for (const event_name of ["mousedown", "touchstart", "touchend"]) {
        button.addEventListener(event_name, event => event.stopPropagation());
    }
    button.addEventListener("click", event => {
        event.stopPropagation();
        on_press();
    });
    return button;
}

// names shown on hover; the untitled_ variants are for places with their own hover popup
const get_rune_icon_name = name => `${capitalize(name)} Rune`;
const SHARD_ICON_NAME = "Rune Shards";
const get_elemental_shard_icon_name = name => `${capitalize(name)} Shards`;
const REALM_REMNANT_ICON_NAME = "Realm Remnants";

function untitled_rune_icon(name, title = "") {
    return `<svg class="rune_icon rune_icon_${name}" role="img" aria-label="${name} rune level">${title ? `<title>${title}</title>` : ""}<use href="#rune_icon_${name}"></use></svg>`;
}

function rune_icon(name) {
    return untitled_rune_icon(name, get_rune_icon_name(name));
}

function untitled_shard_icon(title = "") {
    return `<img class="alignment_icon rune_shard_icon" src="${CURRENCY_ICON_DIR}empty_rune.svg" alt="rune shards"${title ? ` title="${title}"` : ""}>`;
}

function shard_icon() {
    return untitled_shard_icon(SHARD_ICON_NAME);
}

const ALIGNMENT_ICON_DIR = "assets/icons/alignments/";
function alignment_icon(name) {
    return `<img class="alignment_icon alignment_icon_${name}" src="${ALIGNMENT_ICON_DIR}${name}.svg" alt="${name} alignment" title="${capitalize(name)}">`;
}

function alignment_small_icon(name) {
    return `<img class="alignment_icon alignment_icon_${name}" src="${ALIGNMENT_ICON_DIR}${name}_small.svg" alt="${name} alignment" title="${capitalize(name)}">`;
}

const CURRENCY_ICON_DIR = "assets/icons/currencies/";
function untitled_elemental_shard_icon(name, title = "") {
    return `<img class="alignment_icon elemental_shard_icon" src="${CURRENCY_ICON_DIR}${name}_shard.svg" alt="${name} shard"${title ? ` title="${title}"` : ""}>`;
}

function elemental_shard_icon(name) {
    return untitled_elemental_shard_icon(name, get_elemental_shard_icon_name(name));
}

function untitled_realm_remnant_icon(title = "") {
    return `<img class="alignment_icon elemental_shard_icon" src="${CURRENCY_ICON_DIR}realm_remnant.svg" alt="realm remnants"${title ? ` title="${title}"` : ""}>`;
}

function realm_remnant_icon() {
    return untitled_realm_remnant_icon(REALM_REMNANT_ICON_NAME);
}

// hold to autobuy: buys at 0.5s and 1s, then each gap is ×0.88 the last
const AUTOBUY_FIRST_GAP_MS = 500;
const AUTOBUY_GAP_FACTOR = 0.88;
const AUTOBUY_MIN_GAP_MS = 30;

function set_buy_button(button, buy) {
    let timer = null;
    let did_repeat = false;
    const stop = () => {
        clearTimeout(timer);
        timer = null;
    };
    const schedule = (gap_ms, is_first) => {
        timer = setTimeout(() => {
            did_repeat = true;
            buy();
            schedule(is_first ? gap_ms : Math.max(AUTOBUY_MIN_GAP_MS, gap_ms * AUTOBUY_GAP_FACTOR), false);
        }, gap_ms);
    };
    const start = () => {
        stop();
        did_repeat = false;
        schedule(AUTOBUY_FIRST_GAP_MS, true);
    };
    button.addEventListener("mousedown", start);
    button.addEventListener("touchstart", start);
    button.addEventListener("mouseleave", stop);
    // on window: a button that turns disabled mid-hold (can't afford) gets no mouse events, so its own mouseup would be missed
    for (const event_name of ["mouseup", "touchend", "touchcancel"]) {
        window.addEventListener(event_name, stop);
    }
    button.onclick = () => {
        if (did_repeat) {
            did_repeat = false;
            return;
        }
        buy();
    };
}

const mouseover_hold_stops = [];
let latched_hold = null; // touch devices: {element, stop} of the one thing a tap left held

function release_latched_hold() {
    latched_hold?.stop();
    latched_hold = null;
}

// Mouseover mode: hovering holds. Call after the element's own hold listeners, so a click's mouseup re-holds.
// On touch devices there's no hover, so instead a tap latches the hold until the next tap on it or on another holdable
function add_mouseover_hold(element, start, stop) {
    mouseover_hold_stops.push(stop);
    if (is_touch_device) {
        element.addEventListener("touchend", event => {
            if (!is_mouseover_mode) {
                return;
            }
            event.preventDefault(); // no emulated mouse events after the tap: their mouseup would release the latch
            const was_latched = latched_hold?.element === element;
            release_latched_hold();
            if (!was_latched) {
                latched_hold = {element, stop};
                setTimeout(start); // after every other touchend listener, which release the normal hold
            }
        });
        return;
    }
    element.addEventListener("mouseenter", () => {
        if (is_mouseover_mode) {
            start();
        }
    });
    element.addEventListener("mouseleave", () => {
        if (is_mouseover_mode) {
            stop();
        }
    });
    const on_mouseup = () => {
        if (!element.isConnected) {
            window.removeEventListener("mouseup", on_mouseup); // the actives panel rebuilds its Unleash button
            return;
        }
        if (is_mouseover_mode && element.matches(":hover")) {
            start();
        }
    };
    window.addEventListener("mouseup", on_mouseup);
}

function hide_element(element) {
    element.style.opacity = 0;
    element.style.visibility = "hidden";
}

function fade_in(element, duration_ms = 2000) {
    element.style.visibility = "visible";
    element.style.transition = `opacity ${duration_ms}ms`;
    void element.offsetWidth; // flush styles so the transition starts from 0
    element.style.opacity = 1;
    // drop the inline transition afterwards so it can't override CSS transitions
    element.addEventListener("transitionend", function() { element.style.transition = ""; }, {once: true});
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = array[i];
        array[i] = array[j];
        array[j] = temp;
    }
    return array;
}

function setCharAt(str,index,chr) {
    return str.substring(0,index) + chr + str.substring(index+1);
}

function cryptic_string(string_to_kek)
{
    const parts = string_to_kek.split(" ");
    const new_parts = [];
    parts.forEach(element => {
        new_parts.push(generate_cryptycity(element.length));
    });
    return new_parts.join(" ");
}

// one UTF-16 unit per glyph: show_decrypted swaps characters by index, so lengths must match the plain text
const ENCRYPTION_DICTIONARIES = {
    default: "☰☱☲☳☴☵☶☷",
    fire: "▲△▴▵∆⊿◬⟁",
    earth: "■□▪▫▣▤▥▦▧▨▩◫",
    water: "~≈∿≋∽∼≀⌇",
    air: "·∵∴⁘⁖⁙˙∶",
};

// a dictionary mixing several (e.g. ["fire", "earth"]), registered under "fire+earth" on first use; one name is
// that dictionary, none is "default"
function get_mixed_dictionary(names) {
    if (names.length === 0) {
        return "default";
    }
    const key = names.join("+");
    ENCRYPTION_DICTIONARIES[key] ??= names.map(name => ENCRYPTION_DICTIONARIES[name]).join("");
    return key;
}

// Roboto Mono lacks most of these, so fallback fonts draw them at varying widths: cipher_html boxes each one to 1ch
const CIPHER_GLYPHS = new Set(Object.values(ENCRYPTION_DICTIONARIES).join(""));

// display only: wraps cipher glyphs outside tags; the strings show_decrypted indexes stay unwrapped
function cipher_html(html) {
    let result = "";
    let in_tag = false;
    for (const char of html) {
        if (char === "<") {
            in_tag = true;
        }
        result += !in_tag && CIPHER_GLYPHS.has(char) ? `<span class="cipher_glyph">${char}</span>` : char;
        if (char === ">") {
            in_tag = false;
        }
    }
    return result;
}

function generate_cryptycity(how_much, dictionary = "default")
{
    const characters = ENCRYPTION_DICTIONARIES[dictionary];

    let result = '';
    let counter = 0;
    while (counter < how_much)
    {
      result += characters.charAt(Math.floor(Math.random() * characters.length));
      counter += 1;
    }
    return result;
}

// indexes of the characters outside tags: the ones a decrypt swaps
function get_text_indexes(html) {
    const indexes = [];
    let in_tag = false;
    for (let i = 0; i < html.length; i++) {
        if (html[i] === "<") {
            in_tag = true;
        }
        if (!in_tag) {
            indexes.push(i);
        }
        if (html[i] === ">") {
            in_tag = false;
        }
    }
    return indexes;
}

function show_decrypted(object, start_text, decrypted_text, text_replace_time=2000){
    if (start_text.length !== decrypted_text.length) {
        object.innerHTML = decrypted_text;
        return;
    }

    const shuffled_indexes = shuffleArray(get_text_indexes(decrypted_text));
    const step_delay = text_replace_time / Math.max(1, shuffled_indexes.length);
    let current_text = start_text;
    let delay = 0;

    shuffled_indexes.forEach(index => {
        current_text = setCharAt(current_text, index, decrypted_text[index]);
        setTimeout(function (new_text) {object.innerHTML = cipher_html(new_text)}, delay, current_text);
        delay += step_delay;
    })
}

// show_decrypted driven by progress instead of a timer: encrypts html once, then decrypt_at(fraction) gives the
// display html with that share of its characters revealed (in a fixed random order, so it only ever moves forward)
function make_progress_decrypter(html, dictionary = "default") {
    const cryptic = encrypt_html(html, dictionary);
    const order = shuffleArray(get_text_indexes(html).filter(i => cryptic[i] !== html[i])); // spaces are never encrypted
    return function decrypt_at(fraction) {
        const revealed = Math.floor(Math.min(1, Math.max(0, fraction)) * order.length);
        const characters = cryptic.split(""); // UTF-16 units, matching the indexes
        for (let n = 0; n < revealed; n++) {
            characters[order[n]] = html[order[n]];
        }
        return cipher_html(characters.join(""));
    };
}

// same length as html, tags kept, so show_decrypted can animate it back
function encrypt_html(html, dictionary = "default") {
    let result = "";
    let in_tag = false;
    for (const char of html) {
        if (char === "<") {
            in_tag = true;
        }
        result += (in_tag || char === " ") ? char : generate_cryptycity(1, dictionary);
        if (char === ">") {
            in_tag = false;
        }
    }
    return result;
}
