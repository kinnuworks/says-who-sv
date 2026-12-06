#!/usr/bin/env bash
# The checks that prove this project works: tests, typecheck, and the end-to-end script
# that walks the demo path in a real browser against the real API, recording a screen
# video of it. Exits non-zero when anything fails.
#
# Keep it fast enough to run often (a few minutes at most), stop any server it starts
# before it exits, and never make a check pass by skipping, weakening or special-casing it.
set -euo pipefail
cd "$(dirname "$0")"

# Checker library: unit tests for every verdict (quote exact/altered/absent, outlet, copy,
# error page, homepage, same-site hosts, republished stories, citation extraction).
(cd web && npx vitest run --reporter=dot)
# Types across the app, the API route and the scripts.
(cd web && npx tsc --noEmit -p .)

# Demo path in a real browser against the real checker (live page fetches, the real AI model),
# with a screen video of each run in .kit/e2e-results/ (the latest is the rough cut).
(cd web && npx playwright test --reporter=line)

# Evidence labels: once evidence/EVAL_PLAN.md exists, the public text (README, submission text,
# video script) must label every evidence claim for its kind.
if [ -f evidence/EVAL_PLAN.md ] && [ -f evidence_lint.py ]; then
  python3 -I evidence_lint.py
fi

echo "check.sh: unit tests, types and the browser demo path pass"
