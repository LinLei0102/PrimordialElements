/* 汉化兼容层 · 早期部分
   必须在 research.js 之前执行。
   原因：research.js 在建卡片时会调用节点上的 get_current()，而这些函数定义在 unleash.js 里，
   而 unleash.js 的加载顺序在 research.js 之后——一旦存档里已经有已研究节点，建卡片阶段就会
   "get_research_unleash_exp_multiplier is not defined"，卡片建不全，随后 research_render 里
   card.last_state 崩掉，「知识」页整页打不开。
   这里先在全局挂上保守实现；等 unleash.js 真正定义同名函数时，会自动覆盖（函数声明）或在其后的
   词法作用域里优先生效（const）。 */
(function () {
  "use strict";
  var shims = {
    get_research_unleash_exp_multiplier: function () {
      try {
        if (typeof get_unleash_power_multiplier === "function" && typeof is_node_researched === "function"
            && is_node_researched("origin")) {
          return Math.sqrt(get_unleash_power_multiplier());
        }
      } catch (e) { /* 依赖还没就绪就用 1 */ }
      return 1;
    },
    get_research_unleash_core_multiplier: function () { return 1; },
    get_research_unleash_capacity_multiplier: function () { return 1; },
    get_momentum_free_max_speed_upgrades: function () { return 0; }
  };
  var added = [];
  for (var name in shims) {
    if (!Object.prototype.hasOwnProperty.call(shims, name)) continue;
    if (typeof window[name] === "function") continue;
    window[name] = shims[name];
    added.push(name);
  }
  if (added.length) console.info("[汉化兼容层] 提前注册缺失函数：" + added.join("、"));
  window.PE_ZH_EARLY_SHIMS = added;
})();
