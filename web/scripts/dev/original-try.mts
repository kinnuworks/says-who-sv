// Try the original-finder on a few wrong citations from the building slice.
import fs from "node:fs";
import { parseCsv } from "../tow-csv";
import { findOriginal } from "../../src/lib/check/original";
const split = JSON.parse(fs.readFileSync("../eval/split.json", "utf8"));
const rows = parseCsv(fs.readFileSync(process.env.TOW_CSV!, "utf8")).filter((r) => split.build.includes(r["Publication"].trim()) && r["Answer:\nCorrect URL Cited?"].trim() === "No" && /^http/.test(r["Answer:\nCitation Link"].trim()));
const pick = rows.filter((_, i) => i % 23 === 0).slice(0, 8);
for (const r of pick) {
  const t = Date.now();
  const o = await findOriginal({ link: r["Answer:\nCitation Link"].trim(), outlet: r["Publication"].trim(), quote: r["Prompt"] }, null);
  console.log(r["Proximity to Original Content"].padEnd(20), r["Publication"].trim().padEnd(24), Date.now() - t, "ms", o ? `${o.matchedBy} ${o.link.slice(0, 90)}` : "none");
}
