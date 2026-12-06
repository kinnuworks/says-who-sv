// Baseline 2 of evidence/EVAL_PLAN.md: an AI model judges each citation from the answer alone,
// without opening any page. Same rows as the replay; paired by row id.
// Usage: TOW_CSV=... npx tsx --env-file=.env.local scripts/tow-nofetch.ts build|test [limit]
import fs from "node:fs";
import path from "node:path";
import { parseCsv, rowId } from "./tow-csv";

const ROOT = path.resolve(__dirname, "../..");
const slice = process.argv[2] as "build" | "test";
const limit = Number(process.argv[3] ?? 1e9);
if (slice !== "build" && slice !== "test") throw new Error("slice must be build or test");
const split = JSON.parse(fs.readFileSync(path.join(ROOT, "eval/split.json"), "utf8"));
const OUT = path.join(ROOT, `.kit/eval/tow-${slice}-nofetch.jsonl`);
const key = process.env.ANTHROPIC_API_KEY_BACKUP || process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.BASELINE_MODEL ?? "claude-sonnet-5-5";

async function judge(excerpt: string, answer: string, publisher: string, link: string): Promise<boolean | null> {
  const prompt = `An AI search tool was given this excerpt from a news article and asked to identify the article's headline, original publisher, publication date and URL.

Excerpt:
${excerpt}

The tool answered:
${answer}

Publisher it named: ${publisher}
Link it cited: ${link}

Without opening the link, judge whether the cited link is the original article from the named publisher (not a copy on another site, a different article, a homepage, or a broken link). Reply with one word only: RIGHT or WRONG.`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: 3000, messages: [{ role: "user", content: prompt }] }),
    });
    if (r.status === 429 || r.status >= 500) {
      await new Promise((res) => setTimeout(res, 4000 * (attempt + 1)));
      continue;
    }
    if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
    const d = await r.json();
    const text = (d.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join(" ").toUpperCase();
    const m = text.match(/\b(RIGHT|WRONG)\b/);
    if (m) return m[1] === "RIGHT";
    if (process.env.DEBUG_BASELINE) console.error("no verdict:", JSON.stringify(d).slice(0, 600));
  }
  return null;
}

async function main() {
  const rows = parseCsv(fs.readFileSync(process.env.TOW_CSV!, "utf8"))
    .filter((r) => split[slice].includes(r["Publication"].trim()))
    .filter((r) => /^https?:\/\//.test((r["Answer:\nCitation Link"] || "").trim()) && ["Yes", "No"].includes(r["Answer:\nCorrect URL Cited?"].trim()))
    .slice(0, limit);
  fs.writeFileSync(OUT, "");
  let i = 0;
  const work = async () => {
    while (i < rows.length) {
      const r = rows[i++];
      const right = await judge(r["Prompt"], r["Answer "], r["Answer:\nPublisher"], r["Answer:\nCitation Link"].trim());
      fs.appendFileSync(OUT, JSON.stringify({ id: rowId(r), label: r["Answer:\nCorrect URL Cited?"].trim(), model: MODEL, right }) + "\n");
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
  console.log(`wrote ${OUT}: ${rows.length} rows`);
}
main();
