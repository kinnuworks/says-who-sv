"use client";
import { useEffect, useState } from "react";
import styles from "./page.module.css";
import type { AnswerCheck } from "@/lib/check/run";
import { Result } from "./result";
import { About } from "./about";
import { EXAMPLES } from "@/demo/examples";

type State = { kind: "example" } | { kind: "empty" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "result"; data: AnswerCheck; signature: string };

function Share({ result, signature }: { result: AnswerCheck; signature: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function share() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/receipt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ result, signature }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setLink(`${window.location.origin}/r/${d.id}`);
    } catch (e) {
      setError((e as Error).message || "Couldn't save the receipt.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.row}>
      {link ? (
        <span>
          Receipt: <a href={link}>{link}</a>
        </span>
      ) : (
        <button className={styles.link} onClick={share} disabled={busy}>
          {busy ? "Saving…" : "Share this check (saves the citations and verdicts at a public link)"}
        </button>
      )}
      {error && <span className={styles.error}>{error}</span>}
    </div>
  );
}

export default function Home() {
  const [pick, setPick] = useState(0);
  const example = EXAMPLES[pick];
  const [answer, setAnswer] = useState(example.answer);
  const [state, setState] = useState<State>({ kind: "example" });

  function choose(i: number) {
    setPick(i);
    setAnswer(EXAMPLES[i].answer);
    setState({ kind: "example" });
  }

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
      setState(r.ok ? { kind: "result", data: data.result, signature: data.signature } : { kind: "error", message: data.error ?? `Check failed (${r.status})` });
    } catch {
      setState({ kind: "error", message: "Couldn't reach the checker. Try again." });
    }
  }

  return (
    <main className={styles.main}>
      <h1>Says Who</h1>
      <p className={styles.lede}>Paste an answer from an AI search tool, with its source links. Says Who opens every news link it cites and checks four things: is it the outlet the answer names, is it the original article or a copy, does the page load, and are the quoted words on it.</p>
      <div role="group" aria-label="Real answers to try" className={styles.row}>
        <span>Real answers to try:</span>
        {EXAMPLES.map((e, i) => (
          <button key={e.topic} className={styles.chip} aria-pressed={state.kind === "example" && i === pick} onClick={() => choose(i)}>
            {e.topic}
          </button>
        ))}
      </div>
      {state.kind === "example" && (
        <p className={styles.lede}>
            Example: the answer below came from {example.model} on {example.askedAt.slice(0, 10)}, asked “{example.question}” Says Who checked it at{" "}
            {new Date(example.result.checkedAt).toISOString().slice(11, 16)} UTC. Press the button to check it again now, or paste your own.
          </p>
      )}
      <textarea className={styles.input} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Paste the answer and its sources here" aria-label="AI answer with source links" />
      <div className={styles.row}>
        <button className={styles.button} onClick={run} disabled={state.kind === "loading" || !answer.trim()}>
          {state.kind === "loading" ? "Opening every link…" : "Check the sources"}
        </button>
      </div>
      {state.kind === "error" && <p className={styles.error}>{state.message}</p>}
      {state.kind === "example" && (
        <section>

          <Result data={example.result} />
        </section>
      )}
      {state.kind === "result" && (
        <>
          <Share result={state.data} signature={state.signature} />
          <Result data={state.data} />
        </>
      )}
      <About />
    </main>
  );
}
