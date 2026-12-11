import { defineConfig } from "drizzle-kit";

/**
 * drizzle-kit settings for the optional Postgres backend (DATABASE_PROVIDER=postgres).
 * Migrations live in drizzle/migrations, deliberately outside Netlify's managed
 * netlify/database/migrations folder, so a MongoDB deployment provisions no
 * Netlify Database; our own build step applies them when Postgres is chosen.
 * `npm run db:generate` only diffs the schema into SQL and needs no database.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/adapters/outbound/postgres/schema.ts",
  out: "./drizzle/migrations",
});
