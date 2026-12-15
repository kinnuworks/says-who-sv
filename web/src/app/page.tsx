"use client";
import { useEffect, useState } from "react";
import type { AnswerCheck } from "@/lib/check/run";
import { Result } from "./result";
import { About } from "./about";
import { EXAMPLES } from "@/demo/examples";

type State =
  | { kind: "example" }
  | { kind: "empty" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "result"; data: AnswerCheck; signature: string };

function Share({
  result,
  signature,
}: {
  result: AnswerCheck;
  signature: string;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function share() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/receipt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ result, signature }),
      });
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
    <div className="sw-share">
      {link ? (
        <span>
          Receipt: <a href={link}>{link}</a>
        </span>
      ) : (
        <button className="sw-textbtn" onClick={share} disabled={busy}>
          {busy
            ? "Saving…"
            : "Share this check (saves the citations and verdicts at a public link)"}
        </button>
      )}
      {error && <span className="sw-error-text">{error}</span>}
    </div>
  );
}

// The checks each card reports, lit in turn while the links are being opened.
const STEPS = [
  "Page read",
  "Outlet named",
  "Quote",
  "Date given",
  "Page backs it (AI model)",
];

function Opening() {
  return (
    <div
      className="sw-state sw-state--loading"
      role="status"
      aria-label="Checking"
    >
      <ol className="sw-progress">
        {STEPS.map((s, i) => (
          <li key={s} style={{ "--i": i } as React.CSSProperties}>
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}

const time = (iso: string) => new Date(iso).toISOString().slice(11, 16);

type Recheck =
  | { kind: "running" }
  | { kind: "done"; checkedAt: string; same: number; total: number; changed: { n: number; was: string; now: string }[] }
  | { kind: "failed"; message: string };

function LiveRecheck({ index, links }: { index: number; links: number }) {
  const [r, setR] = useState<Recheck>({ kind: "running" });
  useEffect(() => {
    let gone = false;
    setR({ kind: "running" });
    fetch(`/api/recheck?i=${index}`)
      .then(async (res) => {
        const d = await res.json();
        if (gone) return;
        setR(res.ok ? { kind: "done", ...d } : { kind: "failed", message: d.error ?? `status ${res.status}` });
      })
      .catch(() => !gone && setR({ kind: "failed", message: "couldn't reach the server" }));
    return () => {
      gone = true;
    };
  }, [index]);
  const mins = r.kind === "done" ? Math.max(0, Math.round((Date.now() - Date.parse(r.checkedAt)) / 60_000)) : 0;
  return (
    <p className={`sw-live sw-live--${r.kind}`} role="status" aria-label="Live re-check">
      <span className="sw-live__dot" aria-hidden="true" />
      {r.kind === "running" && <>Checking this answer again live now: opening its {links} links…</>}
      {r.kind === "done" && (
        <>
          Checked again live at {time(r.checkedAt)} UTC ({mins < 1 ? "just now" : `${mins} min ago`}): same verdict on {r.same} of {r.total} citations
          {r.changed.length > 0
            ? `. Changed since the stored check: ${r.changed.map((c) => `[${c.n}] ${c.was} → ${c.now}`).join("; ")} (live pages change).`
            : "."}
        </>
      )}
      {r.kind === "failed" && <>The live re-check didn&apos;t finish ({r.message}). Press Check the sources to run it yourself.</>}
    </p>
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
    if (forced === "error")
      setState({
        kind: "error",
        message:
          "No source links found in that answer. Paste it with its links or numbered sources.",
      });
  }, []);

  async function run() {
    setState({ kind: "loading" });
    try {
      const r = await fetch("/api/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answer }),
      });
      const data = await r.json();
      setState(
        r.ok
          ? { kind: "result", data: data.result, signature: data.signature }
          : {
              kind: "error",
              message: data.error ?? `Check failed (${r.status})`,
            },
      );
    } catch {
      setState({
        kind: "error",
        message: "Couldn't reach the checker. Try again.",
      });
    }
  }

  const showingExample = state.kind === "example";
  const n = example.result.citations.length;

  return (
    <div className="sw-page">
      <header className="sw-nav">
        <div className="sw-nav__inner">
          <a className="sw-brand" href="/">
            <span className="sw-brand__mark" aria-hidden="true" />
            Says Who
          </a>
          <nav className="sw-nav__links" aria-label="Sections">
            <a href="#how">How it checks</a>
            <a href="#changed">What changed after each test</a>
            <a href="#well">How well it works</a>
            <a href="#limits">Limits</a>
          </nav>
        </div>
      </header>
      <main className="sw-main">
        <section className="sw-hero">
          <div className="sw-hero__backdrop" aria-hidden="true" />
          <div className="sw-hero__copy">
            <h1 className="sw-title">
              <span className="sw-title__name">Says Who</span>{" "}
              <span className="sw-title__tag">
                Every citation in an AI answer, checked.
              </span>
            </h1>
            <p className="sw-lede">
              Paste an AI answer. Says Who opens every link it cites and checks
              that each one is the source the answer says it is.
            </p>
            <p className="sw-why">
              Not just whether a page backs the sentence: whether it is the
              source the answer claims, and if not, which one is. Code decides
              every link verdict.
            </p>
            <div className="sw-actions">
              <a
                className="sw-btn sw-btn--hero"
                href="#answer"
                onClick={(e) => {
                  e.preventDefault();
                  const box = document.getElementById("answer");
                  box?.scrollIntoView({ behavior: "smooth", block: "center" });
                  box?.focus({ preventScroll: true });
                }}
              >
                Paste your own
              </a>
              <button
                className="sw-btn sw-btn--ghost"
                onClick={() => choose((pick + 1) % EXAMPLES.length)}
              >
                Try another real answer
              </button>
            </div>
            <p className="sw-changed-line">
              <a href="#changed">
                At first it found the outlet a sentence credits in 3 of 48
                citations; after the first fix, 27 of 48. What changed after
                each test
              </a>
            </p>
          </div>

          <div className="sw-stage" id="check">
            <div className="sw-window">
              <div className="sw-window__bar">
                <span className="sw-window__dots" aria-hidden="true"><i /><i /><i /></span>
                <span className="sw-picker__label">Real answers to try:</span>
                <span className="sw-window__end">
                  {showingExample
                    ? `${n} citations, checked ${example.result.checkedAt.slice(0, 10)}`
                    : state.kind === "result"
                      ? `${state.data.citations.length} citations, checked ${time(state.data.checkedAt)} UTC`
                      : "Paste an answer"}
                </span>
              </div>
              <div
                role="group"
                aria-label="Real answers to try"
                className="sw-picker"
              >
                <div className="sw-picker__chips">
                  {EXAMPLES.map((e, i) => (
                    <button
                      key={e.topic}
                      className="sw-chip"
                      aria-pressed={showingExample && i === pick}
                      onClick={() => choose(i)}
                    >
                      {e.topic}
                    </button>
                  ))}
                </div>
              </div>
              <div className="sw-window__body">
                <div className="sw-window__scroll">
                  {showingExample && <LiveRecheck index={pick} links={n} />}
                  {showingExample && <Result data={example.result} />}
                  {showingExample && (
                    <p className="sw-note">
                      Example: the answer below came from {example.model} on{" "}
                      {example.askedAt.slice(0, 10)}, asked “{example.question}”
                      Says Who checked it at {time(example.result.checkedAt)}{" "}
                      UTC. Press the button to check it again now, or paste your
                      own.
                    </p>
                  )}
                  {state.kind === "result" && (
                    <>
                      <Share result={state.data} signature={state.signature} />
                      <Result data={state.data} />
                    </>
                  )}
                  {state.kind === "empty" && (
                    <div className="sw-state sw-state--empty">
                      <p>
                        Paste an AI answer with its source links below, or pick
                        one of the real answers above.
                      </p>
                      <button className="sw-btn sw-btn--ghost" onClick={() => choose(0)}>
                        Show a real checked answer
                      </button>
                    </div>
                  )}
                  {state.kind === "loading" && <Opening />}
                  {state.kind === "error" && (
                    <div className="sw-state sw-state--error" role="alert">
                      <p className="sw-error">{state.message}</p>
                    </div>
                  )}
                </div>

                <div className="sw-compose">
                  <textarea
                    id="answer"
                    className="sw-input"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder="Paste the answer and its sources here"
                    aria-label="AI answer with source links"
                  />
                  <div className="sw-compose__row">
                    <button
                      className="sw-btn"
                      onClick={run}
                      disabled={state.kind === "loading" || !answer.trim()}
                    >
                      {state.kind === "loading"
                        ? "Opening every link…"
                        : "Check the sources"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="sw-proof" aria-label="Measured results">
          <ul className="sw-stats">
            <li>
              <span className="sw-stats__value">79 of 160</span>
              <span className="sw-stats__label">
                DOIs that two AI models gave for essay sources don&apos;t
                exist. Says Who flagged all 79.
              </span>
            </li>
            <li>
              <span className="sw-stats__value">42 of 44</span>
              <span className="sw-stats__label">
                fresh AI search citations where it agreed with the known right
                answer, in a test planned before the run
              </span>
            </li>
            <li>
              <span className="sw-stats__value">794 of 829</span>
              <span className="sw-stats__label">
                AI search answers where it agreed with the Tow Center&apos;s
                human graders on whether the cited link was right
              </span>
            </li>
          </ul>
          <p className="sw-stats__note">
            79 of 160: two AI models we called on 15 Dec 2026. The others:
            back-tests on public data. All are tests, not real users. Details
            under How well it works.
          </p>
        </section>
        <About />
      </main>
    </div>
  );
}
