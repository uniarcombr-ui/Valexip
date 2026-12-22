import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eventsPrisma } from "@/lib/events/prisma";

export const EVENTS_SESSION_COOKIE = "ape_events_session";
export const EVENTS_SESSION_TTL_MS = 1000 * 60 * 60 * 12;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createEventSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + EVENTS_SESSION_TTL_MS);
  await eventsPrisma.eventSession.create({
    data: { tokenHash: hashToken(token), userId, expiresAt },
  });
  return { token, expiresAt };
}

export async function revokeEventSession(token: string | undefined) {
  if (!token) return;
  await eventsPrisma.eventSession.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getEventSessionUser(token: string | undefined) {
  if (!token) return null;
  const session = await eventsPrisma.eventSession.findFirst({
    where: {
      tokenHash: hashToken(token),
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          role: true,
          status: true,
          mustChangePassword: true,
        },
      },
    },
  });
  if (!session || session.user.status !== "ACTIVE") return null;
  return session.user;
}
