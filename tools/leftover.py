#!/usr/bin/env python3
"""Scan a dumped DOM for leftover English / mixed text nodes."""
import re, sys, json

path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/dom5.html"
limit = int(sys.argv[2]) if len(sys.argv) > 2 else 40
html = open(path, encoding="utf-8", errors="replace").read()
texts = re.findall(r">([^<>]+)<", html)

CJK = re.compile(r"[\u4e00-\u9fff]")
LATIN2 = re.compile(r"[A-Za-z]{2}")
SKIP = set(["AUTO", "NaN", "px", "Lv"])

seen, en, mixed = set(), [], []
for t in texts:
    s = " ".join(t.split())
    if not s or not LATIN2.search(s) or s in seen or s in SKIP:
        continue
    seen.add(s)
    (mixed if CJK.search(s) else en).append(s)

print("leftover unique: %d  EN: %d  MIXED: %d" % (len(seen), len(en), len(mixed)))
print("\n-- EN --")
for s in en[:limit]:
    print("-", s[:120])
print("\n-- MIXED --")
for s in mixed[:limit]:
    print("-", s[:120])
json.dump({"en": en, "mixed": mixed}, open("work/leftover.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
