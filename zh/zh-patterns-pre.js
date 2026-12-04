/* 汉化规则 · 前置层（在「无拉丁字母即跳过」之前执行）
   用于纯数字/符号、但语序需要重排的片段，例如符文效果被图标切掉后的前半段。 */
window.PE_ZH_PRE = (window.PE_ZH_PRE || []).concat([
  // 水的深度：[0.5% × <图标> for every ×10 Energy] Power 前半段
  [/^\+([\d.]+)% \[0\.5% ×$/, function (all, v) { return "+" + v + "% [每 ×10 能量 0.5% ×"; }],
  // 自动生成的 ^×(.+?) Essence unleashed$ 会把 "all" 吞进捕获组，这里先截住
  [/^×(.+) all Essence unleashed$/, function (all, v) { return "×" + v + " 全部精质释放量"; }]
]);
