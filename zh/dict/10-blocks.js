/* 汉化词典 · 整块替换（含内联标签的整句）
   键 = 元素的 textContent（空白折叠、去首尾）。值 = 完整的中文 innerHTML；
   写成函数时接收 touch 布尔值（触屏设备上游戏会把 hover-to-hold 换成 tap-to-hold）。 */
window.PE_ZH_BLOCKS = Object.assign(window.PE_ZH_BLOCKS || {}, {
  "This game is a \"holder\" rather than a \"clicker\".If you are not sure how something works, try holding it down.Most re-buyable upgrades can be bought in bulk by holding down the button.Change hover-to-hold in Settings.":
    function (touch) {
      return "本作是「长按型」而非「点击型」游戏。<br>" +
        "不确定某个东西怎么用时，按住它试试。<br>" +
        "大多数可重复购买的升级都能按住按钮批量购买。<br>" +
        "长按方式可在设置里切换为 <span class=\"hold_mode_short\">" + (touch ? "点按即长按" : "悬停即长按") + "</span>。";
    }
});
