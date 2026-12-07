// How often Says Who names the right original for a wrong citation. Uses the forward-test rows
// (.kit/live/*.jsonl), where the article's own URL is known: re-checks each answer whose cited link
// was not the original, and counts how often "The original:" is that article.
//   npx tsx --env-file=.env.local scripts/original-hit.mts ../.kit/live/sample.jsonl [out.jsonl]
import fs from "node:fs";
import { checkAnswer } from "../src/lib/check/run";
import { normalizeUrl, site } from "../src/lib/check/url";
import { hostsFor } from "../src/lib/check/match";

type Row = { outlet: string; original: string; cited: string | null; engineRight: boolean | null; answer: string };
const [file, out] = process.argv.slice(2);
const rows: Row[] = fs.readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
// Same article, any scheme or www: compare host + path.
const key = (u: string) => normalizeUrl(u).replace(/^https?:\/\//, "");
const isArticle = (u: string) => { try { return new URL(u).pathname.split("/").filter(Boolean).length >= 2; } catch { return false; } };
const seen = new Set<string>();
const cases = rows.filter((r) => r.cited && r.engineRight === false && isArticle(r.original) && !seen.has(r.cited) && seen.add(r.cited));
let wrong = 0, named = 0, right = 0;
const lines: string[] = [];
for (const r of cases) {
  const t = Date.now();
  const res = await checkAnswer(r.answer).catch((e) => ({ citations: [], error: String(e) }) as never);
  const c = res.citations.find((x) => key(x.link) === key(r.cited!));
  const verdict = c?.check.verdict ?? "not found";
  const found = c?.original?.link ?? null;
  // The same article: same path, on the outlet's own hosts (bbc.com and bbc.co.uk carry the same articles).
  const path = (u: string) => new URL(normalizeUrl(u)).pathname;
  const hosts = new Set([site(r.original), ...hostsFor(r.outlet).map(site)]);
  const hit = found ? key(found) === key(r.original) || (path(found) === path(r.original) && hosts.has(site(found))) : false;
  if (verdict === "wrong") { wrong++; if (found) named++; if (hit) right++; }
  const row = { outlet: r.outlet, cited: r.cited, original: r.original, verdict, found, hit, matchedBy: c?.original?.matchedBy ?? null, ms: Date.now() - t };
  lines.push(JSON.stringify(row));
  console.log(r.outlet.slice(0, 16).padEnd(17), verdict.padEnd(16), hit ? "HIT " : found ? "OTHER" : "none", found ?? "", `${row.ms} ms`);
}
console.log(`\nwrong citations: ${wrong}; an original named for ${named}; the known original named for ${right}`);
if (out) fs.writeFileSync(out, lines.join("\n") + "\n");
