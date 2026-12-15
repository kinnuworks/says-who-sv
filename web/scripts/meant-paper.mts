// Rung 5 measurement: for each wrong paper citation in a stored run, the paper it probably meant.
// Usage: npx tsx scripts/meant-paper.mts <run.jsonl> <out.json>
import fs from "node:fs";
import { findMeantPaper, readScholarClaim, workIdFromLink } from "../src/lib/check/scholar";

const [inp, out] = process.argv.slice(2);
const rows: unknown[] = [];
for (const line of fs.readFileSync(inp, "utf8").trim().split("\n")) {
  for (const c of JSON.parse(line).result.citations) {
    if (c.check.verdict !== "wrong") continue;
    const id = workIdFromLink(c.link);
    const meant = await findMeantPaper(readScholarClaim(c.sentence), c.sentence, id?.kind === "doi" ? id.doi : null);
    rows.push({ sentence: c.sentence, link: c.link, meant });
    if (meant) console.log(`${c.sentence.slice(0, 70)}\n   -> ${meant.title} (${meant.year}) ${meant.authors[0]} ${meant.link}`);
  }
}
fs.writeFileSync(out, JSON.stringify(rows, null, 1));
console.log(`wrong ${rows.length}; suggested ${rows.filter((r) => (r as { meant: unknown }).meant).length}`);
