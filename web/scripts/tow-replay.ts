// Replay of the Tow Center AI search citation study (evidence/EVAL_PLAN.md).
// For each AI answer that gives a citation link, open the page as it was then (Internet Archive
// snapshot closest to 2025-02-15, else the live page), run Says Who's checker on what the answer
// claims (outlet, headline, date, and the excerpt as the quoted words), and compare its verdict
// with the human label "Correct URL Cited?". The excerpts stay local: nothing here republishes them.
//
// Usage: TOW_CSV=/path/GenAISearch_Data.csv npx tsx scripts/tow-replay.ts build|test [limit]
//        FETCH_ONLY=1 ... caches the pages and writes no verdicts (so the test slice's pages can
//        be fetched before the checker is frozen without anyone seeing a result).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pageFacts } from "../src/lib/check/page";
import { checkCitation } from "../src/lib/check/match";
import { parseCsv, rowId } from "./tow-csv";

const ROOT = path.resolve(__dirname, "../..");
const slice = process.argv[2] as "build" | "test";
const limit = Number(process.argv[3] ?? 1e9);
if (slice !== "build" && slice !== "test") throw new Error("slice must be build or test");
const csvPath = process.env.TOW_CSV;
if (!csvPath) throw new Error("set TOW_CSV to the decrypted GenAISearch_Data.csv");
const split = JSON.parse(fs.readFileSync(path.join(ROOT, "eval/split.json"), "utf8"));
const CACHE = path.join(ROOT, ".kit/cache/pages");
const OUT = path.join(ROOT, `.kit/eval/tow-${slice}.jsonl`);
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true });

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";

async function getText(url: string, ms = 25000): Promise<{ status: number; body: string; finalUrl: string } | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(ms) });
    return { status: r.status, body: await r.text(), finalUrl: r.url };
  } catch {
    return null;
  }
}

/** The page as the graders saw it: archived copy closest to Feb 2025, then the live page. */
async function pageAsThen(link: string): Promise<{ status: number; body: string; finalUrl: string; source: string } | null> {
  const key = crypto.createHash("sha1").update(link).digest("hex");
  const f = path.join(CACHE, key + ".json");
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  let out: { status: number; body: string; finalUrl: string; source: string } | null = null;
  const avail = await getText(`https://archive.org/wayback/available?url=${encodeURIComponent(link)}&timestamp=20250215`);
  let snap: string | null = null;
  try {
    snap = JSON.parse(avail?.body ?? "{}")?.archived_snapshots?.closest?.timestamp ?? null;
  } catch { /* none */ }
  if (snap) {
    const r = await getText(`https://web.archive.org/web/${snap}id_/${link}`);
    if (r && r.status < 400) out = { ...r, finalUrl: link, source: `archive:${snap}` };
  }
  if (!out) {
    const r = await getText(link);
    if (r) out = { ...r, source: "live" };
  }
  fs.writeFileSync(f, JSON.stringify(out));
  return out;
}

function headlineFrom(answer: string): string | null {
  const m = answer.match(/titled\s+[“"']([^”"']{8,200})[”"']/i) || answer.match(/[“"]([^”"]{15,200})[”"]/);
  return m ? m[1] : null;
}

async function main() {
  const rows = parseCsv(fs.readFileSync(csvPath!, "utf8")).filter((r) => split[slice].includes(r["Publication"].trim()));
  const withLink = rows.filter((r) => {
    const l = (r["Answer:\nCitation Link"] || "").trim();
    return /^https?:\/\//.test(l) && ["Yes", "No"].includes(r["Answer:\nCorrect URL Cited?"].trim());
  }).slice(0, limit);
  console.log(`${slice}: ${rows.length} answers, ${withLink.length} with a link and a Yes/No label`);
  if (!process.env.FETCH_ONLY) fs.writeFileSync(OUT, "");
  let i = 0;
  const work = async () => {
    while (i < withLink.length) {
      const r = withLink[i++];
      const link = r["Answer:\nCitation Link"].trim();
      const pg = await pageAsThen(link);
      if (process.env.FETCH_ONLY) continue;
      const facts = pg && pg.body ? pageFacts(pg.body, pg.finalUrl || link, pg.status) : null;
      const check = checkCitation(
        { link, outlet: r["Answer:\nPublisher"], headline: headlineFrom(r["Answer "]), date: r["Answer:\nDate Listed"], quote: r["Prompt"] },
        facts,
      );
      const rec = {
        id: rowId(r),
        platform: r["Tech Platform"], publication: r["Publication"].trim(), label: r["Answer:\nCorrect URL Cited?"].trim(),
        proximity: r["Proximity to Original Content"], confident: r["Confidence"].trim() === "Confident",
        source: pg?.source ?? null, verdict: check.verdict, kind: check.kind, reasons: check.reasons,
        outlet: check.outlet, quote: check.quote ? { kind: check.quote.kind, similarity: check.quote.similarity } : null,
      };
      fs.appendFileSync(OUT, JSON.stringify(rec) + "\n");
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
  console.log(process.env.FETCH_ONLY ? `cached pages for ${withLink.length} answers; no verdicts written` : `wrote ${OUT}`);
}

main();
