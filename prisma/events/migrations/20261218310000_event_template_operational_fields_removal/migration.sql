-- Operational state belongs exclusively to EventOccurrence.
-- The previous reusable-occurrences migration copied every existing Event value
-- into its initial occurrence before these legacy columns are removed.
ALTER TABLE "Event" DROP CONSTRAINT IF EXISTS "Event_dates_check";
DROP INDEX IF EXISTS "Event_status_startsAt_endsAt_idx";
ALTER TABLE "Event"
  DROP COLUMN "startsAt",
  DROP COLUMN "endsAt",
  DROP COLUMN "status",
  DROP COLUMN "mode";
