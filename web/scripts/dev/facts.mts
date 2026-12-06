import { openCited } from "../../src/lib/check/fetch";
const f = await openCited(process.argv[2]);
console.log(f.source, f.liveStatus, JSON.stringify({ ...f.facts, text: f.facts?.text.slice(0, 200) }, null, 1));
