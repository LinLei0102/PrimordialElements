#!/usr/bin/env python3
"""Compare visible text of two DOM dumps (A/B regression for the English mode)."""
import re, sys, json

SYMBOL_ONLY = re.compile(r"^[^A-Za-z\u4e00-\u9fff]+$")

def normalize_numbers(s):
    # 游戏每帧都在涨数值，A/B 只关心文案本身
    return re.sub(r"\d+(?:\.\d+)?(?:[eE][+-]?\d+)?", "#", s)

def texts(path):
    h = open(path, encoding="utf-8", errors="replace").read()
    out = []
    for t in re.findall(r">([^<>]+)<", h):
        s = " ".join(t.split())
        if not s or SYMBOL_ONLY.match(s):
            continue          # 密文（八卦符号）每次刷新随机，不参与比对
        out.append(normalize_numbers(s))
    return out

a, b = texts(sys.argv[1]), texts(sys.argv[2])
# 允许的差异：语言切换行自身
ALLOW = ("语言：", "中文", "English")
sa = [t for t in a if not any(x in t for x in ALLOW)]
sb = [t for t in b if not any(x in t for x in ALLOW)]
import difflib
diff = [d for d in difflib.unified_diff(sa, sb, "original", "en-mode", lineterm="", n=0) if d.startswith(("+", "-")) and not d.startswith(("+++", "---"))]
print("text nodes: original=%d en-mode=%d" % (len(sa), len(sb)))
print("differing lines: %d" % len(diff))
for d in diff[:20]:
    print(d[:160])
