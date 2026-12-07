import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { newId, verify } from "@/lib/receipt";

const MAX_BYTES = 600_000;

// Save a signed check so it can be shared. Only results this server signed are accepted.
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return NextResponse.json({ error: "That check is too large to share." }, { status: 413 });
  let body: { result?: unknown; signature?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    body = null as never;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (!body.result || typeof body.signature !== "string" || !verify(body.result, body.signature)) {
    return NextResponse.json({ error: "Only a check Says Who ran can be shared." }, { status: 403 });
  }
  const id = newId();
  await put(`receipts/${id}.json`, JSON.stringify({ id, savedAt: new Date().toISOString(), result: body.result }), {
    access: "public",
    addRandomSuffix: false,
    contentType: "application/json",
  });
  return NextResponse.json({ id });
}
