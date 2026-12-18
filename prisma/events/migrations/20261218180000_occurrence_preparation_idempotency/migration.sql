ALTER TABLE "EventOccurrence" ADD COLUMN "preparationKey" TEXT;
CREATE UNIQUE INDEX "EventOccurrence_preparationKey_key" ON "EventOccurrence"("preparationKey");
