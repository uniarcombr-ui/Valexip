CREATE TABLE "CouponPayoutReceipt" (
    "id" TEXT NOT NULL,
    "payoutId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "receiptCode" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CouponPayoutReceipt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CouponPayoutReceipt_payoutId_key" ON "CouponPayoutReceipt"("payoutId");
CREATE UNIQUE INDEX "CouponPayoutReceipt_receiptCode_key" ON "CouponPayoutReceipt"("receiptCode");
CREATE INDEX "CouponPayoutReceipt_storeId_createdAt_idx" ON "CouponPayoutReceipt"("storeId", "createdAt");

ALTER TABLE "CouponPayoutReceipt"
    ADD CONSTRAINT "CouponPayoutReceipt_payoutId_fkey"
    FOREIGN KEY ("payoutId") REFERENCES "CouponPayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CouponPayoutReceipt"
    ADD CONSTRAINT "CouponPayoutReceipt_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
