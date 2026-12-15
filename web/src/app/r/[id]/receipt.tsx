import { Result } from "../../result";
import type { StoredReceipt } from "@/lib/receipt-store";

export function Receipt({ receipt }: { receipt: StoredReceipt | null }) {
  return (
    <div className="sw-page sw-page--receipt">
    <main className="sw-main sw-receipt">
      <h1 className="sw-receipt__title">
        <a href="/">Says Who</a> receipt
      </h1>
      {!receipt && <p className="sw-error">No such receipt. Links are case-sensitive.</p>}
      {receipt && (
        <>
          <p className="sw-lede">
            Checked {new Date(receipt.result.checkedAt).toUTCString()}. Each card shows what the answer claimed, what the page showed, and which copy of the page was read.
          </p>
          <div className="sw-window sw-window--receipt">
            <div className="sw-window__body">
              <Result data={receipt.result} />
            </div>
          </div>
        </>
      )}
    </main>
    </div>
  );
}
