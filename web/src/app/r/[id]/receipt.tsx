"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Result } from "../../result";
import type { AnswerCheck } from "@/lib/check/run";

type Receipt = { id: string; savedAt: string; result: AnswerCheck };

export function Receipt() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "ok"; r: Receipt }>({ kind: "loading" });
  useEffect(() => {
    fetch(`/api/receipt/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((r: Receipt) => setState({ kind: "ok", r }))
      .catch(() => setState({ kind: "error" }));
  }, [id]);
  return (
    <div className="sw-page sw-page--receipt">
    <main className="sw-main sw-receipt">
      <h1 className="sw-receipt__title">
        <a href="/">Says Who</a> receipt
      </h1>
      {state.kind === "loading" && <p className="sw-lede">Loading the receipt…</p>}
      {state.kind === "error" && <p className="sw-error">No such receipt. Links are case-sensitive.</p>}
      {state.kind === "ok" && (
        <>
          <p className="sw-lede">
            Checked {new Date(state.r.result.checkedAt).toUTCString()}. Each card shows what the answer claimed, what the page showed, and which copy of the page was read.
          </p>
          <div className="sw-window sw-window--receipt">
            <div className="sw-window__body">
              <Result data={state.r.result} />
            </div>
          </div>
        </>
      )}
    </main>
    </div>
  );
}
