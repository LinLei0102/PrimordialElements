/**
 * Primordial Elements 简体中文覆盖层（路线 O）
 * 不修改上游源码，只在 index.html 之后追加本脚本。
 * 中英切换入口注入游戏自带的设置面板 #settings_tab（不是角落浮动按钮）。
 */
(function () {
  "use strict";
  document.documentElement.setAttribute("data-pe-zh", "eval");
  window.addEventListener("error", function (ev) {
    document.documentElement.setAttribute("data-pe-zh-err", String(ev.message));
  });

  var LANG_KEY = "pe_zh_lang";                                  // 独立键，与游戏存档隔离
  // file:// 下部分浏览器会禁止 localStorage，读取必须包 try/catch，否则整层失效
  function langGet() { try { return localStorage.getItem(LANG_KEY); } catch (e) { return null; } }
  function langSet(v) { try { localStorage.setItem(LANG_KEY, v); } catch (e) { /* 忽略 */ } }
  // 支持 ?lang=zh|en 直接指定（便于 A/B 验收与分享对照链接）
  try {
    var q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "zh") langSet(q);
  } catch (e) { /* 忽略 */ }
  var LANG = langGet() === "en" ? "en" : "zh"; // 默认中文

  var DICT = window.PE_ZH || Object.create(null);               // 精确词典（已按模块拆分加载）
  var PATTERNS = window.PE_ZH_PATTERNS || [];                   // 有序规则：具体 → 宽泛
  var BLOCKS = window.PE_ZH_BLOCKS || Object.create(null);      // 整块替换：含内联标签的整句，按元素整体重排
  var PRE = window.PE_ZH_PRE || [];                             // 前置规则：纯数字/符号但仍需重排的片段（绕过「无拉丁字母就跳过」）
  var BLOCK_SEL = "#engine_info > .hover_hint";                  // 精确到需要的容器，别用宽选择器（每次补翻都会跑）

  // 不参与翻译的内容
  var KEEP = /^(?:HEvipelle|DERPSMITH|[\d.,e+\-]+)$/;   // exp→经验、Lv→等级、AUTO→自动，均已按需求翻译
  var RESOURCE = /(?:assets|scripts)\/[\w./-]+/gi;
  var HAS_CJK = /[\u4e00-\u9fff]/;
  var HAS_LATIN = /[A-Za-z]/;
  function hasCjk(s) { return HAS_CJK.test(s); }
  function hasLatin(s) { return HAS_LATIN.test(s); }

  // 首尾空白保留，内部空白折叠，便于匹配被缩进/换行拆开的文本节点
  function norm(s) {
    var lead = (s.match(/^\s*/) || [""])[0];
    var trail = (s.match(/\s*$/) || [""])[0];
    var core = s.slice(lead.length, s.length - trail.length).replace(/\s+/g, " ");
    return { lead: lead, trail: trail, core: core };
  }

  function lookup(core) {
    if (!core) return null;
    if (Object.prototype.hasOwnProperty.call(DICT, core)) return DICT[core];
    // 大小写无关的第二索引（游戏里大量 toUpperCase 拼接）
    var lower = core.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(DICT_LOWER, lower)) return DICT_LOWER[lower];
    return null;
  }

  var DICT_LOWER = Object.create(null);
  (function buildLower() {
    for (var k in DICT) {
      var lk = k.toLowerCase();
      if (!(lk in DICT_LOWER)) DICT_LOWER[lk] = DICT[k];
    }
  })();

  function translateCore(input) {
    if (LANG === "en") return input;
    // 前置规则先跑：像 "+57.18% [0.5% ×" 这种没有拉丁字母、却要插入中文的片段
    var pre = norm(input);
    for (var pi = 0; pi < PRE.length; pi++) {
      var pm = PRE[pi][0].exec(pre.core);
      if (!pm) continue;
      var po = typeof PRE[pi][1] === "function" ? PRE[pi][1].apply(null, pm)
        : String(PRE[pi][1]).replace(/\$(\d)/g, function (_, d) { return pm[Number(d)] == null ? "" : pm[Number(d)]; });
      if (po != null) return pre.lead + po + pre.trail;
    }
    if (typeof input !== "string" || !hasLatin(input)) return input;
    // 页面里偶尔出现未经求值的模板源码（例如未解密目标的描述），原样跳过，避免把源码翻进界面
    if (input.indexOf("$" + "{") !== -1) return input;
    // 游戏偶尔把整段 HTML 当纯文本塞进提示框（研究奖励、悬停提示）：
    // 标签原样保留，只翻标签之间的文字
    if (/<[a-z][\s\S]*>/i.test(input)) return translateHtml(input);
    var n = norm(input);
    var hit = lookup(n.core);
    if (hit != null) return n.lead + hit + n.trail;
    // 「目标名：」这类由代码补冒号的文本，去掉冒号再查一次词典
    if (/[:：]$/.test(n.core)) {
      var k2 = n.core.replace(/[:：]$/, "");
      var hit2 = DICT[k2];
      if (hit2) return n.lead + hit2 + "：" + n.trail;
    }
    if (KEEP.test(n.core)) return input;
    var best = null;
    for (var i = 0; i < PATTERNS.length; i++) {
      var re = PATTERNS[i][0];
      var m = re.exec(n.core);
      if (!m) continue;
      var handler = PATTERNS[i][1];
      var out;
      if (typeof handler === "function") {
        out = handler.apply(null, m);
      } else {
        // 由译稿模板自动生成的字符串规则：$1..$n 对应捕获组
        out = String(handler).replace(/\$(\d)/g, function (_, d) {
          var v = m[Number(d)];
          return v == null ? "" : v;
        });
      }
      if (out == null) continue;
      // 规则只翻了自己认识的部分，剩下的英文交给词组层接着翻（组合式，避免半句中英混排）
      out = applyFragments(String(out));
      // 优先采用「译完不留英文」的结果；宽泛规则只作备选，避免具体规则被前面的大规则抢掉
      if (!hasLatin(out)) return n.lead + out + n.trail;
      if (best == null) best = out;
    }
    if (best != null) return n.lead + best + n.trail;
    // 词组层：把句中仍存在的英文词组替换成中文（长词优先，顺序由 zh-fragments.js 保证）
    var frag = applyFragments(n.core);
    if (frag !== n.core) return n.lead + frag + n.trail;
    return input;
  }

  // 把「HTML 当纯文本」的串按标签切开，只处理标签外的文字
  function translateHtml(input) {
    var parts = input.split(/(<[^>]+>)/);
    var out = "";
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (part.charAt(0) === "<") { out += part; continue; }
      if (!hasLatin(part) || hasCjk(part) || part.indexOf("$" + "{") !== -1) { out += part; continue; }
      out += translateCore(part);
    }
    return out;
  }

  // 输出侧守卫：译文里若仍残留未求值模板源码，说明命中了非展示字符串，整条丢弃
  function translate(input) {
    var out = translateCore(input);
    if (out !== input && out.indexOf("$" + "{") !== -1) return input;
    if (out !== input) {
      // 节点被标签切开后，前后空格会跑到全角标点旁边："0 秒 ）" / "， 。"，统一收掉
      out = out.replace(/ ([。，、）！？：；])/g, "$1").replace(/([（]) /g, "$1");
      // 中文之间的空格是英文词边界留下的：能量 已储存 → 能量已储存
      out = out.replace(/([\u4e00-\u9fff]) +([\u4e00-\u9fff])/g, "$1$2");
      out = out.replace(/ \//g, "/");   // 经验 /秒 → 经验/秒
      out = out.replace(/ {2,}/g, " ");   // 「至」前后拼接产生的双空格
      out = out.replace(/([\u4e00-\u9fff])\s*:\s*/g, "$1：");   // 当前: xxx → 当前：xxx
      out = out.replace(/([\u4e00-\u9fff])\s*,\s*/g, "$1，");   // 中文后面的半角逗号
      out = out.replace(/([\u4e00-\u9fff])\.\s*$/g, "$1。");   // 中文句末的半角句号
      if (HAS_CJK.test(out)) {
        // 只要句子里已经有中文，英文标点一律换成全角，避免「30.0s, −2s 每次使用」这种混排
        out = out.replace(/,\s+/g, "，").replace(/;\s+/g, "；").replace(/\s+（/g, "（");
      }
    }
    return out;
  }

  function hasPreMatch(s) {
    var n = norm(s);
    for (var i = 0; i < PRE.length; i++) if (PRE[i][0].exec(n.core)) return true;
    return false;
  }

  var FRAGMENTS = window.PE_ZH_FRAGMENTS || [];
  function applyFragments(s) {
    var out = s;
    for (var i = 0; i < FRAGMENTS.length; i++) {
      out = out.replace(FRAGMENTS[i][0], FRAGMENTS[i][1]);
      if (!hasLatin(out)) break;
    }
    return out;
  }

  var applying = false;
  var SKIP_SEL = "script,style,noscript,template,[data-i18n-ui]";

  function trNode(node) {
    if (!node || node.nodeType !== 3) return;
    var parent = node.parentElement;
    if (!parent || parent.closest(SKIP_SEL)) return;
    var text = node.nodeValue;
    if (!text || hasCjk(text)) return;
    if (!hasLatin(text) && !hasPreMatch(text)) return; // 纯符号片段：只有前置规则命中才处理
    if (RESOURCE.test(text)) { RESOURCE.lastIndex = 0; return; }
    RESOURCE.lastIndex = 0;
    var out = translate(text);
    if (out !== text) node.nodeValue = out;
  }

  function trAttrs(root) {
    var attrs = ["placeholder", "title", "aria-label", "alt"];
    for (var a = 0; a < attrs.length; a++) {
      var list = root.querySelectorAll("[" + attrs[a] + "]");
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (el.closest(SKIP_SEL)) continue;
        var v = el.getAttribute(attrs[a]);
        if (!v || !hasLatin(v) || hasCjk(v)) continue;
        var t = translate(v);
        if (t !== v) el.setAttribute(attrs[a], t);
      }
    }
  }

  // 整块替换：先于逐节点翻译执行（顺序反了块键就对不上）
  function scanBlocks(root) {
    var list = root.querySelectorAll(BLOCK_SEL);
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.closest(SKIP_SEL) || el.getAttribute("data-pe-zh-block")) continue;
      var key = el.textContent.replace(/\s+/g, " ").trim();
      var entry = BLOCKS[key];
      if (!entry) continue;
      var touch = /tap-to-hold|Tap mode/i.test(el.innerHTML);
      el.innerHTML = typeof entry === "function" ? entry(touch) : entry;
      el.setAttribute("data-pe-zh-block", "1");
    }
  }

  function flush(root) {
    if (LANG === "en" || applying) return;
    applying = true;
    try {
      scanBlocks(root);
      trAttrs(root);
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          var p = n.parentElement;
          return !p || p.closest(SKIP_SEL) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        },
      });
      var node;
      while ((node = walker.nextNode())) trNode(node);
    } finally {
      applying = false;
    }
  }

  /** 语言入口：注入游戏设置面板 #settings_tab 顶部 */
  function installLangSwitch() {
    if (document.querySelector('[data-i18n-ui="lang"]')) return;
    var host = document.getElementById("settings_tab");
    if (!host) {
      window.PE_ZH_ANCHOR_MISSING = true;
      return;
    }
    var row = document.createElement("div");
    row.setAttribute("data-i18n-ui", "lang");
    row.style.cssText = "display:flex;align-items:center;gap:8px;margin:0 0 8px 0;font-size:14px;";
    var label = document.createElement("span");
    label.textContent = "语言：";
    row.appendChild(label);
    var mk = function (text, lang) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.disabled = LANG === lang;
      b.style.cssText = "font:inherit;padding:2px 10px;cursor:pointer;";
      b.addEventListener("click", function () {
        langSet(lang);
        location.reload();
      });
      return b;
    };
    row.appendChild(mk("中文", "zh"));
    row.appendChild(document.createTextNode(" / "));
    row.appendChild(mk("English", "en"));
    host.insertBefore(row, host.firstChild);
    document.documentElement.setAttribute("data-pe-zh-switch", LANG);
  }

  function install() {
    var root = document.documentElement;
    try { installLangSwitch(); } catch (e) { document.documentElement.setAttribute("data-pe-zh-err2", "switch:" + (e && e.message)); }
    try { flush(root); } catch (e) { document.documentElement.setAttribute("data-pe-zh-err3", "flush:" + (e && e.message)); }
    var observer = new MutationObserver(function (records) {
      installLangSwitch();
      if (LANG === "en" || applying) return;
      // 只重扫发生变化的子树，避免每帧全树遍历
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        var target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        if (!target || (target.closest && target.closest(SKIP_SEL))) continue;
        if (r.type === "characterData") { trNode(r.target); continue; }
        flush(target);
      }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    window.addEventListener("load", function () { flush(root); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) flush(root); });
    window.PE_ZH_STATE = {
      lang: LANG,
      translate: translate,
      flush: function () { flush(root); },
      setLang: function (l) { langSet(l === "en" ? "en" : "zh"); location.reload(); },
      dictSize: Object.keys(DICT).length,
      patternCount: PATTERNS.length,
      switchMounted: !!document.querySelector('[data-i18n-ui="lang"]'),
    };
  }

  try {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", install, { once: true });
    } else {
      install();
    }
  } catch (err) {
    document.documentElement.setAttribute("data-pe-zh-err4", String((err && err.stack) || err));
  }
})();
