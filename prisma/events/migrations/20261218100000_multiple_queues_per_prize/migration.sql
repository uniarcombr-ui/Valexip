-- Allow the same reusable prize template to have a distinct queue in each occurrence.
-- Historical queues remain attached to their original occurrence and are not deleted.
DROP INDEX IF EXISTS "EventQueue_prizeId_key";
DROP INDEX IF EXISTS "EventQueue_prizeId_eventId_key";
-- This index was stricter than the Prisma composite occurrence relation and prevented reuse.
DROP INDEX IF EXISTS "EventQueue_occurrencePrizeId_key";
