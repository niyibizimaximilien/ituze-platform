import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx --conditions=react-server prisma/seed.ts",
  },
  datasource: {
    // Not required to generate the client, so builds (e.g. Vercel) work
    // before a database is configured. Migrate/seed still need it set.
    url: process.env.DATABASE_URL ?? "",
  },
});
