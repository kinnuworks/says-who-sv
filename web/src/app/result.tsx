"use client";
import styles from "./page.module.css";
import type { AnswerCheck, CheckedAttribution } from "@/lib/check/run";

const VERDICT: Record<string, { label: string; cls: string }> = {
  holds: { label: "Holds", cls: styles.holds },
  wrong: { label: "Wrong", cls: styles.wrong },
  "couldn't verify": { label: "Couldn't verify", cls: styles.unverified },
};

export function Citation({ c }: { c: CheckedAttribution }) {
  const v = VERDICT[c.check.verdict];
  const q = c.check.quote;
  return (
    <li className={styles.card}>
      <div className={`${styles.verdict} ${v.cls}`}>
        {v.label}
        {c.check.kind !== "article" ? ` · ${c.check.kind}` : ""}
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
        {c.support && c.support.verdict !== "unknown" && (<><span>Page backs it</span><span>{c.support.verdict === "supported" ? "yes" : c.support.verdict === "partly" ? "partly" : "no"}{c.support.evidence ? `: “${c.support.evidence}”` : ""}</span></>)}
        <span>Page read</span><span>{c.source === "live" ? "live page" : c.source.startsWith("archive:") ? `Internet Archive copy ${c.source.slice(8, 16)}` : "not opened"}</span>
      </div>
    </li>
  );
}

export function Result({ data }: { data: AnswerCheck }) {
  return (
    <section aria-label="Check result">
      <p className={styles.summary}>
        {data.citations.length} citations: {data.summary.wrong} wrong, {data.summary.holds} hold, {data.summary.unverified} couldn&apos;t be verified
      </p>
      <ul className={styles.list}>
        {data.citations.map((c, i) => (
          <Citation key={i} c={c} />
        ))}
      </ul>
    </section>
  );
}

