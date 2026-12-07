import { NextResponse } from "next/server";
import { head } from "@vercel/blob";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[A-Za-z0-9_-]{12}$/.test(id)) return NextResponse.json({ error: "No such receipt." }, { status: 404 });
  try {
    const meta = await head(`receipts/${id}.json`);
    const r = await fetch(meta.url);
    if (!r.ok) throw new Error(String(r.status));
    return NextResponse.json(await r.json(), { headers: { "cache-control": "public, max-age=300" } });
  } catch {
    return NextResponse.json({ error: "No such receipt." }, { status: 404 });
  }
}
