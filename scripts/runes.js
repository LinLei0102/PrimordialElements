"use strict";

const runes_button = document.getElementById("runes_button");

class RuneEffect {
    // activatable: {duration_s = 0, cooldown_s: number | (level) => number, on_activate?, is_primed?}
    constructor(id, rune_name, unlock_level, get_text, activatable = null, get_short_text = null) {
        this.id = id;
        this.rune_name = rune_name;
        this.unlock_level = unlock_level;
        this.get_text_for_level = get_text;
        this.activatable = activatable;
        this.get_short_text_for_level = get_short_text;
        this.row = null;
    }

    get_level() {
        return player.runes[this.rune_name].level;
    }

    get_formula_level() {
        return rune_level(this.rune_name);
    }

    is_unlocked() {
        return this.get_level() >= this.unlock_level;
    }

    get_text() {
        return this.get_text_for_level(this.get_formula_level());
    }

    get_short_text() {
        return this.get_short_text_for_level ? this.get_short_text_for_level(this.get_formula_level()) : this.get_text();
    }

    get_timers() {
        return player.activations[this.id] ?? {active_until: 0, ready_at: 0};
    }

    is_active() {
        return this.is_unlocked() && now_ms() < this.get_timers().active_until;
    }

    get_ready_in_ms() {
        return Math.max(0, this.get_timers().ready_at - now_ms());
    }

    get_cooldown_s() {
        const cooldown = this.activatable.cooldown_s;
        const base = typeof cooldown === "function" ? cooldown(this.get_formula_level()) : cooldown;
        return base * get_tribute_3_cooldown_multiplier();
    }

    is_primed() {
        return Boolean(this.activatable?.is_primed?.());
    }

    activate() {
        if (!this.activatable || !this.is_unlocked() || this.get_ready_in_ms() > 0 || this.is_primed()) {
            return;
        }
        const now = now_ms();
        const active_until = now + (this.activatable.duration_s ?? 0) * 1000;
        // the cooldown starts once the effect ends; a primed one starts it when used (start_cooldown)
        player.activations[this.id] = {
            active_until: active_until,
            ready_at: this.activatable.is_primed ? now : active_until + this.get_cooldown_s() * 1000,
        };
        this.activatable.on_activate?.();
        record_rune_activation();
        player.total_rune_activations += 1;
        player.cataclysm_rune_activations += 1;
    }

    start_cooldown() {
        const timers = this.get_timers();
        player.activations[this.id] = {active_until: timers.active_until, ready_at: now_ms() + this.get_cooldown_s() * 1000};
    }
}

const FIRE_BOOST_DURATION_S = 10;
const FIRE_BOOST_COOLDOWN_S = 60;
const AIR_SWITCH_MIN_S = 15;
const AIR_SWITCH_MAX_S = 30;
const AIR_LV1_EFFECT_PER_SHARD = 1;
const AIR_LV1_EFFECT_K = 0.5
const AIR_SKIP_BASE_COOLDOWN_S = 360;
const AIR_SKIP_COOLDOWN_PER_LEVEL_S = 3;
const AIR_SKIP_MIN_COOLDOWN_S = 60;
const WATER_EBB_MIN_S = 20; // half a cycle (0 -> max)
const WATER_EBB_MAX_S = 40;
const WATER_SURGE_COOLDOWN_S = 120;
const FIRE_TICK_DURATION_S = 10;
const FIRE_TICK_COOLDOWN_S = 120;
const EARTH_FOCUS_DURATION_S = 10;
const EARTH_FOCUS_COOLDOWN_S = 120;
const EARTH_FOCUS_SWITCH_S = 10;
const EARTH_FOCUS_ORDER = ["earth", "fire", "air", "water"];

const rune_level = name => player.runes[name].level;

const LV30_LEVEL = 30;
const LV30_MULTIPLIER = 3;
const get_lv30_multiplier = rune_name => player.runes[rune_name].level >= LV30_LEVEL ? LV30_MULTIPLIER : 1;
const lv1_formula = (rune_name, formula) => get_lv30_multiplier(rune_name) > 1 ? `[(${formula}) × ${LV30_MULTIPLIER}]` : `[${formula}]`;

const get_air_feed_per_sec = L => AIR_LV1_EFFECT_PER_SHARD * player.empty_shards + AIR_LV1_EFFECT_K * L;

// every exp gain goes through add_progress, which applies this; new per-rune exp buffs belong here only
function get_rune_exp_multiplier(rune_name) {
    return get_earth_focus_exp_multiplier(rune_name) * get_tribute_exp_multiplier(rune_name) * get_runic_expansion_multiplier() * get_feat_exp_multiplier(rune_name) * get_stone_carving_multiplier() * get_smelting_multiplier()
        * get_learn_1_exp_multiplier() * get_tailwind_exp_multiplier() * get_focus_exp_multiplier()
        * get_research_unleash_exp_multiplier() * get_shard_rune_exp_multiplier(rune_name);
}

function get_rune_exp_value(base, rune_name, factors = []) {
    return factors.reduce((total, factor) => total * factor, base) * get_rune_exp_multiplier(rune_name);
}

// "+value [scaling]", the scaling listing every multiplier above 1 so the value adds up
function format_rune_exp(base, formula, rune_name, factors = [], digits = 0) {
    const shown_factors = [...factors, get_rune_exp_multiplier(rune_name)].filter(factor => factor > 1);
    const bracket = shown_factors.length ? `[(${formula}) × ${shown_factors.map(factor => format_number(factor, 2)).join(" × ")}]` : `[${formula}]`;
    return `+${format_number(get_rune_exp_value(base, rune_name, factors), digits)} ${bracket}`;
}
const get_air_skip_cooldown_s = L => Math.max(AIR_SKIP_MIN_COOLDOWN_S, AIR_SKIP_BASE_COOLDOWN_S - AIR_SKIP_COOLDOWN_PER_LEVEL_S * L);
const get_water_ebb_max_percent = L => (10 + 5 * L) * get_lv30_multiplier("water");
const get_fire_boost_percent = L => (20 + 10 * L) * get_lv30_multiplier("fire");
const get_water_surge_amount = () => 20 * player.empty_shards * rune_level("water");

const earth_free_crystals_effect = new RuneEffect("earth_1", "earth", 1,
    L => `+${format_number(L)} [1 × ${rune_icon("earth")}] free crystals`);

const EARTH_POWER_PERCENT = 50;

const earth_power_effect = new RuneEffect("earth_5", "earth", 5,
    () => `+${EARTH_POWER_PERCENT}% Power`);

const air_feed_effect = new RuneEffect("air_1", "air", 1,
    L => {
        const formula = `${AIR_LV1_EFFECT_PER_SHARD} × ${shard_icon()} + ${AIR_LV1_EFFECT_K} × ${rune_icon("air")}`;
        const exp = format_rune_exp(get_air_feed_per_sec(L), formula, player.air_target, undefined, 1);
        return `${exp} exp/sec to ${rune_icon(player.air_target)}${get_air_next_text()}`;
    });

function get_air_next_text() {
    const next = player.air_next_target;
    if (!next) {
        return "";
    }
    const countdown_s = Math.max(0, Math.ceil((player.air_switch_at - now_ms()) / 1000));
    return ` [next ${rune_icon(next)} ${countdown_s}s]`;
}

const air_skip_cooldown_effect = new RuneEffect("air_5", "air", 5,
    L => {
        const base_cooldown_s = get_air_skip_cooldown_s(L);
        const scaling = base_cooldown_s <= AIR_SKIP_MIN_COOLDOWN_S ? "capped" : `${AIR_SKIP_BASE_COOLDOWN_S} − ${AIR_SKIP_COOLDOWN_PER_LEVEL_S} × ${rune_icon("air")}`;
        return `Crystals skip next recharge (cooldown ${format_number(base_cooldown_s, 1)}s [${scaling}])`;
    },
    {
        cooldown_s: get_air_skip_cooldown_s,
        // primes even mid-recharge: the current recharge runs out, the next one is skipped (set_crystal_cooldown)
        on_activate: () => { player.crystal_skip_primed += 1; },
        is_primed: () => player.crystal_skip_primed > 0,
    },
    () => `Crystals skip next recharge`);

const fire_boost_effect = new RuneEffect("fire_1", "fire", 1,
    L => `+${format_number(get_fire_boost_percent(L))}% ${lv1_formula("fire", `20% + 10% × ${rune_icon("fire")}`)} Power for ${FIRE_BOOST_DURATION_S}s`,
    {duration_s: FIRE_BOOST_DURATION_S, cooldown_s: FIRE_BOOST_COOLDOWN_S},
    L => `+${format_number(get_fire_boost_percent(L))}% Power for ${FIRE_BOOST_DURATION_S}s`);

const fire_afterburn_effect = new RuneEffect("fire_5", "fire", 5,
    () => `+${format_number(get_afterburn_per_sec(), 2)} [0.25 × ${shard_icon()} + 0.15 × ${rune_icon("fire")}] exp/sec to ALL runes`);

const water_ebb_effect = new RuneEffect("water_1", "water", 1,
    L => `+${format_number(get_water_ebb_percent())}% Power (0 – ${format_number(get_water_ebb_max_percent(L))}% ${lv1_formula("water", `10% + 5% × ${rune_icon("water")}`)})`);

const water_surge_effect = new RuneEffect("water_5", "water", 5,
    () => `${format_rune_exp(get_water_surge_amount(), `20 × ${shard_icon()} × ${rune_icon("water")}`, player.air_target)} exp to ${rune_icon(player.air_target)}${get_air_next_text()}`,
    {
        cooldown_s: WATER_SURGE_COOLDOWN_S,
        on_activate: () => all_runes[player.air_target].add_progress(get_water_surge_amount()),
    },
    () => `+${format_number(get_rune_exp_value(get_water_surge_amount(), player.air_target))} exp to ${rune_icon(player.air_target)}${get_air_next_text()}`);

const fire_tick_speed_effect = new RuneEffect("fire_15", "fire", 15,
    L => `+${format_number(10 * L)}% [10% × ${rune_icon("fire")}] tick speed for ${FIRE_TICK_DURATION_S}s`,
    {duration_s: FIRE_TICK_DURATION_S, cooldown_s: FIRE_TICK_COOLDOWN_S},
    L => `+${format_number(10 * L)}% tick speed for ${FIRE_TICK_DURATION_S}s`);

const get_earth_focus_next = () => EARTH_FOCUS_ORDER[(EARTH_FOCUS_ORDER.indexOf(player.earth_focus.target) + 1) % EARTH_FOCUS_ORDER.length];

function get_earth_focus_next_text() {
    if (earth_focus_effect.is_active()) {
        return "";
    }
    const countdown_s = Math.max(0, Math.ceil((player.earth_focus.switch_at - now_ms()) / 1000));
    // padded to 2 characters (monospace): "10s" → " 9s" would narrow the chip and shift the centred row
    return ` [next ${rune_icon(get_earth_focus_next())} ${String(countdown_s).padStart(2, " ")}s]`;
}

const earth_focus_effect = new RuneEffect("earth_15", "earth", 15,
    L => `+${format_number(10 * L)}% [10% × ${rune_icon("earth")}] exp to ${rune_icon(player.earth_focus.target)}${get_earth_focus_next_text()} for ${EARTH_FOCUS_DURATION_S}s`,
    {duration_s: EARTH_FOCUS_DURATION_S, cooldown_s: EARTH_FOCUS_COOLDOWN_S},
    L => `+${format_number(10 * L)}% exp to ${rune_icon(player.earth_focus.target)}${get_earth_focus_next_text()} for ${EARTH_FOCUS_DURATION_S}s`);

const AIR_STREAK_BASE_PERCENT = 1;
const AIR_STREAK_SQRT_PERCENT = 0.5;

const air_streak_effect = new RuneEffect("air_15", "air", 15,
    () => `+${format_number(get_air_streak_percent())}% [(${AIR_STREAK_BASE_PERCENT} + ${AIR_STREAK_SQRT_PERCENT} × √seconds)% × ${rune_icon("air")}] Power while crystals stay active, resets on recharge`);

// floored so the text doesn't jitter every frame
function get_air_streak_percent() {
    if (!air_streak_effect.is_unlocked() || !are_crystals_generating) {
        return 0;
    }
    return Math.floor((AIR_STREAK_BASE_PERCENT + AIR_STREAK_SQRT_PERCENT * Math.sqrt(crystal_streak_s)) * rune_level("air"));
}

const get_water_depth_percent = () => water_depth_effect.is_unlocked() ? 0.5 * rune_level("water") * Math.log10(Math.max(1, player.energy)) : 0;

const water_depth_effect = new RuneEffect("water_15", "water", 15,
    () => `+${format_number(get_water_depth_percent(), 2)}% [0.5% × ${rune_icon("water")} for every ×10 Energy] Power`);

// text only: get_lv30_multiplier applies the ×3 in each Lv1 formula
const make_lv30_effect = (rune_name, lv1_effect) => new RuneEffect(`${rune_name}_30`, rune_name, LV30_LEVEL,
    () => `×${LV30_MULTIPLIER} to the ${rune_icon(rune_name)} ${lv1_effect.unlock_level} effect`);

const AIR_TICK_CAP_PERCENT_PER_LEVEL = 5;

const air_tick_cap_effect = new RuneEffect("air_30", "air", LV30_LEVEL,
    L => `+${AIR_TICK_CAP_PERCENT_PER_LEVEL * L}% [${AIR_TICK_CAP_PERCENT_PER_LEVEL}% × ${rune_icon("air")}] max ticks/sec`);

function get_air_tick_cap_multiplier() {
    return air_tick_cap_effect.is_unlocked() ? 1 + AIR_TICK_CAP_PERCENT_PER_LEVEL / 100 * rune_level("air") : 1;
}

const AIR_RUSH_LEVEL = 60;
const AIR_RUSH_BASE_COOLDOWN_S = 30;
const AIR_RUSH_COOLDOWN_PER_USE_S = 2;
const AIR_RUSH_MIN_COOLDOWN_S = 2;
const AIR_RUSH_LEVELS_PER_SECOND = 5;
const get_air_rush_seconds = L => L / AIR_RUSH_LEVELS_PER_SECOND;
const get_air_rush_cooldown_s = () => Math.max(AIR_RUSH_MIN_COOLDOWN_S, AIR_RUSH_BASE_COOLDOWN_S - AIR_RUSH_COOLDOWN_PER_USE_S * player.air_rush_uses);

const air_rush_effect = new RuneEffect("air_60", "air", AIR_RUSH_LEVEL,
    L => `Gain ${format_number(get_air_rush_seconds(L), 1)}s [${rune_icon("air")} / ${AIR_RUSH_LEVELS_PER_SECOND}] of Engine production` +
        ` (${format_number(get_per_second_production() * get_air_rush_seconds(L))} Energy).<br>` +
        ` Cooldown ${format_number(get_air_rush_cooldown_s(), 1)}s, −${AIR_RUSH_COOLDOWN_PER_USE_S}s per use (min ${AIR_RUSH_MIN_COOLDOWN_S}s), resets when crystals run out`,
    {
        cooldown_s: get_air_rush_cooldown_s,
        on_activate: () => {
            gain_energy(get_per_second_production() * get_air_rush_seconds(rune_level("air")));
            player.air_rush_uses += 1;
        },
    },
    L => `Gain ${format_number(get_air_rush_seconds(L), 1)}s of Engine production`);

const EARTH_CRYSTAL_PERCENT_PER_LEVEL = 1;

const earth_crystal_bonus_effect = new RuneEffect("earth_30", "earth", LV30_LEVEL,
    L => `+${EARTH_CRYSTAL_PERCENT_PER_LEVEL * L}% [${EARTH_CRYSTAL_PERCENT_PER_LEVEL}% × ${rune_icon("earth")}] crystals from all sources`);

function get_earth_crystal_multiplier() {
    return earth_crystal_bonus_effect.is_unlocked() ? 1 + EARTH_CRYSTAL_PERCENT_PER_LEVEL / 100 * rune_level("earth") : 1;
}

const EARTH_FREE_POWER_LEVEL = 60;
const EARTH_FREE_POWER_PER_RUNE_LEVEL = 1;

// counted with bought Power upgrades everywhere but the Power upgrade's own price
const earth_free_power_effect = new RuneEffect("earth_60", "earth", EARTH_FREE_POWER_LEVEL,
    () => `+${format_number(get_earth_free_power_upgrades())} [${EARTH_FREE_POWER_PER_RUNE_LEVEL} × ${rune_icon("earth")}] free Power upgrades`);

function get_earth_free_power_upgrades() {
    return earth_free_power_effect.is_unlocked() ? EARTH_FREE_POWER_PER_RUNE_LEVEL * rune_level("earth") : 0;
}

const WATER_SWELL_LEVEL = 60;
const WATER_SWELL_DURATION_S = 30;
const WATER_SWELL_COOLDOWN_S = 150;
const WATER_SWELL_START_PERCENT_PER_LEVEL = 1;
const WATER_SWELL_END_PERCENT_PER_LEVEL = 15;

const water_swell_effect = new RuneEffect("water_60", "water", WATER_SWELL_LEVEL,
    L => `Power rising from +${format_number(WATER_SWELL_START_PERCENT_PER_LEVEL * L)}% to +${format_number(WATER_SWELL_END_PERCENT_PER_LEVEL * L)}%` +
        ` [${WATER_SWELL_START_PERCENT_PER_LEVEL}% → ${WATER_SWELL_END_PERCENT_PER_LEVEL}% × ${rune_icon("water")}] over ${WATER_SWELL_DURATION_S}s`,
    {duration_s: WATER_SWELL_DURATION_S, cooldown_s: WATER_SWELL_COOLDOWN_S},
    L => water_swell_effect.is_active() ? `+${format_number(get_water_swell_percent())}% Power, rising`
        : `Power rising to +${format_number(WATER_SWELL_END_PERCENT_PER_LEVEL * L)}% over ${WATER_SWELL_DURATION_S}s`);

function get_water_swell_percent() {
    if (!water_swell_effect.is_active()) {
        return 0;
    }
    const left_s = (water_swell_effect.get_timers().active_until - now_ms()) / 1000;
    const progress = Math.min(1, Math.max(0, 1 - left_s / WATER_SWELL_DURATION_S));
    const start = WATER_SWELL_START_PERCENT_PER_LEVEL, end = WATER_SWELL_END_PERCENT_PER_LEVEL;
    return (start + (end - start) * progress) * rune_level("water");
}

// one still running is ready the moment it ends (no recasting mid-run)
const FIRE_RESET_LEVEL = 60;
const FIRE_RESET_COOLDOWN_S = 300;

const fire_reset_effect = new RuneEffect("fire_60", "fire", FIRE_RESET_LEVEL,
    () => `All other rune Actives are ready again`,
    {cooldown_s: FIRE_RESET_COOLDOWN_S, on_activate: () => reset_other_rune_cooldowns()});

function reset_other_rune_cooldowns() {
    const now = now_ms();
    for (const effect of activatable_rune_effects) {
        const timers = player.activations[effect.id];
        if (effect !== fire_reset_effect && timers) {
            timers.ready_at = Math.min(timers.ready_at, Math.max(now, timers.active_until));
        }
    }
}

const LV100_LEVEL = 100;
const LV100_COOLDOWN_S = 300;
const WATER_FILL_PERCENT_PER_LEVEL = 0.5;
const FIRE_DUMP_PERCENT_PER_LEVEL = 1;
const AIR_QUICKEN_PERCENT_PER_LEVEL = 0.5;
const EARTH_ACTUATION_PERCENT_PER_LEVEL = 0.05;

const get_water_fill_percent = L => Math.min(100, WATER_FILL_PERCENT_PER_LEVEL * L);
const water_fill_effect = new RuneEffect("water_100", "water", LV100_LEVEL,
    L => `Fill ${format_number(get_water_fill_percent(L), 1)}% [${WATER_FILL_PERCENT_PER_LEVEL}% × ${rune_icon("water")}] of max Core Essence`,
    {
        cooldown_s: LV100_COOLDOWN_S,
        on_activate: () => {
            const capacity = get_core_capacity();
            player.core_fill = Math.min(capacity, player.core_fill + capacity * get_water_fill_percent(rune_level("water")) / 100);
        },
    },
    L => `Fill ${format_number(get_water_fill_percent(L), 1)}% of max Core Essence`);

// through unleash(), so Ebb and Flow, Thermal Pressure and fire Tribute 5 still count
const fire_dump_effect = new RuneEffect("fire_100", "fire", LV100_LEVEL,
    L => `Unleash the whole Core, counting +${format_number(FIRE_DUMP_PERCENT_PER_LEVEL * L)}% [${FIRE_DUMP_PERCENT_PER_LEVEL}% × ${rune_icon("fire")}]`,
    {
        cooldown_s: LV100_COOLDOWN_S,
        on_activate: () => {
            const before = player.unleashed;
            unleash(player.core_fill);
            player.core_fill = 0;
            player.unleashed = before + (player.unleashed - before) * (1 + FIRE_DUMP_PERCENT_PER_LEVEL / 100 * rune_level("fire"));
            player.best_unleashed = Math.max(player.best_unleashed, player.unleashed);
        },
    },
    L => `Unleash the Core, +${format_number(FIRE_DUMP_PERCENT_PER_LEVEL * L)}% Essence Unleashed`);

const air_quicken_effect = new RuneEffect("air_100", "air", LV100_LEVEL,
    L => `+${format_number(AIR_QUICKEN_PERCENT_PER_LEVEL * L, 1)}% [${AIR_QUICKEN_PERCENT_PER_LEVEL}% × ${rune_icon("air")}] Quicken base bonus`);
const get_air_quicken_multiplier = () => air_quicken_effect.is_unlocked() ? 1 + AIR_QUICKEN_PERCENT_PER_LEVEL / 100 * rune_level("air") : 1;

const earth_actuation_effect = new RuneEffect("earth_100", "earth", LV100_LEVEL,
    L => `+${format_number(EARTH_ACTUATION_PERCENT_PER_LEVEL * L, 2)}% [${EARTH_ACTUATION_PERCENT_PER_LEVEL}% × ${rune_icon("earth")}] Actuation base bonus`);
const get_earth_actuation_bonus_percent = () => earth_actuation_effect.is_unlocked() ? EARTH_ACTUATION_PERCENT_PER_LEVEL * rune_level("earth") : 0;

// in unlock order: revealed_effects indexes into these
const rune_effects = {
    earth: [earth_free_crystals_effect, earth_power_effect, earth_focus_effect, earth_crystal_bonus_effect, earth_free_power_effect, earth_actuation_effect],
    air: [air_feed_effect, air_skip_cooldown_effect, air_streak_effect, air_tick_cap_effect, air_rush_effect, air_quicken_effect],
    fire: [fire_boost_effect, fire_afterburn_effect, fire_tick_speed_effect, make_lv30_effect("fire", fire_boost_effect), fire_reset_effect, fire_dump_effect],
    water: [water_ebb_effect, water_surge_effect, water_depth_effect, make_lv30_effect("water", water_ebb_effect), water_swell_effect, water_fill_effect],
};

function get_earth_free_crystals() {
    return earth_free_crystals_effect.is_unlocked() ? rune_level("earth") : 0;
}

function get_earth_power_multiplier() {
    return earth_power_effect.is_unlocked() ? 1 + EARTH_POWER_PERCENT / 100 : 1;
}

function get_fire_power_multiplier() {
    return fire_boost_effect.is_active() ? 1 + get_fire_boost_percent(rune_level("fire")) / 100 : 1;
}

function get_fire_tick_speed_multiplier() {
    return fire_tick_speed_effect.is_active() ? 1 + 0.1 * rune_level("fire") : 1;
}

function get_air_power_multiplier() {
    return 1 + get_air_streak_percent() / 100;
}

function get_earth_focus_exp_multiplier(rune_name) {
    return earth_focus_effect.is_active() && player.earth_focus.target === rune_name ? 1 + 0.1 * rune_level("earth") : 1;
}

// holds the target (and restarts the countdown) while active
function earth_focus_tick() {
    if (!earth_focus_effect.is_unlocked()) {
        return;
    }
    const focus = player.earth_focus;
    const now = now_ms();
    if (earth_focus_effect.is_active() || focus.switch_at === 0) {
        focus.switch_at = now + EARTH_FOCUS_SWITCH_S * 1000;
    }
    else if (now >= focus.switch_at) {
        focus.target = get_earth_focus_next();
        focus.switch_at = now + EARTH_FOCUS_SWITCH_S * 1000;
    }
}

function get_water_ebb_percent() {
    const ebb = player.water_ebb;
    if (!water_ebb_effect.is_unlocked() || ebb.half_period_s <= 0) {
        return 0;
    }
    const phase = Math.min(2, (now_ms() - ebb.started_at) / (ebb.half_period_s * 1000));
    // rounded so power steps instead of jittering every tick
    return Math.round(get_water_ebb_max_percent(rune_level("water")) * (1 - Math.cos(Math.PI * phase)) / 2);
}

function get_water_power_multiplier() {
    const depth_percent = water_depth_effect.is_unlocked() ? get_water_depth_percent() : 0;
    return (1 + get_water_ebb_percent() / 100) * (1 + depth_percent / 100) * (1 + get_water_swell_percent() / 100);
}

const get_afterburn_per_sec = () => 0.25 * player.empty_shards + 0.15 * rune_level("fire");

// Runic Math (up004)
const ATTUNEMENT_WINDOW_MS = 10000;

function record_rune_activation() {
    player.rune_activation_times.push(now_ms());
}

function prune_rune_activations() {
    const cutoff = now_ms() - ATTUNEMENT_WINDOW_MS;
    player.rune_activation_times = player.rune_activation_times.filter(time => time > cutoff);
}

// every part, applied or not (the up004 card shows them all); get_attunement_percent picks the applied ones
function get_attunement_parts() {
    return {
        earth: Math.sqrt(get_total_crystals()) * rune_level("earth"),
        water: Math.pow(rune_level("water"), 1.75),
        air: rune_level("air") * get_max_speed_upgrade_count(),
        fire: rune_level("fire") * player.empty_shards,
    };
}

function is_attunement_fire_active() {
    const last_rune_activation = player.rune_activation_times.at(-1);
    return last_rune_activation !== undefined && now_ms() - last_rune_activation < ATTUNEMENT_WINDOW_MS;
}

function get_attunement_percent() {
    const parts = get_attunement_parts();
    return parts.earth + parts.water + (are_crystals_generating ? parts.air : 0) + (is_attunement_fire_active() ? parts.fire : 0);
}

function get_attunement_power_multiplier() {
    return player.bought_upgrades.includes("up004") ? 1 + get_attunement_percent() / 100 : 1;
}

// Runic Literacy (up005)
function get_study_rate() {
    return 5 * player.empty_shards;
}

function study_tick(dt) {
    if (!player.bought_upgrades.includes("up005") || !player.study_target) {
        return;
    }
    all_runes[player.study_target].add_progress(get_study_rate() * dt / 1000);
}

function get_defrag_multiplier() {
    if (!player.bought_upgrades.includes("up006")) {
        return 1;
    }
    return 1 + (20 + 2 * resource_interfaces["Rune Levels"].get_value()) / 100;
}

function afterburn_tick(dt) {
    if (!fire_afterburn_effect.is_unlocked()) {
        return;
    }
    for (const rune_object of Object.values(all_runes)) {
        rune_object.add_progress(get_afterburn_per_sec() * dt / 1000);
    }
}

function water_ebb_tick() {
    if (!water_ebb_effect.is_unlocked()) {
        return;
    }
    const ebb = player.water_ebb;
    const now = now_ms();
    if (now >= ebb.started_at + 2 * ebb.half_period_s * 1000) {
        ebb.started_at = now;
        ebb.half_period_s = WATER_EBB_MIN_S + Math.random() * (WATER_EBB_MAX_S - WATER_EBB_MIN_S);
    }
}

function pick_air_next_target() {
    const other_runes = Object.keys(all_runes).filter(name => name !== player.air_target);
    return other_runes[Math.floor(Math.random() * other_runes.length)];
}

function air_effect_tick(dt) {
    if (!air_feed_effect.is_unlocked()) {
        return;
    }
    const now = now_ms();
    if (now >= player.air_switch_at) {
        player.air_target = player.air_next_target ?? pick_air_next_target();
        player.air_next_target = null;
        player.air_switch_at = now + (AIR_SWITCH_MIN_S + Math.random() * (AIR_SWITCH_MAX_S - AIR_SWITCH_MIN_S)) * 1000;
    }
    if (player.air_next_target === null || player.air_next_target === player.air_target) {
        player.air_next_target = pick_air_next_target();
    }
    const per_sec = get_air_feed_per_sec(rune_level("air"));
    all_runes[player.air_target].add_progress(per_sec * dt / 1000);
}

const RUNE_EFFECT_DECRYPT_MS = 2000;

function get_effect_level_html(effect) {
    return `${rune_icon(effect.rune_name)} <span class="rune_effect_level_number">${effect.unlock_level}</span>`;
}

function are_runes_visible() {
    return main_tabs_manager.current_tab === "generator_button" && sub_tabs_manager.current_tab === "runes_button";
}

function add_activate_button(effect) {
    if (!effect.activatable) {
        return;
    }
    const button = create_activate_button(effect);
    effect.row.button = button;
    const action = document.createElement("span");
    action.className = "rune_effect_action";
    action.appendChild(button);
    add_auto_active_listener(action, effect);
    if (is_touch_device) {
        effect.row.auto_button = create_corner_button("auto_active_button", "AUTO", () => toggle_auto_active(effect));
        action.appendChild(effect.row.auto_button);
    }
    effect.row.element.appendChild(action);
}

// strips [formula] brackets but keeps live ones like "[next ⟨rune⟩ 17s]"
function get_lane_text(effect) {
    if (effect.get_short_text_for_level) {
        return effect.get_short_text();
    }
    return effect.get_text().replace(/\s*\[[^\]]*(×|−|capped)[^\]]*\]/g, "");
}

function build_effect_row(effect, encrypted) {
    const element = document.createElement("div");
    element.className = "rune_effect_row";
    element.classList.toggle("is_locked", encrypted);
    element.innerHTML = `<span class="rune_effect_level"></span><span class="rune_effect_text"></span><span class="rune_effect_detail"></span>`;
    effect.row = {
        element: element,
        level_element: element.children[0],
        text_element: element.children[1],
        detail_element: element.children[2],
        last_detail: null,
        button: null,
        is_encrypted: encrypted,
        is_animating: false,
        last_plain_text: null,
        shown_text: "", // exact string in text_element, the start point for the decrypt animation
    };
    effect.row.level_element.innerHTML = get_effect_level_html(effect);
    // below by default; above when it would run past the window bottom (a scroll bar would shift the page)
    element.addEventListener("mouseenter", () => {
        const row_bottom = element.getBoundingClientRect().bottom;
        const detail_height = effect.row.detail_element.offsetHeight;
        element.classList.toggle("detail_above", row_bottom + 6 + detail_height > document.documentElement.clientHeight);
    });
    if (!encrypted) {
        add_activate_button(effect);
    }
    return element;
}

function update_effect_row(effect) {
    const row = effect.row;
    const plain_text = get_lane_text(effect);
    const detail = row.is_encrypted ? "" : effect.get_text();
    if (detail !== row.last_detail) {
        row.last_detail = detail;
        row.detail_element.innerHTML = detail;
        row.element.classList.toggle("has_detail", detail !== plain_text && detail !== "");
    }
    // encrypted rows scramble once and then hold still; a live value (e.g. water Lv15) would twitch otherwise
    const needs_update = row.is_encrypted ? row.last_plain_text === null : plain_text !== row.last_plain_text;
    if (needs_update) {
        row.last_plain_text = plain_text;
        row.shown_text = row.is_encrypted ? encrypt_html(plain_text, effect.rune_name) : plain_text;
        row.text_element.innerHTML = cipher_html(row.shown_text);
        if (!row.is_encrypted) {
            keep_widest_chip_width(row);
        }
    }
    row.element.classList.toggle("is_off", !row.is_encrypted && !effect.is_unlocked());
    if (row.button) {
        render_activate_button(effect, row.button);
        row.element.classList.toggle("is_active", effect.is_active());
    }
}

// a chip never narrows when its text gets shorter, so the lanes don't reflow
function keep_widest_chip_width(row) {
    // offsetWidth rounds down, and a fraction of a pixel too narrow wraps the chip's contents
    const width = Math.ceil(row.element.getBoundingClientRect().width);
    if (width > (row.widest_px ?? 0)) {
        row.widest_px = width;
        row.element.style.minWidth = `min(${width}px, 100% - 22px)`; // 100%: the lane; 22px: the connector margin
    }
}

// the orbit outline is an SVG rect dash, not a rotating conic gradient: even speed all the way round
function create_activate_button(effect) {
    const button = document.createElement("button");
    button.className = "rune_effect_button";
    button.onclick = () => effect.activate();
    button.innerHTML = `<span class="rune_effect_button_label"></span>` +
        `<svg class="auto_active_orbit" aria-hidden="true"><rect width="100%" height="100%" pathLength="100"/></svg>`;
    button.label_element = button.firstChild;
    return button;
}

function render_activate_button(effect, button) {
    const ready_in_ms = effect.get_ready_in_ms();
    let label = "Activate";
    if (!effect.is_unlocked()) {
        set_text(button.label_element, `Reach lvl ${effect.unlock_level}`);
        button.disabled = true;
        return;
    }
    if (effect.is_primed()) {
        label = "Primed";
    }
    else if (effect.is_active()) {
        label = `Active ${Math.ceil((effect.get_timers().active_until - now_ms()) / 1000)}s`;
    }
    else if (ready_in_ms > 0) {
        label = `Ready in ${Math.ceil(ready_in_ms / 1000)}s`;
    }
    set_text(button.label_element, label);
    button.disabled = ready_in_ms > 0 || effect.is_primed();
    button.classList.toggle("is_auto", is_auto_active(effect));
    const auto_button = effect.row?.auto_button;
    if (auto_button) {
        auto_button.hidden = !has_auto_active();
        auto_button.classList.toggle("is_selected", is_auto_active(effect));
    }
}

// Learn 2: one rune Active fires itself whenever it's ready
const has_auto_active = () => has_remnant_upgrade("automate_3");
const is_auto_active = effect => has_auto_active() && player.auto_active === effect.id;
const activatable_rune_effects = Object.values(rune_effects).flat().filter(effect => effect.activatable);
const get_rune_effect_by_id = id => Object.values(rune_effects).flat().find(effect => effect.id === id) ?? null;

// on the button's wrapper: a disabled button (cooling down) gets no mouse events (style.css lets them through)
function add_auto_active_listener(element, effect) {
    element.addEventListener("contextmenu", event => {
        if (!has_auto_active()) {
            return;
        }
        event.preventDefault();
        event.stopPropagation(); // not the rune tile's Runic Literacy pick
        toggle_auto_active(effect);
    });
}

function toggle_auto_active(effect) {
    player.auto_active = player.auto_active === effect.id ? null : effect.id;
}

function auto_active_tick() {
    if (!has_auto_active() || player.auto_active === null) {
        return;
    }
    get_rune_effect_by_id(player.auto_active)?.activate();
}

class Rune {
    constructor(name, player_rune_object) {
        this.name = name;
        this.rune_element = document.getElementById(`${name}_rune`);
        this.effect_element = document.getElementById(`${name}_rune_effect`);
        this.progress_element = document.getElementById(`${name}_rune_progress`);
        this.amount_element = document.getElementById(`${name}_rune_amount`);
        this.player_rune_object = player_rune_object;
        this.is_held = false;
        this.last_fill_percentage = null;
        this.effects = rune_effects[name];
        this.is_revealing = false;
        this.rune_element.insertAdjacentHTML("beforeend", `<svg class="study_ring" aria-hidden="true"><rect pathLength="100"></rect></svg>`);
        this.build_effect_table();
    }

    build_effect_table() {
        this.effect_element.innerHTML = "";
        const revealed = this.player_rune_object.revealed_effects;
        this.effects.forEach((effect, index) => {
            if (index <= revealed) {
                this.effect_element.appendChild(build_effect_row(effect, index === revealed));
            }
        });
    }

    render_effects() {
        const revealed = this.player_rune_object.revealed_effects;
        this.effects.forEach((effect, index) => {
            if (index <= revealed && !effect.row.is_animating) {
                update_effect_row(effect);
            }
        });

        const next_effect = this.effects[revealed];
        if (next_effect && next_effect.is_unlocked() && !this.is_revealing && are_runes_visible()) {
            this.reveal_effect(next_effect);
        }
    }

    reveal_effect(effect) {
        const row = effect.row;
        this.is_revealing = true;
        row.is_animating = true;
        row.is_encrypted = false;
        row.element.classList.remove("is_locked");
        // the held scramble may be from an older text: re-scramble the current one so the decrypt animates from equal length
        row.last_plain_text = get_lane_text(effect);
        row.shown_text = encrypt_html(row.last_plain_text, effect.rune_name);
        show_decrypted(row.text_element, row.shown_text, row.last_plain_text, RUNE_EFFECT_DECRYPT_MS);

        this.player_rune_object.revealed_effects += 1;
        const following_effect = this.effects[this.player_rune_object.revealed_effects];
        if (following_effect) {
            this.effect_element.appendChild(build_effect_row(following_effect, true));
        }

        setTimeout(() => {
            row.last_plain_text = null; // force a refresh in case the text scaled during the animation
            add_activate_button(effect);
            row.is_animating = false;
            this.is_revealing = false;
        }, RUNE_EFFECT_DECRYPT_MS);
    }

    get_fill_increment() {
        return EXP_PER_SHARD * player.empty_shards;
    }

    get_fill_requirement(level = this.player_rune_object.level) {
        let requirement = 100;
        requirement *= Math.pow(1.3, level);
        return requirement / get_defrag_multiplier();
    }

    get_total_exp() {
        let total = this.player_rune_object.progress;
        for (let level = 0; level < this.player_rune_object.level; level++) {
            total += this.get_fill_requirement(level);
        }
        return total;
    }

    progress_rune(dt){
        this.add_progress(this.get_fill_increment() * dt / 1000);
    }

    add_progress(amount) {
        const rune = this.player_rune_object;
        rune.progress += amount * get_rune_exp_multiplier(this.name);
        while (rune.progress >= this.get_fill_requirement()) {
            rune.progress -= this.get_fill_requirement();
            rune.level += 1;
        }
    }

    remove_exp(amount) {
        const rune = this.player_rune_object;
        rune.progress -= amount;
        while (rune.progress < 0 && rune.level > 0) {
            rune.level -= 1;
            rune.progress += this.get_fill_requirement();
        }
        rune.progress = Math.max(0, rune.progress);
    }

    render() {
        const requirement = this.get_fill_requirement();
        set_text(this.amount_element, format_number(this.player_rune_object.level));
        set_text(this.progress_element, `${format_number(this.player_rune_object.progress)}/${format_number(requirement)}`);

        const fill_percentage = this.player_rune_object.progress / requirement * 100;
        if (fill_percentage !== this.last_fill_percentage) {
            this.last_fill_percentage = fill_percentage;
            this.rune_element.style.backgroundImage = `linear-gradient(to top, rgb(0, 0, 0, 0.8) ${fill_percentage}%, rgb(255, 255, 255, 0) ${fill_percentage}%, rgb(255, 255, 255, 0) ${100-fill_percentage}%)`
        }
    }
}

const all_runes = {
    air: new Rune("air", player.runes.air),
    fire: new Rune("fire", player.runes.fire),
    water: new Rune("water", player.runes.water),
    earth: new Rune("earth", player.runes.earth),
}

function unlock_runes() {
    fade_in(runes_button);
}
if (!player.unlocked_goals.includes("go003")) {
    hide_element(runes_button);
}

for (const rune_object of Object.values(all_runes)) {
    const channel_rune = () => { rune_object.is_held = true; };
    const stop_channeling_rune = () => { rune_object.is_held = false; };
    const element = rune_object.rune_element;
    element.addEventListener("mousedown", channel_rune, false);
    element.addEventListener("mouseup", stop_channeling_rune, false);
    element.addEventListener("mouseleave", stop_channeling_rune, false);

    element.addEventListener("touchstart", channel_rune, false);
    element.addEventListener("touchend", stop_channeling_rune, false);
    add_mouseover_hold(element, channel_rune, stop_channeling_rune);

    // Runic Literacy: right-click (or the STUDY corner button on touch devices) picks the studied rune
    element.addEventListener("contextmenu", event => {
        if (player.bought_upgrades.includes("up005")) {
            event.preventDefault();
            player.study_target = rune_object.name;
        }
    });
    if (is_touch_device) {
        rune_object.study_button = create_corner_button("rune_study_button", "STUDY", () => { player.study_target = rune_object.name; });
        element.appendChild(rune_object.study_button);
    }
}

function runes_tick(dt) {
    for (const rune_object of Object.values(all_runes)) {
        if (rune_object.is_held){
            rune_object.progress_rune(dt);
        }
    }
    afterburn_tick(dt);
    study_tick(dt);
    auto_active_tick();
    air_effect_tick(dt);
    water_ebb_tick();
    earth_focus_tick();
    prune_rune_activations();
}

const air_wind_element = document.getElementById("air_wind");
let air_wind_shown_target = null;
let is_air_wind_snap_needed = false; // the layout moved: jump onto the tile instead of gliding
document.fonts.ready.then(() => { air_wind_shown_target = null; }); // tiles resize once the web font loads: re-measure
new ResizeObserver(() => {
    air_wind_shown_target = null;
    is_air_wind_snap_needed = true;
}).observe(document.getElementById("runes_grid"));
function render_air_wind() {
    if (player.runes.air.revealed_effects === 0 || !rune_effects.air[0].is_unlocked()) {
        // by the class, not air_wind_shown_target: a resize clears that (to re-measure) while the swirl stays shown
        if (air_wind_element.classList.contains("is_visible")) {
            air_wind_element.classList.remove("is_visible");
            air_wind_shown_target = null;
            is_air_wind_snap_needed = true;
        }
        return;
    }
    if (!are_runes_visible() || air_wind_shown_target === player.air_target) {
        return;
    }
    if (is_air_wind_snap_needed) {
        is_air_wind_snap_needed = false;
        air_wind_element.style.transition = "opacity 2s"; // keep the fade-in, drop the glide
        requestAnimationFrame(() => requestAnimationFrame(() => { air_wind_element.style.transition = ""; })); // glide again after this jump is drawn
    }
    const tile = all_runes[player.air_target].rune_element;
    const size = tile.offsetWidth * 1.15;
    air_wind_element.style.width = size + "px";
    air_wind_element.style.height = size + "px";
    air_wind_element.style.left = tile.offsetLeft + tile.offsetWidth / 2 + "px";
    air_wind_element.style.top = tile.offsetTop + tile.offsetHeight / 2 + "px";
    if (air_wind_shown_target !== null) {
        air_wind_element.classList.add("is_gusting");
        setTimeout(() => air_wind_element.classList.remove("is_gusting"), 600);
    }
    air_wind_element.classList.add("is_visible");
    air_wind_shown_target = player.air_target;
}

const rune_held_rate_value_element = document.getElementById("rune_held_rate_value");

const rune_held_all_element = document.getElementById("rune_held_all");

function render_rune_held_rate() {
    set_text(rune_held_rate_value_element, `${format_number(get_condense_display_rate(all_runes.fire.get_fill_increment()), 2)} exp/sec`);
    set_text(rune_held_all_element, "");
}

const runes_visibility_elements = [document.getElementById("rune_held_rate"), document.getElementById("runes_blocks")];
let are_runes_shown = null; // null until the first render, which shows/hides without fading

function render_runes_visibility() {
    const shown = player.empty_shards > 0 || ALIGNMENTS.some(name => player.runes[name].level > 0);
    if (shown === are_runes_shown) {
        return;
    }
    const is_first_render = are_runes_shown === null;
    are_runes_shown = shown;
    for (const element of runes_visibility_elements) {
        if (!shown) {
            hide_element(element);
        }
        else if (is_first_render) {
            element.style.opacity = 1;
            element.style.visibility = "visible";
        }
        else {
            fade_in(element);
        }
    }
}

function runes_render() {
    render_runes_visibility();
    render_rune_held_rate();
    const is_studying = player.bought_upgrades.includes("up005");
    for (const rune_object of Object.values(all_runes)) {
        rune_object.render();
        rune_object.render_effects();
        rune_object.rune_element.classList.toggle("is_studied", is_studying && player.study_target === rune_object.name);
        if (rune_object.study_button) {
            rune_object.study_button.hidden = !is_studying;
            rune_object.study_button.classList.toggle("is_selected", player.study_target === rune_object.name);
        }
        rune_object.rune_element.classList.toggle("is_empowered", get_tribute_exp_multiplier(rune_object.name) > 1);
    }
    const any_unrevealed = Object.values(all_runes).some(rune_object => {
        const next_effect = rune_object.effects[rune_object.player_rune_object.revealed_effects];
        return next_effect && next_effect.is_unlocked();
    });
    runes_button.classList.toggle("has_notification", any_unrevealed && !are_runes_visible());
    render_air_wind();
}
