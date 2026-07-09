import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // CLI-only (migrate/introspect): prefer the direct (non-pooled) URL when
    // provided — Neon's pooler doesn't support all DDL. Runtime connections
    // use DATABASE_URL via the pg driver adapter (src/lib/db.ts).
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
