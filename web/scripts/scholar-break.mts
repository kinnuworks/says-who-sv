// Scholarly break test (evidence/EVAL_PLAN.md, 15 Dec, measurement 1): 60 real works drawn from
// OpenAlex with a fixed seed, five citations built from each work's real record (one right, four
// wrong), every one run through Says Who's live checker, and the "DOI resolves" baseline beside it.
// Nothing is mocked: the records, the DOI registry and the checker's lookups are all live.
//   npx tsx --env-file=.env.local scripts/scholar-break.mts ../evidence/scholar-break.jsonl   (SEED=20261216 for the held-out draw)
import fs from "node:fs";
import { checkCitations } from "../src/lib/check/run";
import { doiRegistered, familyKey, fromOpenAlex, liveScholarDeps, Work } from "../src/lib/check/scholar";

const SEED = Number(process.env.SEED ?? 20261215);
const SAMPLE = `https://api.openalex.org/works?sample=60&seed=${SEED}&filter=has_doi:true,type:article&per_page=60`;
const out = process.argv[2] ?? "scholar-break.jsonl";

// Seeded random numbers (mulberry32), so the fake DOIs and year offsets are the same on every rerun.
let seed = SEED;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const res = await fetch(SAMPLE, { headers: { "user-agent": "SaysWho/1.0 (citation checker; https://says-who-sv.vercel.app)" } });
const works: Work[] = ((await res.json()).results as Parameters<typeof fromOpenAlex>[0][]).map(fromOpenAlex);
console.error(`sample: ${works.length} works`);

const deps = liveScholarDeps(10_000);
const sentence = (w: { authors: string[]; year: number | null; title: string }) =>
  `${w.authors[0]}${w.authors.length > 2 ? " et al." : w.authors.length === 2 ? ` and ${w.authors[1]}` : ""} (${w.year}) published "${w.title}".`;

type Case = { work: number; kind: "right" | "year" | "author" | "swapped" | "fake"; sentence: string; link: string; expect: "holds" | "wrong"; skip?: string };
const cases: Case[] = [];
for (let i = 0; i < works.length; i++) {
  const w = works[i];
  const next = works[(i + 1) % works.length];
  const link = `https://doi.org/${w.doi}`;
  const usable = w.authors.length > 0 && w.year !== null && w.title.trim().length > 0 && w.doi;
  const skip = usable ? undefined : "the record lacks an author, year, title or DOI";
  cases.push({ work: i, kind: "right", sentence: usable ? sentence(w) : "", link, expect: "holds", skip });
  const off = 2 + Math.floor(rand() * 4);
  const year = w.year !== null && w.year + off <= 2026 && rand() < 0.5 ? w.year + off : (w.year ?? 2000) - off;
  cases.push({ work: i, kind: "year", sentence: usable ? sentence({ ...w, year }) : "", link, expect: "wrong", skip });
  // A first author taken from another sampled work, never one already on this paper.
  let k = 1;
  while (k < works.length && (works[(i + k) % works.length].authors.length === 0 || w.authors.map(familyKey).includes(familyKey(works[(i + k) % works.length].authors[0])))) k++;
  const other = works[(i + k) % works.length].authors[0];
  cases.push({ work: i, kind: "author", sentence: usable ? sentence({ ...w, authors: [other, ...w.authors.slice(1)] }) : "", link, expect: "wrong", skip });
  cases.push({ work: i, kind: "swapped", sentence: usable ? sentence(w) : "", link: `https://doi.org/${next.doi}`, expect: "wrong", skip: skip ?? (next.doi ? undefined : "the next work has no DOI") });
  // A DOI that does not exist: this work's real prefix with a random suffix, checked to be unregistered.
  let fake = "";
  for (let tries = 0; tries < 5 && w.doi; tries++) {
    const cand = `${w.doi.split("/")[0]}/sw.${Math.floor(rand() * 36 ** 8).toString(36)}`;
    if ((await doiRegistered(cand, deps)) === "no") { fake = cand; break; }
  }
  cases.push({ work: i, kind: "fake", sentence: usable ? sentence(w) : "", link: `https://doi.org/${fake}`, expect: "wrong", skip: skip ?? (fake ? undefined : "no unregistered DOI found") });
}

fs.writeFileSync(out, "");
const run = cases.filter((c) => !c.skip);
for (let s = 0; s < run.length; s += 15) {
  const batch = run.slice(s, s + 15);
  const r = await checkCitations(batch.map((c) => ({ sentence: c.sentence, link: c.link })));
  for (let j = 0; j < batch.length; j++) {
    const c = batch[j];
    const got = r.citations[j];
    const doi = c.link.replace("https://doi.org/", "");
    const resolves = await doiRegistered(doi, deps);
    const row = { ...c, verdict: got.check.verdict, reasons: got.check.reasons, readBy: got.readBy, baseline: resolves === "yes" ? "holds" : resolves === "no" ? "wrong" : "couldn't verify" };
    fs.appendFileSync(out, JSON.stringify(row) + "\n");
  }
  console.error(`checked ${Math.min(s + 15, run.length)} of ${run.length}`);
}
for (const c of cases.filter((c) => c.skip)) fs.appendFileSync(out, JSON.stringify({ ...c, verdict: null, baseline: null }) + "\n");
console.error(`wrote ${out}; skipped ${cases.filter((c) => c.skip).length} cases (reasons in the file)`);
