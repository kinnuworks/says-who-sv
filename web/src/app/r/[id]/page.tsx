import { readReceipt } from "@/lib/receipt-store";
import { Receipt } from "./receipt";

// Rendered on the server, so a shared link shows the checked answer at once.
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Receipt receipt={await readReceipt(id)} />;
}
