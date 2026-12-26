-- New event payment distributions use the approved fixed 40/40/20 algorithm.
ALTER TABLE "EventPaymentDistribution"
  ALTER COLUMN "algorithmVersion" SET DEFAULT 2;
