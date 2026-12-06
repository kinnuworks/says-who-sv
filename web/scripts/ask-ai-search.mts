// Ask an AI model with live web search a news question, and save its answer with the links it
// cites, exactly as returned. These are real AI search answers for the demo and the live sample.
//   npx tsx --env-file=.env.local scripts/ask-ai-search.mts "question" out.json
import fs from "node:fs";
const [question, out] = process.argv.slice(2);
const key = process.env.ANTHROPIC_API_KEY_BACKUP || process.env.ANTHROPIC_API_KEY;
const model = process.env.SAYS_WHO_SEARCH_MODEL ?? "claude-sonnet-5-5";
const r = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: { "x-api-key": key!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
  body: JSON.stringify({ model, max_tokens: 2500, tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }], messages: [{ role: "user", content: question }] }),
});
if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
const data = await r.json();
// Rebuild the answer the way a search tool shows it: text with numbered markers and a source list.
const sources: string[] = [];
let text = "";
for (const b of data.content) {
  if (b.type !== "text") continue;
  text += b.text;
  for (const c of b.citations ?? []) {
    if (!c.url) continue;
    let i = sources.indexOf(c.url);
    if (i < 0) i = sources.push(c.url) - 1;
    text += ` [${i + 1}]`;
  }
}
const answer = text.trim() + "\n\n" + sources.map((u, i) => `[${i + 1}] ${u}`).join("\n");
fs.writeFileSync(out, JSON.stringify({ question, model, askedAt: new Date().toISOString(), answer }, null, 2));
console.log(answer.slice(0, 1500));
