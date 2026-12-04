#!/usr/bin/env python3
"""Extract display-text candidates from the Primordial Elements source.

Reads index.html and scripts/*.js, strips comments, collects string
literals and HTML text nodes / display attributes, then writes:
  work/strings.json   - every candidate with file/line/column
  work/summary.txt    - counts per file and per heuristic bucket
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = ROOT  # 游戏本体就在仓库根目录
OUT = os.path.join(ROOT, "work")

DISPLAY_ATTRS = ("title", "placeholder", "aria-label", "alt", "content")
SKIP_PREFIX = ("assets/", "http://", "https://", "data:image")

def lex_js(src):
    """Yield (line, raw) for every string literal, skipping comments."""
    i, n, line = 0, len(src), 1
    out = []
    while i < n:
        c = src[i]
        if c == "\n":
            line += 1; i += 1; continue
        if c == "/" and i + 1 < n and src[i+1] == "/":
            while i < n and src[i] != "\n": i += 1
            continue
        if c == "/" and i + 1 < n and src[i+1] == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i+1] == "/"):
                if src[i] == "\n": line += 1
                i += 1
            i += 2
            continue
        if c in "'\"\"`":
            q = c; start_line = line; i += 1; buf = []
            while i < n and src[i] != q:
                if src[i] == "\\" and i + 1 < n:
                    nxt = src[i+1]
                    buf.append({"n": "\n", "t": "\t", "'": "'", '"': '"', "`": "`", "\\": "\\", "$": "$"}.get(nxt, "\\" + nxt))
                    if nxt == "\n": line += 1
                    i += 2; continue
                if src[i] == "\n": line += 1
                buf.append(src[i]); i += 1
            i += 1
            out.append((start_line, "".join(buf), q))
            continue
        i += 1
    return out

def lex_html(src):
    out = []
    for m in re.finditer(r">([^<>]+)<", src):
        text = m.group(1).strip()
        if text:
            out.append((src.count("\n", 0, m.start(1)) + 1, text))
    for m in re.finditer(r'\b(' + "|".join(DISPLAY_ATTRS) + r')="([^"]*)"', src):
        val = m.group(2).strip()
        if val:
            out.append((src.count("\n", 0, m.start(2)) + 1, val))
    return out

def looks_like_text(s):
    if not s or not re.search(r"[A-Za-z]", s):
        return False
    if len(s) < 2:
        return False
    if s.startswith(SKIP_PREFIX):
        return False
    if "\\" in s or s.startswith("(") or s.startswith("var("):
        return False
    return True

def main():
    os.makedirs(OUT, exist_ok=True)
    items, per_file = [], {}
    html = open(os.path.join(SRC, "index.html"), encoding="utf-8").read()
    for line, text in lex_html(html):
        if looks_like_text(text):
            items.append({"f": "index.html", "l": line, "k": "html", "t": text})
    for name in sorted(os.listdir(os.path.join(SRC, "scripts"))):
        if not name.endswith(".js"):
            continue
        path = os.path.join(SRC, "scripts", name)
        src = open(path, encoding="utf-8").read()
        for line, raw, q in lex_js(src):
            if looks_like_text(raw):
                items.append({"f": "scripts/" + name, "l": line, "k": "js" + ("/tmpl" if q == "`" else ""), "t": raw})
    for it in items:
        per_file[it["f"]] = per_file.get(it["f"], 0) + 1
    uniq = {}
    for it in items:
        uniq.setdefault(it["t"], []).append(it["f"] + ":" + str(it["l"]))
    has_space = sum(1 for s in uniq if " " in s)
    single = len(uniq) - has_space
    with open(os.path.join(OUT, "strings.json"), "w", encoding="utf-8") as fh:
        json.dump({"generated_from": "PE@19d34a1", "items": items}, fh, ensure_ascii=False, indent=1)
    with open(os.path.join(OUT, "summary.txt"), "w", encoding="utf-8") as fh:
        fh.write("total candidates: %d\nunique: %d\nwith-space: %d\nsingle-word: %d\n\n" % (len(items), len(uniq), has_space, single))
        for f, c in sorted(per_file.items(), key=lambda kv: -kv[1]):
            fh.write("%6d  %s\n" % (c, f))
    print("total=%d unique=%d with_space=%d single=%d" % (len(items), len(uniq), has_space, single))
    for f, c in sorted(per_file.items(), key=lambda kv: -kv[1])[:8]:
        print("%6d  %s" % (c, f))

if __name__ == "__main__":
    main()
