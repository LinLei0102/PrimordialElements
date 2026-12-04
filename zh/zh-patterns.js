/* 汉化规则 · 有序模板（具体 → 宽泛，兜底放最后）
   回调第一个形参是整条匹配串；返回 null 表示不处理，交给下一条规则。 */
(function () {
  var ELEM = { fire: "火", water: "水", air: "风", earth: "土" };
  var W = function (n) { return ELEM[String(n).toLowerCase()] || n; };
  var KEEP_NUM = function (v) { return String(v); };

  window.PE_ZH_PATTERNS = (window.PE_ZH_PATTERNS || []).concat([
    // —— 元素名派生 ——
    [/^(Fire|Water|Air|Earth) rune level$/, function (all, n) { return W(n) + "符文等级"; }],
    [/^(Fire|Water|Air|Earth) Rune$/, function (all, n) { return W(n) + "符文"; }],
    [/^(Fire|Water|Air|Earth) Shards$/, function (all, n) { return W(n) + "碎片"; }],
    [/^(Fire|Water|Air|Earth) alignment$/, function (all, n) { return W(n) + "倾向"; }],
    [/^(Fire|Water|Air|Earth) shard$/, function (all, n) { return W(n) + "碎片"; }],
    [/^(Fire|Water|Air|Earth)$/, function (all, n) { return W(n); }],
    [/^\+([\d.,]+[a-zA-Z]* )?(Fire|Water|Air|Earth) (Shards|Rune)$/, function (all) { return all; }],

    // —— 数值/单位拼接 ——
    [/^Energy: (.+)$/, function (all, v) { return "能量：" + v; }],
    [/^(.+) ticks\/sec$/, function (all, v) { return v + " 刻/秒"; }],
    [/^\+(.+) ticks\/sec$/, function (all, v) { return "+" + v + " 刻/秒"; }],
    [/^×([\d.]+) speedup$/, function (all, v) { return "×" + v + " 提速"; }],
    [/^\+(.+) Energy$/, function (all, v) { return "+" + v + " 能量"; }],
    [/^(.+) Energy$/, function (all, v) { return v + " 能量"; }],
    [/^(.+) Core Essence$/, function (all, v) { return v + " 核心精质"; }],
    [/^(.+) Core Essence\/sec$/, function (all, v) { return v + " 核心精质/秒"; }],
    [/^Core Essence: (.+)$/, function (all, v) { return "核心精质：" + v; }],
    [/\/(.+) Core Essence$/, function (all, v) { return "/" + v + " 核心精质"; }],
    [/^(.+) exp\/sec$/, function (all, v) { return v + " 经验/秒"; }],
    [/^(.+) exp$/, function (all, v) { return v + " 经验"; }],
    [/^\+(.+) exp to (.+)$/, function (all, v, t) { return "+" + v.replace(/^(Fire|Water|Air|Earth) /, function (m, e) { return ""; }) + " 经验 → " + t; }],

    // —— 离线结算 ——
    [/^Away for (.+)$/, function (all, d) { return "离开了 " + d; }],
    [/^UNIT INACTIVITY: (.+)$/, function (all, d) { return "单位闲置：" + d; }],
    [/^(.+) \(full\)$/, function (all, v) { return v + "（已满）"; }],
    [/^\+(.+) Core Essence( \(full\))?$/, function (all, v, f) { return "+" + v + " 核心精质" + (f ? "（已满）" : ""); }],

    // —— 购买按钮 ——
    [/^Buy (\d+) (upgrades?|crystals?)$/, function (all, n, noun) { return "购买 " + n + (/crystal/i.test(noun) ? " 颗晶体" : " 次升级"); }],
    [/^Form (\d+) (Crystals?)$/, function (all, n) { return "凝结 " + n + " 颗晶体"; }],
    [/^\+(\d+) (upgrades?|crystals?)$/, function (all, n, noun) { return "+" + n + (/crystal/i.test(noun) ? " 晶体" : " 次升级"); }],
    [/^Earn (.+) more Energy$/, function (all, v) { return "还需获得 " + v + " 能量"; }],
    [/^\+([\d.,a-zA-Z]+) \((\d+)\)$/, function (all) { return all; }],

    // —— 日志/提示 ——
    [/^Saved at (.+)$/, function (all, t) { return "已存档：" + t; }],
    [/^Exported (.+)$/, function (all, n) { return "已导出 " + n; }],
    [/^(.+) isn't a readable save$/, function (all, f) { return f + " 不是可读取的存档"; }],
    [/^Level (\d+)$/, function (all, n) { return "等级 " + n; }],
    [/^\(Lv (.+) → (.+)\)$/, function (all, a, b) { return "（等级 " + a + " → " + b + "）"; }],
    [/^Lv (\d+)$/, function (all, n) { return "等级 " + n; }],
    [/^(\d+) seconds?$/, function (all, n) { return n + " 秒"; }],
    [/^(\d+) minutes?$/, function (all, n) { return n + " 分钟"; }],
    [/^(\d+) hours?$/, function (all, n) { return n + " 小时"; }],

    // —— 升级说明里的拼接句 ——
    [/^Increase bonus from Power upgrade by (.+) per crystal\.$/, function (all, v) { return "每颗晶体使功率升级加成提高 " + v + "。"; }],
    [/^A bonus crystal grows every (.+) seconds\.$/, function (all, v) { return "每 " + v + " 秒生长一颗加成晶体。"; }],
    [/^This can go up to (.+) per (.+) bought\.$/, function (all, a, b) { return "上限为每 " + b + " 次购买 " + a + " 颗。"; }],
    [/^Crystals cost (.+)% less per Power upgrade\. \(multiplicative\)$/, function (all, v) { return "每级功率升级使晶体消耗降低 " + v + "%。（乘算）"; }],
    [/^(?:Right-click a rune Active|Tap AUTO next to a rune Active) to auto-activate it \(at most one\)$/, function () { return "右键点击符文主动即可自动激活（最多一个）"; }],
    [/^(?:Right-click a rune|Tap a rune's STUDY button) to start studying it\.$/, function () { return "右键点击符文即可开始研习。"; }],

    // —— 面板动态文案 ——
    // —— 被图标 <img> 切成两段的符文效果（前半段 / 后半段各自成节点）——
    [/^\+([\d.]+)% \[\((.+?) × √seconds\)% ×$/, function (all, v, base) { return "+" + v + "% [（" + base + " × √秒）% ×"; }],
    [/^\] Power while crystals stay active, resets on recharge$/, function () { return "] 功率（晶体持续生效期间有效），充能时重置"; }],
    [/^\+([\d.]+)% \[0\.5% ×$/, function (all, v) { return "+" + v + "% [每 ×10 能量 0.5% ×"; }],
    [/^for every ×10 Energy\] Power$/, function () { return "] 功率"; }],
    [/^Currently studying$/, function () { return "当前研习"; }],
    // 30 级符文效果：×3 to the <图标> 1 effect
    // 宽规则 ^(.+) ticks/sec$ 会把 "max" 留在英文里，这里先截住
    [/^(.+?) max ticks\/sec$/, function (all, p) { return p + " 刻/秒上限"; }],
    [/^×([\d.]+) to the$/, function (all, v) { return "×" + v + " 作用于"; }],
    [/^(\d+) effect$/, function (all, n) { return n + " 级效果"; }],
    // 释放中的读数：Unleashed 82.9K, 2m 10s left
    [/^Unleashed (.+), (.+) left$/, function (all, v, t) { return "已释放 " + v + "，剩余 " + t; }],
    [/^(.+?) exp to$/, function (all, v) { return "获得 " + v + " 经验，给予"; }],
    [/^Fill (.+?) of (.+)$/, function (all, a, b) { return "填充 " + a + " 的 " + b; }],
    [/^Unleash the whole Core, counting (.+)$/, function (all, v) { return "释放整个核心，计入 " + v; }],
    [/^(.+) rising from (.+) to (.+)$/, function (all, a, b, c) { return a + " 从 " + b + " 升至 " + c; }],
    [/^\(min ([\d.]+)s\)$/, function (all, v) { return "（最少 " + v + " 秒）"; }],
    [/^(.+?) \(Lv (.+) → (.+)\)$/, function (all, who, a, b) { return who + "（等级 " + a + " → " + b + "）"; }],
    [/^(fire|water|air|earth) \(\+(.+) exp\/sec\)$/, function (all, el, v) {
      var map = {fire: "火", water: "水", air: "风", earth: "土"};
      return (map[el] || el) + "（+" + v + " 经验/秒）";
    }],

    // 「Compress gives 3 <图标> per ×10 Energy instead of 2」被图标切成两段，分别兜住
    [/^Compress gives ([\d.,a-zA-Z]+)$/, function (all, v) { return "压缩给予 " + v; }],
    [/^per (.+) Energy instead of (.+)$/, function (all, a, b) { return "每 " + a + " 能量，而非 " + b; }],

    [/^(Empower|Quicken|Expand|Etch|Recharge|Focus|Squall|Mound|Prolong) \[Lv (.+)\]$/, function (all, n, lv) {
      var map = {Empower: "强化", Quicken: "加速", Expand: "扩容", Etch: "铭刻", Recharge: "充能", Focus: "专注", Squall: "疾风", Mound: "堆积", Prolong: "延长"};
      return (map[n] || n) + " [等级 " + lv + "]";
    }],
    [/^Unleashed ([\d.,a-zA-Z]+), (\d+)s left$/, function (all, v, s) { return "已释放 " + v + "，剩余 " + s + " 秒"; }],
    [/^Drains (.+)\/s \+ half every (.+)s$/, function (all, v, p) { return "每秒流失 " + v + "，每 " + p + " 秒再减半"; }],
    [/^Pours (.+) of your current (.+) per second$/, function (all, a, b) { return "每秒注入你当前" + b + "的 " + a; }],
    [/^Pours (.+)$/, function (all, v) { return "每秒注入 " + v; }],
    [/^(Empower|Quicken|Expand|Etch|Recharge|Focus|Squall|Mound|Prolong) [Ii]nfusion$/, function (all, n) {
      var map = {Empower: "强化", Quicken: "加速", Expand: "扩容", Etch: "铭刻", Recharge: "充能", Focus: "专注", Squall: "疾风", Mound: "堆积", Prolong: "延长"};
      return (map[n] || n) + "灌注";
    }],
    [/^Active: (.+)$/, function (all, v) { return "生效中：" + v; }],
    [/^Recharging: (.+)$/, function (all, v) { return "充能中：" + v; }],
    [/^Reward: (.+)$/, function (all, v) { return "奖励：" + v; }],
    [/^Activation: (.+)$/, function (all, v) { return "激活：" + v; }],
    [/^([\d.,a-zA-Z]+) \(\+(.+) free\)$/, function (all, v, f) { return v + "（+" + f + " 免费）"; }],
    // 碎片整理：句子被 <br> 切成「… are divided」+「by 2.02 [...]」两段
    [/^Rune level up requirements and Infusion costs are divided$/, function () { return "符文升级需求与灌注消耗会除以"; }],
    [/^Rune level up requirements are divided$/, function () { return "符文升级需求会除以"; }],
    [/^by ([\d.]+) \[(.+)$/, function (all, v, rest) { return v + " [" + rest; }],
    [/^\[next$/, function () { return "[下一级"; }],
    [/^\[next (.+)$/, function (all, v) { return "[下一级 " + v; }],
    [/^\[next: (.+)\]$/, function (all, v) { return "[下一级：" + v + "]"; }],
    [/^REACH: (.+)$/, function (all, v) { return "达到：" + v; }],
    [/^(.+) after using a (.+)$/, function (all, a, b) { return "使用" + b + "后" + a; }],
    [/^(?:Right-click a rune|Tap a rune's STUDY button)$/, function () { return "右键点击符文"; }],
    [/^Currently: (?:Right-click a rune|tap a rune's STUDY button)$/, function () { return "当前：右键点击符文"; }]
  ]);
})();
