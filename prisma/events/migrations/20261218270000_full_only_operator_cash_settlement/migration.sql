-- Partial cash amounts are informational records only and never settle platform debt.
-- Preserve historical partial settlements under a legacy type; they no longer reduce the outstanding balance.
ALTER TYPE "EventOperatorLedgerEntryType" RENAME VALUE 'CASH_SETTLEMENT' TO 'LEGACY_PARTIAL_CASH_SETTLEMENT';
ALTER TYPE "EventOperatorLedgerEntryType" ADD VALUE 'CASH_SETTLEMENT';
ALTER TYPE "EventOperatorLedgerEntryType" ADD VALUE 'PARTIAL_CASH_RECEIPT';
