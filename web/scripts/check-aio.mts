// Check the citations read from real Google AI Overviews by the extension's extractor
// (.kit/aio/*.json: {q, at, cites: [{s: sentence, l: link}]}) with the same checker the
// extension calls, and tally the verdicts.
//   npx tsx --env-file=.env.local scripts/check-aio.mts ../.kit/aio ../.kit/eval/aio-checked.jsonl
import fs from "node:fs";
import path from "node:path";
import { checkCitations } from "../src/lib/check/run";

const [dir, out] = process.argv.slice(2);
const lines: string[] = [];
const tally: Record<string, number> = {};
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const a = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const res = await checkCitations(a.cites.map((c: { s: string; l: string }) => ({ sentence: c.s, link: c.l })));
  for (const c of res.citations) {
    const key = c.check.verdict === "wrong" ? `wrong: ${c.check.kind}${c.check.outlet === "no" ? " (other outlet)" : ""}` : c.check.verdict;
    tally[key] = (tally[key] ?? 0) + 1;
    lines.push(JSON.stringify({ file: f, q: a.q, at: a.at, sentence: c.sentence, link: c.link, outlet: c.outlet, readBy: c.readBy, verdict: c.check.verdict, kind: c.check.kind, reasons: c.check.reasons, support: c.support.verdict, supportWhy: c.support.why, original: c.original?.link ?? null }));
    console.log(f, c.check.verdict.padEnd(16), c.check.kind.padEnd(8), (c.outlet ?? "-").slice(0, 22).padEnd(23), c.support.verdict.padEnd(14), c.link.slice(0, 70), "|", c.check.reasons.join("; ").slice(0, 120));
  }
}
console.log("\n", res2(tally));
function res2(t: Record<string, number>) { return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(", "); }
fs.writeFileSync(out, lines.join("\n") + "\n");
