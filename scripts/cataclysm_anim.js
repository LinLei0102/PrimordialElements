"use strict";

// The realm plays an "out" effect, the real reset runs while it's hidden, then the new realm plays an "in" effect.
// Replay one without resetting: index.html?cataclysm_anim=earth

const CATACLYSM_EMPTY_MS = 900;

const QUAKE_SHAKE_MS = 1400;
const QUAKE_COLLAPSE_MS = 400;
const QUAKE_RISE_MS = 700;
const QUAKE_MAX_SHIFT_PX = 34;
const QUAKE_MAX_TILT_DEG = 4.2;
const QUAKE_SHAKE_STEPS = 32;
const QUAKE_DROP_PX = 240;

const CYCLONE_OUT_MS = 1800;
const CYCLONE_IN_MS = 1000;
const CYCLONE_TURNS = 1;
const CYCLONE_ACCEL = 6;
const CYCLONE_STEPS = 30;
const CYCLONE_IN_TILT_DEG = 90;
const CYCLONE_IN_SCALE = 0.15;
const CYCLONE_IN_VISIBLE_AT = 0.1;

const WAVE_PULL_MS = 700;
const WAVE_PULL_PX = 40;
const WAVE_HIT_MS = 1100;
const WAVE_EXIT_MS = 1000;
const WAVE_EDGE_DEPTH_PX = 40;
const WAVE_EDGE_LENGTH_PX = 200;
const WAVE_START_OFFSCREEN_PX = 60;
const WAVE_WIDTH_VW = 130;
const WAVE_SKEW_DEG = 12;
const WAVE_RECEDE_MS = 1000;
const WAVE_SLOSH_PX = 30;

const FIRE_BURN_MS = 2200;
const FIRE_BURN_EASING = "cubic-bezier(0.6, 0, 0.95, 0.85)";
const FIRE_START_CORNER = "random"; // "left", "right" or "random"
const FIRE_RISE_MS = 900;
const FIRE_EDGE_ROUGHNESS = 0.15;
const FIRE_EDGE_POINTS = 360;
const FIRE_TONGUES_MIN = 4;
const FIRE_TONGUES_MAX = 7;
const FIRE_HEAT_AHEAD_PX = 30;
const FIRE_CHAR_PX = 36;
const FIRE_GLOW_PX = 8;

const FADE_MS = 600;

const random_between = (min, max) => min + Math.random() * (max - min);

function play_quake_out(content) {
    const total_ms = QUAKE_SHAKE_MS + QUAKE_COLLAPSE_MS;
    const shake_end = QUAKE_SHAKE_MS / total_ms;
    const keyframes = [{transform: "translate(0, 0) rotate(0deg)", opacity: 1, offset: 0}];
    for (let step = 1; step <= QUAKE_SHAKE_STEPS; step++) {
        const progress = step / QUAKE_SHAKE_STEPS;
        const strength = Math.pow(progress, 1.5);
        const x = random_between(-1, 1) * QUAKE_MAX_SHIFT_PX * strength;
        const y = random_between(-1, 1) * QUAKE_MAX_SHIFT_PX * 0.6 * strength;
        const tilt = random_between(-1, 1) * QUAKE_MAX_TILT_DEG * strength;
        keyframes.push({transform: `translate(${x}px, ${y}px) rotate(${tilt}deg)`, opacity: 1, offset: progress * shake_end});
    }
    keyframes.push({transform: `translate(0, ${QUAKE_DROP_PX}px) rotate(3deg)`, opacity: 0, offset: 1, easing: "ease-in"});
    return content.animate(keyframes, {duration: total_ms, fill: "forwards"});
}

function play_quake_in(content) {
    return content.animate([
        {transform: "translate(0, 40px)", opacity: 0, offset: 0},
        {transform: "translate(0, -4px)", opacity: 1, offset: 0.7},
        {transform: "translate(3px, 2px)", opacity: 1, offset: 0.8},
        {transform: "translate(-2px, 0)", opacity: 1, offset: 0.9},
        {transform: "translate(0, 0)", opacity: 1, offset: 1},
    ], {duration: QUAKE_RISE_MS, easing: "ease-out", fill: "backwards"});
}

function screen_centre_origin(content) {
    const rect = content.getBoundingClientRect();
    return `${window.innerWidth / 2 - rect.left}px ${window.innerHeight / 2 - rect.top}px`;
}

function play_cyclone_out(content) {
    const origin = screen_centre_origin(content);
    const curve = time => (Math.exp(CYCLONE_ACCEL * time) - 1) / (Math.exp(CYCLONE_ACCEL) - 1);
    const keyframes = [];
    for (let step = 0; step <= CYCLONE_STEPS; step++) {
        const progress = curve(step / CYCLONE_STEPS);
        keyframes.push({
            transform: `rotate(${progress * CYCLONE_TURNS}turn) scale(${1 - progress})`,
            transformOrigin: origin,
            opacity: 1 - progress,
            offset: step / CYCLONE_STEPS,
        });
    }
    return content.animate(keyframes, {duration: CYCLONE_OUT_MS, fill: "forwards"});
}


function play_cyclone_in(content) {
    const origin = screen_centre_origin(content);
    return content.animate([
        {transform: `rotate(${-CYCLONE_IN_TILT_DEG}deg) scale(${CYCLONE_IN_SCALE})`, transformOrigin: origin, opacity: 0, offset: 0},
        {opacity: 1, offset: CYCLONE_IN_VISIBLE_AT},
        {transform: "rotate(0deg) scale(1)", transformOrigin: origin, opacity: 1, offset: 1},
    ], {duration: CYCLONE_IN_MS, easing: "ease-out", fill: "backwards"});
}

function wave_edge_image() {
    const points = ["0,0"];
    for (let step = 0; step <= 32; step++) {
        const y = step / 32 * WAVE_EDGE_LENGTH_PX;
        const x = WAVE_EDGE_DEPTH_PX / 2 * (1 + Math.sin(step / 32 * 2 * Math.PI));
        points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    points.push(`0,${WAVE_EDGE_LENGTH_PX}`);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WAVE_EDGE_DEPTH_PX} ${WAVE_EDGE_LENGTH_PX}" preserveAspectRatio="none"><polygon points="${points.join(" ")}"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function play_tsunami_out(content, layer) {
    const wave = document.createElement("div");
    wave.id = "cataclysm_wave";
    wave.style.width = WAVE_WIDTH_VW + "vw";
    wave.style.setProperty("--wave_edge", wave_edge_image());
    wave.style.setProperty("--wave_edge_depth", WAVE_EDGE_DEPTH_PX + "px");
    wave.style.setProperty("--wave_edge_length", WAVE_EDGE_LENGTH_PX + "px");
    layer.appendChild(wave);
    const hit_end = WAVE_HIT_MS / (WAVE_HIT_MS + WAVE_EXIT_MS);
    wave.animate([
        {transform: `translateX(calc(-${WAVE_WIDTH_VW}vw - ${WAVE_START_OFFSCREEN_PX}px))`, opacity: 1, offset: 0, easing: "ease-in"},
        {transform: "translateX(0)", opacity: 1, offset: hit_end},
        {transform: `translateX(${WAVE_WIDTH_VW}vw)`, opacity: 0, offset: 1},
    ], {duration: WAVE_HIT_MS + WAVE_EXIT_MS, delay: WAVE_PULL_MS, fill: "both"});

    const pull_end = WAVE_PULL_MS / (WAVE_PULL_MS + WAVE_HIT_MS);
    return content.animate([
        {transform: "translateX(0) skewX(0deg)", opacity: 1, offset: 0, easing: "ease-in-out"},
        {transform: `translateX(${-WAVE_PULL_PX}px) skewX(-2deg)`, opacity: 1, offset: pull_end, easing: "ease-in"},
        {transform: `translateX(${WAVE_WIDTH_VW}vw) skewX(${WAVE_SKEW_DEG}deg)`, opacity: 0, offset: 1},
    ], {duration: WAVE_PULL_MS + WAVE_HIT_MS, fill: "forwards"});
}

function play_tsunami_in(content) {
    const sway = {easing: "ease-in-out"};
    return content.animate([
        {transform: `translateX(${-WAVE_SLOSH_PX * 4}px)`, opacity: 0, offset: 0, ...sway},
        {transform: `translateX(${WAVE_SLOSH_PX}px)`, opacity: 1, offset: 0.35, ...sway},
        {transform: `translateX(${-WAVE_SLOSH_PX / 2}px)`, opacity: 1, offset: 0.6, ...sway},
        {transform: `translateX(${WAVE_SLOSH_PX / 4}px)`, opacity: 1, offset: 0.8, ...sway},
        {transform: "translateX(0)", opacity: 1, offset: 1},
    ], {duration: WAVE_RECEDE_MS, fill: "backwards"});
}

// `count` values in [-1, 1] around a loop; positive: the fire reaches further
function ragged_burn_edge(count, tongues_min = FIRE_TONGUES_MIN, tongues_max = FIRE_TONGUES_MAX, ahead_share = 0.6) {
    const waves = [2, 5, 9, 17, 31].map(cycles => ({cycles, phase: random_between(0, 2 * Math.PI)})); // whole cycles, so the ends meet
    const weights = [0.35, 0.25, 0.18, 0.12, 0.1];
    const tongue_count = Math.round(random_between(tongues_min, tongues_max));
    const tongues = Array.from({length: tongue_count}, () => ({
        angle: random_between(0, 2 * Math.PI),
        width: random_between(0.04, 0.12),
        strength: random_between(0.6, 1.2) * (Math.random() < ahead_share ? 1 : -1),
    }));
    const wobbles = [];
    for (let i = 0; i < count; i++) {
        const angle = i / count * 2 * Math.PI;
        let wobble = random_between(-0.15, 0.15);
        waves.forEach((wave, index) => { wobble += weights[index] * Math.sin(wave.cycles * angle + wave.phase); });
        for (const tongue of tongues) {
            const distance = Math.atan2(Math.sin(angle - tongue.angle), Math.cos(angle - tongue.angle));
            wobble += tongue.strength * Math.exp(-((distance / tongue.width) ** 2));
        }
        wobbles.push(Math.max(-1, Math.min(1, wobble)));
    }
    return wobbles;
}

function burn_circle_points() {
    return ragged_burn_edge(FIRE_EDGE_POINTS).map((wobble, i) => {
        const angle = i / FIRE_EDGE_POINTS * 2 * Math.PI;
        const radius = 1 - FIRE_EDGE_ROUGHNESS * (0.5 - wobble / 2);
        return {x: radius * Math.cos(angle), y: radius * Math.sin(angle)};
    });
}

function play_fire_out(content, layer) {
    const rect = content.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const from_left = FIRE_START_CORNER === "random" ? Math.random() < 0.5 : FIRE_START_CORNER === "left";
    const corner = {x: from_left ? 0 : width, y: height};
    const margin = FIRE_CHAR_PX + FIRE_GLOW_PX;
    const end_radius = (Math.hypot(width, height) + margin) / (1 - FIRE_EDGE_ROUGHNESS);
    const start_radius = 1;
    const circle = burn_circle_points();

    // a clip-path with an "evenodd" hole, not an image mask: nothing is redrawn as an image each frame, so it doesn't flicker
    const centre = {x: corner.x - rect.left, y: corner.y - rect.top};
    const box = {
        left: Math.min(0, centre.x - end_radius) - 10,
        top: Math.min(0, centre.y - end_radius) - 10,
        right: Math.max(rect.width, centre.x + end_radius) + 10,
        bottom: Math.max(rect.height, centre.y + end_radius) + 10,
    };
    const clip_at = radius => {
        const hole = circle.map(point => `${(centre.x + point.x * radius).toFixed(1)}px ${(centre.y + point.y * radius).toFixed(1)}px`);
        const outside = [`${box.left}px ${box.top}px`, `${box.right}px ${box.top}px`, `${box.right}px ${box.bottom}px`, `${box.left}px ${box.bottom}px`, `${box.left}px ${box.top}px`];
        return `polygon(evenodd, ${outside.join(", ")}, ${hole.join(", ")}, ${hole[0]})`;
    };
    const realm_animation = content.animate([
        {clipPath: clip_at(start_radius)},
        {clipPath: clip_at(end_radius)},
    ], {duration: FIRE_BURN_MS, easing: FIRE_BURN_EASING, fill: "forwards"});

    // Each ring is its own full-screen <svg> blurred with a CSS filter (GPU): SVG blur filters run on the CPU
    // and skipped frames near the end, which flickered. Strokes keep their width while the unit circle scales up
    const rim_path = "M" + circle.map(point => `${point.x.toFixed(4)},${point.y.toFixed(4)}`).join(" L") + " Z";
    const rim = document.createElement("div");
    rim.id = "cataclysm_burn_rim";
    const ring = (name, stroke_width, blur_px, ahead_px = 0) =>
        `<svg class="burn_ring burn_ring_${name}" width="${width}" height="${height}" style="filter: blur(${blur_px}px)">` +
        `<g transform="translate(${corner.x} ${corner.y})"><g class="burn_scale" data-ahead="${ahead_px}">` +
        `<path class="burn_${name}" d="${rim_path}" stroke-width="${stroke_width}" vector-effect="non-scaling-stroke"/></g></g></svg>`;
    rim.innerHTML =
        ring("heat", FIRE_HEAT_AHEAD_PX * 2, FIRE_HEAT_AHEAD_PX / 2, FIRE_HEAT_AHEAD_PX) +
        ring("char", FIRE_CHAR_PX, FIRE_CHAR_PX / 4) +
        ring("glow", FIRE_GLOW_PX * 2, FIRE_GLOW_PX / 2) +
        ring("core", FIRE_GLOW_PX / 3, 0);
    layer.appendChild(rim);
    for (const group of rim.querySelectorAll(".burn_scale")) {
        const ahead = Number(group.dataset.ahead);
        group.animate([
            {transform: `scale(${start_radius + ahead})`},
            {transform: `scale(${end_radius + ahead})`},
        ], {duration: FIRE_BURN_MS, easing: FIRE_BURN_EASING, fill: "forwards"});
    }
    // removed right away: its full-screen blurs would keep the browser busy and the new realm would flicker in
    setTimeout(() => rim.remove(), FIRE_BURN_MS);

    return realm_animation;
}

function play_fire_in(content) {
    return content.animate([
        {transform: "translateY(20px)", opacity: 0},
        {transform: "translateY(0)", opacity: 1},
    ], {duration: FIRE_RISE_MS, easing: "ease-out", fill: "backwards"});
}

const play_fade_out = content => content.animate([{opacity: 1}, {opacity: 0}], {duration: FADE_MS, fill: "forwards"});
const play_fade_in = content => content.animate([{opacity: 0}, {opacity: 1}], {duration: FADE_MS, fill: "backwards"});

const FADE_ANIM = {out_ms: FADE_MS, in_ms: FADE_MS, play_out: play_fade_out, play_in: play_fade_in};

const CATACLYSM_ANIMS = {
    earth: {out_ms: QUAKE_SHAKE_MS + QUAKE_COLLAPSE_MS, in_ms: QUAKE_RISE_MS, play_out: play_quake_out, play_in: play_quake_in},
    air: {out_ms: CYCLONE_OUT_MS, in_ms: CYCLONE_IN_MS, play_out: play_cyclone_out, play_in: play_cyclone_in},
    water: {out_ms: WAVE_PULL_MS + WAVE_HIT_MS + WAVE_EXIT_MS, in_ms: WAVE_RECEDE_MS, play_out: play_tsunami_out, play_in: play_tsunami_in},
    fire: {out_ms: FIRE_BURN_MS, in_ms: FIRE_RISE_MS, play_out: play_fire_out, play_in: play_fire_in},
};

let is_cataclysm_anim_playing = false;

// on_covered runs once, while the realm is hidden; that's where the real reset goes
function play_cataclysm_animation(alignment, on_covered) {
    if (is_cataclysm_anim_playing) {
        return;
    }
    is_cataclysm_anim_playing = true;
    const reduced_motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const anim = reduced_motion ? FADE_ANIM : (CATACLYSM_ANIMS[alignment] ?? FADE_ANIM);
    fade_out_alignment_glow(anim.out_ms);
    const content = document.querySelector(".content");

    const layer = document.createElement("div"); // blocks clicks while the animation plays
    layer.id = "cataclysm_anim_layer";
    document.body.appendChild(layer);
    document.documentElement.classList.add("cataclysm_anim_playing");

    // timers, not animation events: the reset still happens on time in a background tab
    const out_animation = anim.play_out(content, layer);
    setTimeout(() => {
        on_covered();
        setTimeout(() => {
            const in_animation = anim.play_in(content);
            out_animation.cancel();
            setTimeout(() => {
                in_animation.cancel();
                layer.remove();
                document.documentElement.classList.remove("cataclysm_anim_playing");
                is_cataclysm_anim_playing = false;
            }, anim.in_ms);
        }, CATACLYSM_EMPTY_MS);
    }, anim.out_ms);
}
