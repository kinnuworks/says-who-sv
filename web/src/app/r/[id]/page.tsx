import { Suspense } from "react";
import { connection } from "next/server";
import { readReceipt } from "@/lib/receipt-store";
import { Receipt } from "./receipt";

// Rendered on the server and streamed in the same response, so a shared link shows the
// checked answer without a second request from the browser.
async function Loaded({ params }: { params: Promise<{ id: string }> }) {
  await connection(); // a receipt is read at request time, never prerendered
  const { id } = await params;
  return <Receipt receipt={await readReceipt(id)} />;
}

export default function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <Loaded params={params} />
    </Suspense>
  );
}
