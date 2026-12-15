// The first screen's examples are stored checks. To show the check is real and repeatable, the
// server runs each example again live and the page says how the live run compares with the
// stored one. One live run per example per 10 minutes per server, shared by every visitor, so a
// page view never spends a visitor's own checks and the paid calls stay bounded.
import type { AnswerCheck } from "@/lib/check/run";

export const RECHECK_MAX_AGE_MS = 10 * 60_000;

export type Change = { n: number; link: string; was: string; now: string };
export type Comparison = { same: number; total: number; changed: Change[] };

const key = (c: { n: number; link: string }) => `${c.n}|${c.link}`;

export function compareChecks(stored: AnswerCheck, live: AnswerCheck): Comparison {
  const now = new Map(live.citations.map((c) => [key(c), c.check.verdict as string]));
  const changed: Change[] = [];
  let same = 0;
  for (const c of stored.citations) {
    const v = now.get(key(c)) ?? "missing";
    if (v === c.check.verdict) same++;
    else changed.push({ n: c.n, link: c.link, was: c.check.verdict, now: v });
  }
  return { same, total: stored.citations.length, changed };
}

type Entry = { at: number; run: Promise<AnswerCheck> };

export function recheckOnce(
  cache: Map<string, Entry>,
  k: string,
  check: () => Promise<AnswerCheck>,
  maxAgeMs = RECHECK_MAX_AGE_MS,
  now = Date.now(),
): Promise<AnswerCheck> {
  const hit = cache.get(k);
  if (hit && now - hit.at < maxAgeMs) return hit.run;
  const run = check();
  const entry = { at: now, run };
  cache.set(k, entry);
  run.catch(() => {
    if (cache.get(k) === entry) cache.delete(k);
  });
  return run;
}
