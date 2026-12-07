// What the AI model adds when reading an answer: who each sentence credits as its source and
// which words it quotes, compared with the pattern reader that runs without it. Run on the five
// real AI search answers on the first page; prints every sentence where the two readings differ.
//   npx tsx --env-file=.env.local scripts/reading-ablation.mts
import fs from "node:fs";
import { findCitations, readClaims } from "../src/lib/check/extract";
const files = ["example", "climate", "measles", "euai", "housing"].map((f) => `src/demo/${f}.json`);
let n = 0, modelOutlet = 0, patternOutlet = 0, modelQuote = 0, patternQuote = 0;
const diffs: unknown[] = [];
for (const f of files) {
  const { answer } = JSON.parse(fs.readFileSync(f, "utf8"));
  const cites = findCitations(answer).slice(0, 15);
  const [m, p] = await Promise.all([readClaims(cites), readClaims(cites, "")]);
  cites.forEach((c, i) => {
    n++;
    if (m[i].outlet) modelOutlet++;
    if (p[i].outlet) patternOutlet++;
    if (m[i].quote) modelQuote++;
    if (p[i].quote) patternQuote++;
    if ((m[i].outlet ?? "") !== (p[i].outlet ?? "") || (m[i].quote ?? "") !== (p[i].quote ?? ""))
      diffs.push({ file: f, sentence: c.sentence.slice(0, 220), model: { outlet: m[i].outlet, quote: m[i].quote?.slice(0, 60), readBy: m[i].readBy }, patterns: { outlet: p[i].outlet, quote: p[i].quote?.slice(0, 60) } });
  });
}
fs.writeFileSync("../.kit/eval/reading-ablation.json", JSON.stringify(diffs, null, 1));
console.log(JSON.stringify({ sentences: n, modelOutlet, patternOutlet, modelQuote, patternQuote, differ: diffs.length }));
