"use client";
import styles from "./page.module.css";
import type { AnswerCheck, CheckedAttribution } from "@/lib/check/run";

const VERDICT: Record<string, { cls: string }> = {
  holds: { cls: styles.holds },
  wrong: { cls: styles.wrong },
  "couldn't verify": { cls: styles.unverified },
};

const KIND_WORDS: Record<string, string> = {
  copy: "Wrong link: a copy on another site, not the original",
  error: "Wrong link: the page doesn't load",
  homepage: "Wrong link: a homepage or section page, not the article",
  search: "Wrong link: a search page, not an article",
  unreachable: "Couldn't verify: the site wouldn't let us read the page",
};

/** Says what is wrong with the link, so "wrong" is never read as "the claim is false". */
function headline(c: CheckedAttribution): string {
  const k = c.check;
  if (k.verdict === "holds") return "Right link: the outlet's own article";
  if (k.verdict === "couldn't verify") return KIND_WORDS.unreachable;
  if (KIND_WORDS[k.kind] && k.kind !== "unreachable") return KIND_WORDS[k.kind];
  if (k.outlet === "no") return "Wrong link: a different outlet than the answer names";
  if (k.quote?.kind === "absent") return "Wrong link: the quoted words aren't on this page";
  return "Wrong link";
}

export function Citation({ c }: { c: CheckedAttribution }) {
  const v = VERDICT[c.check.verdict];
  const q = c.check.quote;
  return (
    <li className={styles.card}>
      <div className={`${styles.verdict} ${v.cls}`}>
        {headline(c)}
      </div>
      <p className={styles.sentence}>{c.sentence}</p>
      <a className={styles.url} href={c.check.link} target="_blank" rel="noreferrer noopener">
        {c.check.link}
      </a>
      {c.original && (
        <p className={styles.sentence}>
          The original: <a href={c.original.link} target="_blank" rel="noreferrer noopener">{c.original.headline ?? c.original.link}</a> (found by its {c.original.matchedBy}, checked on the page)
        </p>
      )}
      {c.check.reasons.length > 0 && (
        <ul className={styles.reasons}>
          {c.check.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      <div className={styles.facts}>
        {c.outlet && (<><span>Outlet named</span><span>{c.outlet} · {c.check.outlet === "yes" ? "matches the page" : c.check.outlet === "no" ? "does not match the page" : "not confirmed"}</span></>)}
        {q && (<><span>Quote</span><span>{q.kind === "exact" ? "found word for word" : q.kind === "altered" ? `reworded on the page: “${q.passage}”` : q.passage && q.similarity >= 0.4 ? `not on the page; closest words there: “${q.passage}”` : "not on the page"}</span></>)}
        {c.date && (<><span>Date given</span><span>{c.date} · {c.check.date === "yes" ? "matches" : c.check.date === "no" ? "differs" : "page has no date"}</span></>)}
        {c.support && c.support.verdict !== "unknown" && (<><span>Page backs it (AI model)</span><span>{c.support.verdict === "supported" ? "yes" : c.support.verdict === "partly" ? "partly" : "no"}{c.support.evidence ? `: “${c.support.evidence}”` : ""}</span></>)}
        <span>Page read</span><span>{c.source === "live" ? "live page" : c.source.startsWith("archive:") ? `Internet Archive copy ${c.source.slice(8, 16)}` : "not opened"}</span>
      </div>
    </li>
  );
}

const KIND_NAME: Record<string, [string, string]> = {
  copy: ["copy", "copies"],
  error: ["dead page", "dead pages"],
  homepage: ["homepage", "homepages"],
  search: ["search page", "search pages"],
  outlet: ["different outlet", "different outlets"],
  quote: ["quote not on the page", "quotes not on the page"],
};

function cause(c: CheckedAttribution): string {
  if (c.check.kind !== "article") return c.check.kind;
  return c.check.outlet === "no" ? "outlet" : "quote";
}

function breakdown(data: AnswerCheck): string {
  const n = new Map<string, number>();
  for (const c of data.citations) if (c.check.verdict === "wrong") n.set(cause(c), (n.get(cause(c)) ?? 0) + 1);
  const parts = [...n].map(([k, v]) => `${v} ${(KIND_NAME[k] ?? [k, k])[v === 1 ? 0 : 1]}`);
  return parts.length ? ` (${parts.join(", ")})` : "";
}

export function Result({ data }: { data: AnswerCheck }) {
  return (
    <section aria-label="Check result">
      <p className={styles.summary}>
        {data.citations.length} citations: {data.summary.wrong} wrong {data.summary.wrong === 1 ? "link" : "links"}{breakdown(data)}, {data.summary.holds} right, {data.summary.unverified} couldn&apos;t be verified
      </p>
      <p className={styles.lede}>
        A right link goes to the named outlet&apos;s own article, the page loads, and any quoted words are on it. &ldquo;Page backs it&rdquo; is a separate question: does that page support the sentence? An AI model answers it, and its quote must be on the page.
      </p>
      {data.citations.some((c) => c.readBy === "patterns") && (
        <p className={styles.lede}>
          The AI model could not read {data.citations.every((c) => c.readBy === "patterns") ? "these sentences" : "some sentences"}, so outlet names and quotes there were read by simple patterns and may be missed.
        </p>
      )}
      <ul className={styles.list}>
        {data.citations.map((c, i) => (
          <Citation key={i} c={c} />
        ))}
      </ul>
    </section>
  );
}

