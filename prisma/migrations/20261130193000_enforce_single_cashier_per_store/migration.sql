-- Enforce the product rule at the database boundary as well as in the API.
-- A partial index keeps non-CASHIER users and users without a store unaffected.
CREATE UNIQUE INDEX "User_one_cashier_per_store"
ON "User" ("storeId")
WHERE "role" = 'CASHIER' AND "storeId" IS NOT NULL;
