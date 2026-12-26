CREATE TYPE "StoreWalletEntryType" AS ENUM ('GOODS_DELIVERY_CREDIT');

CREATE TABLE "StoreWalletLedgerEntry" (
  "id" TEXT NOT NULL,
  "storeId" TEXT NOT NULL,
  "couponId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "entryType" "StoreWalletEntryType" NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "receiptCode" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoreWalletLedgerEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StoreWalletLedgerEntry_amountCents_check" CHECK ("amountCents" > 0),
  CONSTRAINT "StoreWalletLedgerEntry_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StoreWalletLedgerEntry_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StoreWalletLedgerEntry_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "StoreWalletLedgerEntry_couponId_key" ON "StoreWalletLedgerEntry"("couponId");
CREATE UNIQUE INDEX "StoreWalletLedgerEntry_idempotencyKey_key" ON "StoreWalletLedgerEntry"("idempotencyKey");
CREATE UNIQUE INDEX "StoreWalletLedgerEntry_receiptCode_key" ON "StoreWalletLedgerEntry"("receiptCode");
CREATE INDEX "StoreWalletLedgerEntry_storeId_createdAt_idx" ON "StoreWalletLedgerEntry"("storeId", "createdAt");
CREATE INDEX "StoreWalletLedgerEntry_actorId_createdAt_idx" ON "StoreWalletLedgerEntry"("actorId", "createdAt");

-- Enforce append-only ledger semantics even if a future code path attempts mutation.
CREATE FUNCTION prevent_store_wallet_ledger_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'STORE_WALLET_LEDGER_IS_APPEND_ONLY';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "StoreWalletLedgerEntry_no_update"
BEFORE UPDATE OR DELETE ON "StoreWalletLedgerEntry"
FOR EACH ROW EXECUTE FUNCTION prevent_store_wallet_ledger_mutation();
