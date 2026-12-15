import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { receiptIdFor, verify } from "@/lib/receipt";
import { allow } from "@/lib/limit";

const MAX_BYTES = 600_000;

// Save a signed check so it can be shared. Only results this server signed are accepted.
export async function POST(req: Request) {
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const gate = allow(`receipt:${ip}`);
  if (!gate.ok) return NextResponse.json({ error: gate.why }, { status: 429, headers: { "retry-after": String(gate.retryAfterS) } });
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
  const checkedAt = Date.parse(String((body.result as { checkedAt?: unknown }).checkedAt));
  if (!(Date.now() - checkedAt < 24 * 3600_000)) return NextResponse.json({ error: "Share a check within a day of running it. Run it again to share it." }, { status: 403 });
  const id = receiptIdFor(body.signature);
  try {
    await put(`receipts/${id}.json`, JSON.stringify({ id, savedAt: new Date().toISOString(), result: body.result }), {
      access: "public",
      addRandomSuffix: false,
      contentType: "application/json",
    });
  } catch (e) {
    const msg = (e as Error).message;
    if (/no blob credentials/i.test(msg)) {
      return NextResponse.json(
        { error: "This server has no receipt storage, so checks can't be shared. Set BLOB_READ_WRITE_TOKEN (see .env.example) and restart." },
        { status: 503 },
      );
    }
    // Already shared: the same signed check keeps its one receipt.
    if (!/already exists/i.test(msg)) throw e;
  }
  return NextResponse.json({ id });
}
