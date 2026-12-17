CREATE TABLE "CouponPayoutReceiptPrintEvent" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CouponPayoutReceiptPrintEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CouponPayoutReceiptPrintEvent_receiptId_createdAt_idx"
    ON "CouponPayoutReceiptPrintEvent"("receiptId", "createdAt");

ALTER TABLE "CouponPayoutReceiptPrintEvent"
    ADD CONSTRAINT "CouponPayoutReceiptPrintEvent_receiptId_fkey"
    FOREIGN KEY ("receiptId") REFERENCES "CouponPayoutReceipt"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
