#!/usr/bin/env python3
"""Merge translator drafts (zh/draft/*.json) into the runtime dict + template rules.

- Plain entries -> exact dictionary keys (whitespace-collapsed).
- Entries containing placeholder templates -> anchored regex rules so they can be
  matched against RENDERED text; placeholder order must line up 1:1.
"""
import glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOLLAR = chr(36)
PH_OPEN = DOLLAR + "{"
OUT_DIR = os.path.join(ROOT, "zh")
OUT_DICT = os.path.join(OUT_DIR, "dict", "09-merged-drafts.js")
OUT_PAT = os.path.join(OUT_DIR, "zh-patterns-merged.js")
REPORT = os.path.join(ROOT, "work", "merge-report.txt")

# 译稿口径统一（合并前对中文值做的机械修正）
REPL = [
    ("exp/sec", "经验/秒"),
    ("exp", "经验"),
]

def tidy(zh):
    """只对占位符之外的文本做口径替换，占位符内部是 JS 代码，不能动。"""
    parts, _ = split_ph(zh)
    for i in range(0, len(parts), 2):
        for a, b in REPL:
            parts[i] = parts[i].replace(a, b)
    return "".join(parts)

def split_ph(s):
    """Split on placeholder templates honouring nested braces."""
    out, i, n, buf, cnt = [], 0, len(s), "", 0
    while i < n:
        if s.startswith(PH_OPEN, i):
            depth, j = 1, i + 2
            while j < n and depth:
                if s[j] == "{":
                    depth += 1
                elif s[j] == "}":
                    depth -= 1
                j += 1
            out.append(buf)
            buf = ""
            out.append(s[i:j])
            cnt += 1
            i = j
            continue
        buf += s[i]
        i += 1
    out.append(buf)
    return out, cnt

def norm(s):
    return " ".join(s.split())

def to_rule(en, zh):
    en_parts, n_en = split_ph(en)
    zh_parts, n_zh = split_ph(zh)
    if n_en != n_zh:
        return None, "placeholders %d vs %d" % (n_en, n_zh)
    body = ""
    for i, part in enumerate(en_parts):
        if i % 2:
            body += "(.+?)"
        else:
            body += re.escape(part).replace("/", "\\/")
    repl, k = "", 0
    for i, part in enumerate(zh_parts):
        if i % 2:
            k += 1
            repl += DOLLAR + str(k)
        else:
            repl += part
    return "^" + body + DOLLAR, repl

def main():
    plain, rules, conflicts, notes = {}, [], [], []
    drafts = sorted(glob.glob(os.path.join(ROOT, "zh", "draft", "*.json")))
    for d in drafts:
        data = json.load(open(d, encoding="utf-8"))
        for en, zh in data.items():
            if not isinstance(zh, str) or not zh.strip():
                continue
            zh = tidy(zh)
            if en == zh:
                notes.append("same: " + en[:70])
                continue
            if "<br>" in en:
                ep, zp = en.split("<br>"), zh.split("<br>")
                if len(ep) == len(zp):
                    for a, b in zip(ep, zp):
                        ka, vb = norm(a), b.strip()
                        if ka and vb and ka != vb:
                            if ka in plain and plain[ka] != vb:
                                conflicts.append("%s -> %r vs %r" % (ka, plain[ka], vb))
                            plain[ka] = vb
                else:
                    notes.append("br-mismatch: " + en[:70])
                continue
            if PH_OPEN in en:
                pat, repl = to_rule(en, zh)
                if pat:
                    rules.append((pat, repl))
                else:
                    notes.append("%s :: %s" % (repl, en[:70]))
                continue
            k = norm(en)
            if k in plain and plain[k] != zh.strip():
                conflicts.append("%s -> %r vs %r" % (k, plain[k], zh.strip()))
                continue
            plain[k] = zh.strip()

    os.makedirs(os.path.dirname(OUT_DICT), exist_ok=True)
    items = sorted(plain.items(), key=lambda kv: -len(kv[0]))
    with open(OUT_DICT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("/* 汉化词典 · 译稿合并（自动生成；改 zh/draft/*.json 后重跑 tools/merge_draft.py） */\n")
        fh.write("window.PE_ZH = Object.assign(window.PE_ZH || {}, {\n")
        for i, (k, v) in enumerate(items):
            fh.write("  %s: %s%s\n" % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False),
                                        "," if i < len(items) - 1 else ""))
        fh.write("});\n")

    rules.sort(key=lambda r: -len(r[0]))
    with open(OUT_PAT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("/* 汉化规则 · 由译稿模板自动生成（勿手改） */\n")
        fh.write("window.PE_ZH_PATTERNS = (window.PE_ZH_PATTERNS || []).concat([\n")
        for i, (pat, repl) in enumerate(rules):
            fh.write("  [/%s/, %s]%s\n" % (pat, json.dumps(repl, ensure_ascii=False),
                                            "," if i < len(rules) - 1 else ""))
        fh.write("]);\n")

    with open(REPORT, "w", encoding="utf-8") as fh:
        fh.write("drafts=%d plain=%d rules=%d conflicts=%d notes=%d\n\n" % (
            len(drafts), len(plain), len(rules), len(conflicts), len(notes)))
        for c in conflicts:
            fh.write("CONFLICT " + c + "\n")
        for n in notes:
            fh.write("NOTE " + n + "\n")
    print("drafts=%d plain=%d rules=%d conflicts=%d notes=%d" % (len(drafts), len(plain), len(rules), len(conflicts), len(notes)))
    for c in conflicts[:12]:
        print("CONFLICT", c)

if __name__ == "__main__":
    main()
