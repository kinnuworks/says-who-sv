import { NextResponse } from "next/server";
import { checkAnswer, checkCitations } from "@/lib/check/run";
import { allow } from "@/lib/limit";
import { sign } from "@/lib/receipt";
import type { AnswerCheck } from "@/lib/check/run";

const NO_SECRET = () =>
  NextResponse.json(
    { error: "This server has no RECEIPT_SECRET, so it can't sign results. Set it to any long random string (see .env.example) and restart." },
    { status: 503 },
  );

const signed = (r: AnswerCheck) => NextResponse.json({ result: r, signature: sign(r) });

export const maxDuration = 60;

const MAX_CHARS = 40_000;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export async function POST(req: Request) {
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const gate = allow(ip);
  if (!gate.ok) return NextResponse.json({ error: gate.why }, { status: 429, headers: { "retry-after": String(gate.retryAfterS) } });
  let body: { answer?: unknown; citations?: unknown };
  try {
    body = await req.json();
  } catch {
    body = null as never;
  }
  if (!isObject(body)) return NextResponse.json({ error: "Send JSON: {\"answer\": \"...\"}" }, { status: 400 });
  if (Array.isArray(body.citations)) {
    const cites = body.citations
      .filter((c): c is { sentence: string; link: string } => typeof c?.sentence === "string" && typeof c?.link === "string" && /^https?:\/\//.test(c.link))
      .map((c) => ({ sentence: c.sentence.slice(0, 600), link: c.link.slice(0, 2000) }));
    if (cites.length === 0) return NextResponse.json({ error: "No source links found on this page." }, { status: 422 });
    if (!process.env.RECEIPT_SECRET) return NO_SECRET();
    return signed(await checkCitations(cites));
  }
  const answer = typeof body.answer === "string" ? body.answer : "";
  if (!answer.trim()) return NextResponse.json({ error: "Paste an AI answer with its source links." }, { status: 400 });
  if (answer.length > MAX_CHARS) return NextResponse.json({ error: `That answer is longer than ${MAX_CHARS.toLocaleString()} characters.` }, { status: 413 });
  if (!process.env.RECEIPT_SECRET) return NO_SECRET();
  const result = await checkAnswer(answer);
  if (result.citations.length === 0) return NextResponse.json({ error: "No source links found in that answer. Paste it with its links or numbered sources." }, { status: 422 });
  return signed(result);
}
