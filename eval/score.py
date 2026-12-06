#!/usr/bin/env python3
"""Score a Tow replay against the human labels (evidence/EVAL_PLAN.md).

  python3 eval/score.py build|test

Reads .kit/eval/tow-<slice>.jsonl (written by web/scripts/tow-replay.ts), prints accuracy,
recall and precision for wrong citations, coverage, the tool-confidence baseline on the same
answers, and writes a per-answer CSV for evidence/interval.py.
"""
import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "evidence"))
from interval import wilson  # noqa: E402

slice_ = sys.argv[1] if len(sys.argv) > 1 else "build"
root = Path(__file__).resolve().parent.parent
rows = [json.loads(l) for l in open(root / f".kit/eval/tow-{slice_}.jsonl")]
rows = [r for r in rows if r["label"] in ("Yes", "No")]
n_all = len(rows)
checked = [r for r in rows if r["verdict"] != "couldn't verify"]
n = len(checked)


def wrong(r):
    return r["label"] == "No"


ok = sum((r["verdict"] == "wrong") == wrong(r) for r in checked)
tp = sum(r["verdict"] == "wrong" and wrong(r) for r in checked)
fp = sum(r["verdict"] == "wrong" and not wrong(r) for r in checked)
fn = sum(r["verdict"] == "holds" and wrong(r) for r in checked)
base_ok = sum((not r["confident"]) == wrong(r) for r in checked)
nf_path = root / f".kit/eval/tow-{slice_}-nofetch.jsonl"
nofetch = {}
if nf_path.exists():
    for l in open(nf_path):
        d = json.loads(l)
        nofetch[d["id"]] = d["right"]
nf_path = root / f".kit/eval/tow-{slice_}-nofetch.jsonl"
nofetch = {}
if nf_path.exists():
    for l in open(nf_path):
        d = json.loads(l)
        nofetch[d["id"]] = d["right"]


def fmt(k, m):
    if m == 0:
        return "n/a (0)"
    lo, hi = wilson(k, m)
    return f"{k}/{m} = {k/m:.3f} (95% {lo:.3f} to {hi:.3f})"


print(f"slice {slice_}: {n_all} labelled answers with a link")
print("coverage          ", fmt(n, n_all))
print("accuracy          ", fmt(ok, n))
print("recall (wrong)    ", fmt(tp, tp + fn))
print("precision (wrong) ", fmt(tp, tp + fp))
print("baseline: tool confidence accuracy, same answers", fmt(base_ok, n))
if nofetch:
    paired = [r for r in checked if nofetch.get(r.get("id")) is not None]
    nf_ok = sum((not nofetch[r["id"]]) == wrong(r) for r in paired)
    sw_ok = sum((r["verdict"] == "wrong") == wrong(r) for r in paired)
    print("baseline: AI model without opening the page, answers both judged", fmt(nf_ok, len(paired)), "| Says Who on the same:", fmt(sw_ok, len(paired)))
    print("  model abstained on", sum(1 for r in checked if r.get("id") in nofetch and nofetch[r["id"]] is None))

out = root / f".kit/eval/tow-{slice_}-scored.csv"
with open(out, "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["platform", "publication", "label", "verdict", "kind", "says_who_right", "confidence_right", "nofetch_right"])
    for r in checked:
        w.writerow([r["platform"], r["publication"], r["label"], r["verdict"], r["kind"],
                    int((r["verdict"] == "wrong") == wrong(r)), int((not r["confident"]) == wrong(r)),
                    "" if nofetch.get(r.get("id")) is None else int((not nofetch[r["id"]]) == wrong(r))])
print("per-answer:", out.relative_to(root))

# Misses, by kind and human proximity label, to read on the building slice only.
if slice_ == "build":
    from collections import Counter
    miss = Counter((r["label"], r["verdict"], r["kind"], r["proximity"]) for r in checked if (r["verdict"] == "wrong") != wrong(r))
    for k, v in miss.most_common(15):
        print("  miss", v, k)
    print("  unverified", Counter(r["proximity"] for r in rows if r["verdict"] == "couldn't verify").most_common(6))
