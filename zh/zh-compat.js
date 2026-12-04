/* 汉化兼容层
   目的：脚本版本不一致时（上游改名/文件缺漏），研究面板会在渲染时抛
   "get_research_unleash_exp_multiplier is not defined"，接着 research_render 里
   card.last_state 崩掉，整个「知识」页打不开。
   这里只在全局确实不存在该标识符时补一个保守实现，并在控制台明确告警。 */
(function () {
  "use strict";
  function exists(name) {
    try { return new Function("return typeof " + name)() !== "undefined"; } catch (e) { return false; }
  }
  var shims = {
    // 研究奖励里的「当前 ×N 符文经验」等展示函数：缺失时按 1 倍显示，不影响其它逻辑
    get_research_unleash_exp_multiplier: function () { return 1; },
    get_research_unleash_core_multiplier: function () { return 1; },
    get_research_unleash_capacity_multiplier: function () { return 1; },
    get_momentum_free_max_speed_upgrades: function () { return 0; }
  };
  var applied = [];
  for (var name in shims) {
    if (Object.prototype.hasOwnProperty.call(shims, name) && !exists(name)) {
      window[name] = shims[name];
      applied.push(name);
    }
  }
  if (applied.length) {
    console.warn("[汉化兼容层] 检测到游戏脚本版本可能不一致，已补齐缺失函数：" + applied.join("、") +
      "。建议用同一版本的上游重新覆盖 PE/scripts 与 PE/index.html。");
  }
  window.PE_ZH_COMPAT_SHIMS = applied;

  // 根因兜底：研究节点的 get_current() 若引用了当前脚本版本里不存在的函数（版本错配 / 旧缓存），
  // 会在建卡片时抛错，导致 research_cards[id] 缺失、整个知识页崩。这里逐个包一层，抛错就显示空串。
  var guarded = 0;
  try {
    if (typeof RESEARCH_NODES !== "undefined" && Array.isArray(RESEARCH_NODES)) {
      RESEARCH_NODES.forEach(function (node) {
        if (typeof node.get_current !== "function" || node.get_current.__pe_zh_guarded) return;
        var original = node.get_current;
        var safe = function () {
          try { return original.apply(node, arguments); }
          catch (error) {
            if (!window.PE_ZH_CURRENT_WARNED) {
              window.PE_ZH_CURRENT_WARNED = true;
              console.warn("[汉化兼容层] 研究节点 " + node.id + " 的 get_current 抛错，已用空串兜底：", error);
            }
            return "";
          }
        };
        safe.__pe_zh_guarded = true;
        node.get_current = safe;
        guarded += 1;
      });
    }
  } catch (e) { /* 没有研究节点就跳过 */ }
  window.PE_ZH_COMPAT = { shims: applied, guarded_nodes: guarded };

  // 已知崩溃点：research_render 里 research_cards[id] 可能是 undefined（前置异常导致卡片没建起来），
  // 抛错会让整个「知识」页停摆。这里拦下并只告警一次，页面其余部分照常。
  try {
    if (typeof research_render === "function") {
      var original_render = research_render;
      window.research_render = function () {
        try {
          return original_render.apply(this, arguments);
        } catch (error) {
          if (!window.PE_ZH_RESEARCH_WARNED) {
            window.PE_ZH_RESEARCH_WARNED = true;
            console.error("[汉化兼容层] research_render 抛错，已拦下以免知识页卡死：", error);
          }
          return undefined;
        }
      };
    }
  } catch (e) { /* 早期版本没有这个函数就跳过 */ }
})();
