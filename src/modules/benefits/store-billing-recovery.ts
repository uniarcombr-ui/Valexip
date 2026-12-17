const QR_CREATE_STALE_AFTER_MS = 90_000;

export function canRetryStoreBillingQr(input: {
  status: string;
  lastProviderStatus: string | null;
  updatedAt: Date;
  now?: Date;
}) {
  if (input.status !== "PROCESSING" && input.status !== "PENDING") return false;
  if (input.lastProviderStatus?.startsWith("QR_CREATE_FAILED:")) return true;
  const ageMs = (input.now ?? new Date()).getTime() - input.updatedAt.getTime();
  return ageMs >= QR_CREATE_STALE_AFTER_MS;
}
