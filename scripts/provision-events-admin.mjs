#!/usr/bin/env node

async function main() {
  if (process.argv.includes("--help")) {
    process.stdout.write(
      "Safely create the first Administrator General for the isolated events platform.\n" +
      "Required only when no events administrator exists: EVENTS_DATABASE_URL, EVENTS_ADMIN_USERNAME, EVENTS_ADMIN_INITIAL_PASSWORD, CONFIRM_EVENTS_ADMIN_PROVISIONING=CREATE_FIRST_EVENTS_ADMIN.\n" +
      "The account is created with mustChangePassword=true. Never put credentials in source control.\n" +
      "If an events administrator already exists, this command exits without changing any account.\n",
    );
    return;
  }

  const databaseUrl = process.env.EVENTS_DATABASE_URL;
  if (!databaseUrl) throw new Error("EVENTS_DATABASE_URL is required.");

  const [{ PrismaPg }, { PrismaClient }, { hashEventPassword }] = await Promise.all([
    import("@prisma/adapter-pg"),
    import("../src/generated/events-prisma/client.ts"),
    import("../src/lib/events/password.ts"),
  ]);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(728194603113::bigint)`;
      const existingAdmin = await tx.eventUser.findFirst({
        where: { role: "ADMIN" },
        select: { id: true, username: true },
      });
      if (existingAdmin) return { created: false, username: existingAdmin.username };

      const username = process.env.EVENTS_ADMIN_USERNAME?.trim().toLowerCase();
      const initialPassword = process.env.EVENTS_ADMIN_INITIAL_PASSWORD;
      if (!username || !initialPassword || process.env.CONFIRM_EVENTS_ADMIN_PROVISIONING !== "CREATE_FIRST_EVENTS_ADMIN") {
        throw new Error("No events administrator exists. Configure EVENTS_ADMIN_USERNAME, EVENTS_ADMIN_INITIAL_PASSWORD and CONFIRM_EVENTS_ADMIN_PROVISIONING=CREATE_FIRST_EVENTS_ADMIN.");
      }
      if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
        throw new Error("EVENTS_ADMIN_USERNAME must be 3-50 characters: letters, numbers, dot, underscore or hyphen.");
      }
      if (initialPassword.length < 6) throw new Error("EVENTS_ADMIN_INITIAL_PASSWORD must contain at least 6 characters.");
      const existingUser = await tx.eventUser.findUnique({ where: { username }, select: { id: true } });
      if (existingUser) throw new Error("That username already exists; bootstrap will not change existing accounts.");
      const passwordHash = await hashEventPassword(initialPassword);
      const created = await tx.eventUser.create({
        data: { username, passwordHash, role: "ADMIN", status: "ACTIVE", mustChangePassword: true },
        select: { id: true, username: true },
      });
      return { created: true, username: created.username, id: created.id };
    });
    if (result.created) {
      process.stdout.write(`Created first events administrator: ${result.username} (id ${result.id}). Sign in and change the initial password.\n`);
    } else {
      process.stdout.write(`Events administrator already exists: ${result.username}. No account or password was changed.\n`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  process.stderr.write(`Events administrator provisioning failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
  process.exitCode = 1;
});
