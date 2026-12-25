import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { authPrisma } from "@/lib/auth/session";
import { eventsPrisma } from "@/lib/events/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function safeSecretMatch(actual: string | null, expected: string): boolean {
  if (!actual) return false;
  const left = Buffer.from(actual);
  const right = Buffer.from(`Bearer ${expected}`);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Protected maintenance worker for the benefits platform.
 * Numeric-game round creation, draws, purchase allocation and numeric prize
 * settlement are retired. Historical records remain untouched.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.ROUND_SCHEDULER_SECRET;
  if (!secret || !safeSecretMatch(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const now = new Date();
  let couponRedemptionsExpired = 0;
  let eventPrizeAwardsExpired = 0;
  let failures = 0;
  const errorDetails: Array<{ stage: string; message: string; entityId?: string }> = [];
  const recordFailure = (stage: string, error: unknown, entityId?: string) => {
    const message = error instanceof Error ? error.message : String(error);
    errorDetails.push({ stage, message, ...(entityId ? { entityId } : {}) });
    console.error("[benefits-maintenance] stage failed", { stage, entityId, error: message });
    failures += 1;
  };

  // After 30 full days, transfer the redemption right from the consumer to
  // the issuing store. A pre-existing payout is never expired or reassigned.
  try {
    const expiredCoupons = await authPrisma.$queryRaw<Array<{ id: string }>>`
      SELECT c."id"
      FROM "Coupon" c
      WHERE c."status" = 'WINNER'
        AND c."customerRedemptionDeadline" IS NOT NULL
        AND c."customerRedemptionDeadline" <= ${now}
        AND NOT EXISTS (
          SELECT 1 FROM "CouponPayout" payout WHERE payout."couponId" = c."id"
        )
      ORDER BY c."customerRedemptionDeadline" ASC, c."id" ASC
      LIMIT 500
    `;
    for (const candidate of expiredCoupons) {
      try {
        await authPrisma.$transaction(async (tx) => {
          const changed = await tx.$queryRaw<Array<{ id: string; storeId: string; deadline: Date }>>`
            UPDATE "Coupon" c
            SET "status" = 'STORE_CLAIMABLE'
            WHERE c."id" = ${candidate.id}
              AND c."status" = 'WINNER'
              AND c."customerRedemptionDeadline" IS NOT NULL
              AND c."customerRedemptionDeadline" <= ${now}
              AND NOT EXISTS (
                SELECT 1 FROM "CouponPayout" payout WHERE payout."couponId" = c."id"
              )
            RETURNING c."id", c."storeId", c."customerRedemptionDeadline" AS "deadline"
          `;
          const coupon = changed[0];
          if (!coupon) return;
          await tx.auditEvent.create({ data: {
            action: "COUPON_CUSTOMER_REDEMPTION_EXPIRED",
            entityType: "Coupon",
            entityId: coupon.id,
            metadata: {
              storeId: coupon.storeId,
              deadline: coupon.deadline.toISOString(),
              expiredAt: now.toISOString(),
              rule: "30 dias corridos após a conclusão do sorteio do lote",
              storeOfOriginRetainsClaimRight: true,
            },
          } });
          couponRedemptionsExpired += 1;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        recordFailure("coupon_redemption_expiration", error, candidate.id);
      }
    }
  } catch (error) {
    recordFailure("coupon_redemption_expiration_scan", error);
  }

  return NextResponse.json({
    ok: failures === 0,
    couponRedemptionsExpired,
    failures,
    errorDetails,
  }, {
    status: failures === 0 ? 200 : 207,
    headers: { "Cache-Control": "no-store" },
  });
}
