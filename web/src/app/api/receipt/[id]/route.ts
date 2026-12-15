import { NextResponse } from "next/server";
import { readReceipt } from "@/lib/receipt-store";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const r = await readReceipt(id);
  if (!r) return NextResponse.json({ error: "No such receipt." }, { status: 404 });
  return NextResponse.json(r, { headers: { "cache-control": "public, max-age=300" } });
}
