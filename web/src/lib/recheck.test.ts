import { describe, expect, it } from "vitest";
import { compareChecks, recheckOnce } from "./recheck";
import type { AnswerCheck } from "@/lib/check/run";

const cite = (n: number, link: string, verdict: string) => ({ n, link, check: { verdict } }) as unknown as AnswerCheck["citations"][number];
const run = (at: string, cites: AnswerCheck["citations"]): AnswerCheck => ({ checkedAt: at, citations: cites, summary: { holds: 0, wrong: 0, unverified: 0 } });

describe("compareChecks", () => {
  it("counts the citations whose verdict is the same in both runs, matched by number and link", () => {
    const stored = run("2026-12-07T00:00:00Z", [cite(1, "https://a.com/x", "wrong"), cite(2, "https://b.com/y", "holds"), cite(3, "https://c.com/z", "wrong")]);
    const live = run("2026-12-15T14:22:00Z", [cite(1, "https://a.com/x", "wrong"), cite(2, "https://b.com/y", "holds"), cite(3, "https://c.com/z", "unverified")]);
    const c = compareChecks(stored, live);
    expect(c.same).toBe(2);
    expect(c.total).toBe(3);
    expect(c.changed).toEqual([{ n: 3, link: "https://c.com/z", was: "wrong", now: "unverified" }]);
  });

  it("counts a citation missing from the live run as changed, never as the same", () => {
    const stored = run("a", [cite(1, "https://a.com/x", "wrong"), cite(2, "https://b.com/y", "holds")]);
    const live = run("b", [cite(1, "https://a.com/x", "wrong")]);
    const c = compareChecks(stored, live);
    expect(c.same).toBe(1);
    expect(c.total).toBe(2);
    expect(c.changed[0]).toMatchObject({ n: 2, was: "holds", now: "missing" });
  });
});

describe("recheckOnce", () => {
  it("runs the check once for callers that arrive together and reuses it until it is stale", async () => {
    let calls = 0;
    const check = async () => {
      calls++;
      return run(new Date().toISOString(), []);
    };
    const cache = new Map();
    const [a, b] = await Promise.all([recheckOnce(cache, "k", check, 1000, 0), recheckOnce(cache, "k", check, 1000, 10)]);
    expect(a).toBe(b);
    expect(calls).toBe(1);
    await recheckOnce(cache, "k", check, 1000, 500);
    expect(calls).toBe(1);
    await recheckOnce(cache, "k", check, 1000, 1200);
    expect(calls).toBe(2);
  });

  it("does not keep a failed run, so the next caller tries again", async () => {
    let calls = 0;
    const check = async () => {
      calls++;
      if (calls === 1) throw new Error("down");
      return run("ok", []);
    };
    const cache = new Map();
    await expect(recheckOnce(cache, "k", check, 1000, 0)).rejects.toThrow("down");
    await expect(recheckOnce(cache, "k", check, 1000, 1)).resolves.toMatchObject({ checkedAt: "ok" });
  });
});
