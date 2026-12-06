import fs from "node:fs";
import { parseCsv } from "../tow-csv";
import { openCited } from "../../src/lib/check/fetch";
import { checkCitation } from "../../src/lib/check/match";
const split = JSON.parse(fs.readFileSync("../eval/split.json", "utf8"));
const rows = parseCsv(fs.readFileSync(process.env.TOW_CSV!, "utf8")).filter((r) => split.build.includes(r["Publication"].trim()) && r["Answer:\nCorrect URL Cited?"].trim() === "No" && /^http/.test(r["Answer:\nCitation Link"].trim()));
const r = rows[0];
for (const q of [`"${r["Prompt"].split(/\s+/).slice(0, 25).join(" ")}"`, r["Prompt"].split(/\s+/).slice(0, 25).join(" ")]) {
  const res = await fetch("https://api.tavily.com/search", { method: "POST", headers: { Authorization: `Bearer ${process.env.TAVILY_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ query: q + " Los Angeles Times", max_results: 8, search_depth: "advanced" }) });
  const d = await res.json();
  console.log(res.status, (d.results ?? []).map((x: { url: string }) => x.url));
  for (const u of (d.results ?? []).map((x: { url: string }) => x.url).slice(0, 3)) {
    const f = await openCited(u);
    const c = checkCitation({ link: u, outlet: "Los Angeles Times", quote: r["Prompt"] }, f.facts);
    console.log("  ", f.source, f.liveStatus, c.verdict, c.kind, c.quote?.kind, c.quote?.similarity, c.reasons.slice(0, 2).join("; ").slice(0, 120));
  }
}
