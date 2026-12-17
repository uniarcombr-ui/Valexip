import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/events-prisma/client";

const globalForEventsPrisma = globalThis as unknown as { eventsPrisma?: PrismaClient };

function createEventsPrisma() {
  const connectionString = process.env.EVENTS_DATABASE_URL;
  if (!connectionString) throw new Error("EVENTS_DATABASE_URL is required");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export const eventsPrisma = globalForEventsPrisma.eventsPrisma ?? createEventsPrisma();

if (process.env.NODE_ENV !== "production") {
  globalForEventsPrisma.eventsPrisma = eventsPrisma;
}
