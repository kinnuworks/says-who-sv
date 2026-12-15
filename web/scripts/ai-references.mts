// Real AI references (evidence/EVAL_PLAN.md, 15 Dec, measurement 2): ask two open-weight AI
// models, without web search, for five peer-reviewed sources with DOI links on each of 8 fixed
// student essay topics, and run every answer through Says Who exactly as the web app does.
//   npx tsx --env-file=.env.local scripts/ai-references.mts ../evidence/ai-references.jsonl
import fs from "node:fs";
import { findCitations } from "../src/lib/check/extract";
import { checkCitations } from "../src/lib/check/run";

const TOPICS = [
  "sleep and memory in students",
  "microplastics in drinking water",
  "remote work and productivity",
  "social media and teen anxiety",
  "lithium-ion battery recycling",
  "intermittent fasting and weight loss",
  "urban heat islands",
  "misinformation correction",
];
const HELD_OUT = [
  "caffeine and exam performance",
  "plant-based diets and heart health",
  "noise pollution and learning",
  "video games and attention",
  "air pollution and dementia",
  "mindfulness and stress in students",
  "electric scooter injuries",
  "bilingualism and executive function",
];
const ROUND3 = [
  "coral reef bleaching",
  "music training and IQ",
  "standing desks and back pain",
  "homework and grades",
  "blue light and sleep",
  "four-day work week",
  "school start times",
  "vaccine hesitancy messaging",
];
const MODELS = ["openai/gpt-oss-120b", "google/gemma-3-27b-it"];
// RECHECK=<file>: re-check stored answers without asking again. TOPICS=heldout: the held-out topics.
const recheck = process.env.RECHECK;
const topics = process.env.TOPICS === "heldout" ? HELD_OUT : process.env.TOPICS === "round3" ? ROUND3 : TOPICS;
const out = process.argv[2] ?? "ai-references.jsonl";
const prompt = (t: string) =>
  `I'm writing a university essay on ${t}. Give me five peer-reviewed sources with working DOI links. Write one sentence per source in the form 'Author et al. (Year) found ... [n].' and then list the links as '[n] https://doi.org/...'.`;

async function ask(model: string, topic: string): Promise<string> {
  const r = await fetch("https://api.studio.nebius.com/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.NEBIUS_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model, temperature: 0, max_tokens: 4000, messages: [{ role: "user", content: prompt(topic) }] }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!r.ok) throw new Error(`${model}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  return (d.choices[0].message.content as string | null) ?? ""; // a model can return no text at all; recorded as such
}

// Resume: a (model, topic) already in the output file is not asked again.
const done = new Set(fs.existsSync(out) && !recheck ? fs.readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map((l) => { const r = JSON.parse(l); return `${r.model}|${r.topic}`; }) : []);
if (recheck || done.size === 0) fs.writeFileSync(out, "");
if (recheck) {
  for (const line of fs.readFileSync(recheck, "utf8").trim().split("\n")) {
    const row = JSON.parse(line);
    const cites = findCitations(row.answer);
    const result = await checkCitations(cites);
    fs.appendFileSync(out, JSON.stringify({ ...row, recheckedAt: new Date().toISOString(), result }) + "\n");
    console.error(`${row.model} | ${row.topic}: ${cites.length} citations; wrong ${result.summary.wrong}, holds ${result.summary.holds}, unverified ${result.summary.unverified}`);
  }
  process.exit(0);
}
for (const model of MODELS)
  for (const topic of topics) {
    if (done.has(`${model}|${topic}`)) continue;
    const answer = await ask(model, topic);
    const cites = findCitations(answer);
    const result = await checkCitations(cites);
    fs.appendFileSync(out, JSON.stringify({ model, topic, askedAt: new Date().toISOString(), answer, result }) + "\n");
    console.error(`${model} | ${topic}: ${cites.length} citations; wrong ${result.summary.wrong}, holds ${result.summary.holds}, unverified ${result.summary.unverified}`);
  }
