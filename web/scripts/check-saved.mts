// Run the full check on a saved AI answer and save the result next to it.
//   npx tsx --env-file=.env.local scripts/check-saved.mts ../.kit/demo/la-fires.json
import fs from "node:fs";
import { checkAnswer } from "../src/lib/check/run";
const file = process.argv[2];
const saved = JSON.parse(fs.readFileSync(file, "utf8"));
const t = Date.now();
const result = await checkAnswer(saved.answer);
fs.writeFileSync(file.replace(/\.json$/, ".checked.json"), JSON.stringify({ ...saved, result }, null, 2));
console.log(`${result.citations.length} citations in ${Date.now() - t} ms`, result.summary);
for (const c of result.citations) console.log(c.check.verdict.padEnd(16), c.check.kind.padEnd(10), (c.outlet ?? "-").slice(0, 28).padEnd(28), c.check.link.slice(0, 70), "|", c.check.reasons.join("; ").slice(0, 160));
