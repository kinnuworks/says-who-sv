#!/usr/bin/env python3
"""Score the forward test (.kit/live/sample.jsonl, or the file given): engine accuracy and Says Who's agreement.
Rows are re-judged with the rule in web/scripts/live-sample.mts: the original is the outlet's own
page; a copy on another site is wrong even if its canonical tag points back."""
import json, sys
from pathlib import Path
from urllib.parse import urlparse
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "evidence"))
from interval import wilson

def site(u):
    h = urlparse(u).hostname or ""
    h = h.removeprefix("www.").removeprefix("amp.")
    parts = h.split(".")
    import re
    return ".".join(parts[-3:] if re.search(r"\.(co|com|org|net|gov|ac|edu)\.[a-z]{2}$", h) else parts[-2:])

rows, seen = [], set()
SAMPLE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / ".kit/live/sample.jsonl"
for l in open(SAMPLE):
    r = json.loads(l)
    if r["original"] in seen:
        continue  # an article sampled twice counts once
    seen.add(r["original"])
    rows.append(r)
for r in rows:
    if r["cited"] and r["engineRight"] and site(r["cited"]) != site(r["original"]):
        r["engineRight"] = False
linked = [r for r in rows if r["cited"]]
def fmt(k, n):
    lo, hi = wilson(k, n)
    return f"{k}/{n} = {k/n:.2f} (95% {lo:.2f} to {hi:.2f})"
print("answers:", len(rows), "| gave a link:", len(linked), "| model:", rows[0]["model"] if rows else "-")
print("engine cited the original article:", fmt(sum(r["engineRight"] for r in linked), len(linked)))
checked = [r for r in linked if r["verdict"] != "couldn't verify"]
agree = sum((r["verdict"] == "holds") == r["engineRight"] for r in checked)
wrong = [r for r in checked if not r["engineRight"]]
print("Says Who checked:", fmt(len(checked), len(linked)))
print("Says Who agrees with the known answer:", fmt(agree, len(checked)))
if wrong: print("recall of wrong citations:", fmt(sum(r["verdict"] == "wrong" for r in wrong), len(wrong)))
for r in checked:
    if (r["verdict"] == "holds") != r["engineRight"]:
        print("  disagree:", r["outlet"], "engine", "right" if r["engineRight"] else "wrong", "| says who", r["verdict"], "|", r["cited"][:70], "|", "; ".join(r["reasons"])[:120])
