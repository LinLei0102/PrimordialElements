#!/usr/bin/env python3
"""Filter the extracted candidates down to human-readable display text and
split them into per-module translation slices under work/slices/."""
import json, os, re, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, "work")
SLICES = os.path.join(WORK, "slices")

CODEY = re.compile(r"^(?:[a-z0-9_\-]+|[A-Z0-9_]+)$")
CSSY = re.compile(r"^(?:[#.\[]|\d|var\(|rgba?|cubic|ease|linear|translate|rotate|scale|opacity|transform|filter|blur|duration)")
FILEY = re.compile(r"^(?:assets|scripts|style|index)|\.(?:js|css|svg|png|jpg|html|txt)$")

def confidence(s, kind):
    if not re.search(r"[A-Za-z]", s):
        return None
    if FILEY.search(s) or CSSY.match(s):
        return None
    if " " in s or "\n" in s or "<br>" in s:
        return "high"
    if re.search(r"[A-Z]", s):          # single-word label: Energy, AUTO, CATACLYSM
        return "high"
    if re.search(r"[:!?,.]$", s):
        return "med"
    if kind == "html":
        return "high"
    return "low"                         # bare lowercase word / identifier lookalike

def main():
    data = json.load(open(os.path.join(WORK, "strings.json"), encoding="utf-8"))
    per = collections.OrderedDict()
    for it in data["items"]:
        key = it["t"]
        conf = confidence(key, it["k"])
        if not conf:
            continue
        e = per.setdefault(key, {"t": key, "conf": conf, "refs": []})
        if conf == "high":
            e["conf"] = "high"
        e["refs"].append("%s:%d" % (it["f"], it["l"]))
    os.makedirs(SLICES, exist_ok=True)
    modules = collections.OrderedDict()
    for t, e in per.items():
        first = e["refs"][0].split(":")[0]
        mod = "index" if first == "index.html" else first.split("/")[-1].replace(".js", "")
        modules.setdefault(mod, []).append({"t": t, "conf": e["conf"], "at": e["refs"][0], "n": len(e["refs"])})
    total_high = 0
    with open(os.path.join(WORK, "unique.json"), "w", encoding="utf-8") as fh:
        json.dump(list(per.values()), fh, ensure_ascii=False, indent=1)
    for mod, items in modules.items():
        high = [i for i in items if i["conf"] == "high"]
        total_high += len(high)
        with open(os.path.join(SLICES, mod + ".json"), "w", encoding="utf-8") as fh:
            json.dump(high, fh, ensure_ascii=False, indent=1)
        print("%-14s high=%-4d all=%-4d" % (mod, len(high), len(items)))
    print("TOTAL high-confidence:", total_high, " modules:", len(modules))

if __name__ == "__main__":
    main()
