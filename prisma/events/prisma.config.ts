import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/events/schema.prisma",
  migrations: {
    path: "prisma/events/migrations",
  },
  datasource: {
    url: env("EVENTS_DATABASE_URL"),
  },
});
