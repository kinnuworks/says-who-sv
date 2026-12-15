import { NextResponse } from "next/server";
import { checkAnswer } from "@/lib/check/run";
import { EXAMPLES } from "@/demo/examples";
import { compareChecks, recheckOnce } from "@/lib/recheck";
import type { AnswerCheck } from "@/lib/check/run";

export const maxDuration = 60;

const cache = new Map<string, { at: number; run: Promise<AnswerCheck> }>();

// GET /api/recheck?i=<example index>: the example's answer checked again live (at most once per
// 10 minutes per server), compared with the stored check shown on the first screen.
export async function GET(req: Request) {
  const i = Number(new URL(req.url).searchParams.get("i"));
  const ex = Number.isInteger(i) ? EXAMPLES[i] : undefined;
  if (!ex) return NextResponse.json({ error: "No such example." }, { status: 404 });
  try {
    const live = await recheckOnce(cache, String(i), () => checkAnswer(ex.answer));
    return NextResponse.json({ checkedAt: live.checkedAt, summary: live.summary, ...compareChecks(ex.result, live) });
  } catch (e) {
    return NextResponse.json({ error: `The live run didn't finish: ${(e as Error).message}` }, { status: 502 });
  }
}
