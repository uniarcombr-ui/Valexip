import "server-only";
import { createHash } from "node:crypto";
import type { PrismaClient } from "@/generated/events-prisma/client";

export const EVENT_LOGIN_MAX_ATTEMPTS = 5;

function keyFor(username: string) {
  const normalized = username.trim().toLocaleLowerCase("en-US");
  return createHash("sha256").update(`events-login-account:v1:${normalized}`).digest("hex");
}

export async function getEventLoginBlock(prisma: PrismaClient, username: string, now = new Date()) {
  const bucket = await prisma.eventLoginAttemptBucket.findUnique({
    where: { keyHash: keyFor(username) },
    select: { blockedUntil: true },
  });
  if (!bucket?.blockedUntil || bucket.blockedUntil <= now) return null;
  return { retryAfterSeconds: Math.max(1, Math.ceil((bucket.blockedUntil.getTime() - now.getTime()) / 1000)) };
}

export async function recordEventLoginFailure(prisma: PrismaClient, username: string, now = new Date()) {
  const keyHash = keyFor(username);
  const result = await prisma.$queryRaw<Array<{ attempts: number; blockedUntil: Date | null }>>`
    INSERT INTO "EventLoginAttemptBucket" ("keyHash", "attempts", "windowStartedAt", "blockedUntil", "updatedAt")
    VALUES (${keyHash}, 1, CAST(${now} AS TIMESTAMP), NULL, CAST(${now} AS TIMESTAMP))
    ON CONFLICT ("keyHash") DO UPDATE SET
      "attempts" = CASE WHEN "EventLoginAttemptBucket"."windowStartedAt" <= CAST(${now} AS TIMESTAMP) - INTERVAL '15 minutes'
        THEN 1 ELSE "EventLoginAttemptBucket"."attempts" + 1 END,
      "windowStartedAt" = CASE WHEN "EventLoginAttemptBucket"."windowStartedAt" <= CAST(${now} AS TIMESTAMP) - INTERVAL '15 minutes'
        THEN CAST(${now} AS TIMESTAMP) ELSE "EventLoginAttemptBucket"."windowStartedAt" END,
      "blockedUntil" = CASE WHEN (CASE WHEN "EventLoginAttemptBucket"."windowStartedAt" <= CAST(${now} AS TIMESTAMP) - INTERVAL '15 minutes'
        THEN 1 ELSE "EventLoginAttemptBucket"."attempts" + 1 END) >= ${EVENT_LOGIN_MAX_ATTEMPTS}
        THEN CAST(${now} AS TIMESTAMP) + INTERVAL '15 minutes' ELSE NULL END,
      "updatedAt" = CAST(${now} AS TIMESTAMP)
    RETURNING "attempts", "blockedUntil"
  `;
  const bucket = result[0]!;
  return { blocked: bucket.blockedUntil !== null && bucket.blockedUntil > now,
    retryAfterSeconds: bucket.blockedUntil && bucket.blockedUntil > now
      ? Math.max(1, Math.ceil((bucket.blockedUntil.getTime() - now.getTime()) / 1000)) : 0 };
}

export async function clearEventLoginFailures(prisma: PrismaClient, username: string) {
  await prisma.eventLoginAttemptBucket.deleteMany({ where: { keyHash: keyFor(username) } });
}
