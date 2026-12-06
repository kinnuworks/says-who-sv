import { openCited } from "../../src/lib/check/fetch";
import { checkCitation } from "../../src/lib/check/match";
import fs from "node:fs";
const rows = fs.readFileSync("../.kit/eval/tow-build.jsonl","utf8").trim().split("\n").map(l=>JSON.parse(l));
void rows;
const links = process.argv.slice(2);
for (const l of links) {
  const t = Date.now(); const f = await openCited(l);
  const c = checkCitation({ link: l, outlet: "Los Angeles Times" }, f.facts);
  console.log(Date.now()-t, "ms", f.source, f.liveStatus, c.kind, c.verdict, c.outlet, f.facts?.publisher, "|", c.reasons.join("; "));
}
for (const bad of ["http://127.0.0.1:3000/x", "file:///etc/passwd", "http://169.254.169.254/latest"]) console.log(bad, (await openCited(bad)).note);
