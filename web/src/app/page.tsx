"use client";
import { useEffect, useState } from "react";
import styles from "./page.module.css";
import type { AnswerCheck, CheckedAttribution } from "@/lib/check/run";
import example from "@/demo/example.json";

type State = { kind: "example" } | { kind: "empty" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "result"; data: AnswerCheck };

const VERDICT: Record<string, { label: string; cls: string }> = {
  holds: { label: "Holds", cls: styles.holds },
  wrong: { label: "Wrong", cls: styles.wrong },
  "couldn't verify": { label: "Couldn't verify", cls: styles.unverified },
};

function Citation({ c }: { c: CheckedAttribution }) {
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

function Result({ data }: { data: AnswerCheck }) {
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

export default function Home() {
  const [answer, setAnswer] = useState(example.answer);
  const [state, setState] = useState<State>({ kind: "example" });

  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get("state");
    if (forced === "empty") {
      setAnswer("");
      setState({ kind: "empty" });
    }
    if (forced === "loading") setState({ kind: "loading" });
    if (forced === "error") setState({ kind: "error", message: "No source links found in that answer. Paste it with its links or numbered sources." });
  }, []);

  async function run() {
    setState({ kind: "loading" });
    try {
      const r = await fetch("/api/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answer }) });
      const data = await r.json();
      setState(r.ok ? { kind: "result", data } : { kind: "error", message: data.error ?? `Check failed (${r.status})` });
    } catch {
      setState({ kind: "error", message: "Couldn't reach the checker. Try again." });
    }
  }

  return (
    <main className={styles.main}>
      <h1>Says Who</h1>
      <p className={styles.lede}>Paste an answer from an AI search tool, with its source links. Says Who opens every news link it cites and checks the outlet, the quoted words, the headline and the date.</p>
      <textarea className={styles.input} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Paste the answer and its sources here" aria-label="AI answer with source links" />
      <div className={styles.row}>
        <button className={styles.button} onClick={run} disabled={state.kind === "loading" || !answer.trim()}>
          {state.kind === "loading" ? "Opening every link…" : "Check the sources"}
        </button>
      </div>
      {state.kind === "error" && <p className={styles.error}>{state.message}</p>}
      {state.kind === "example" && (
        <section>
          <p className={styles.lede}>
            Example: the answer above came from {example.model} on {example.askedAt.slice(0, 10)}, asked “{example.question}” Says Who checked it at{" "}
            {new Date(example.result.checkedAt).toISOString().slice(11, 16)} UTC. Press the button to check it again now, or paste your own.
          </p>
          <Result data={example.result as AnswerCheck} />
        </section>
      )}
      {state.kind === "result" && <Result data={state.data} />}
    </main>
  );
}
