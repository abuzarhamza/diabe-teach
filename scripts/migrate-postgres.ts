/**
 * Applies the Drizzle migrations in `drizzle/migrations/` to the Postgres at
 * DATABASE_URL (its direct endpoint from DATABASE_URL_UNPOOLED when that is the
 * same database), then adds the System Pack if it is
 * missing. Safe to run again: applied migrations are skipped and the seed never
 * overwrites a stored Pack Version.
 *
 *   node --env-file=.env.local --import tsx scripts/migrate-postgres.ts
 *   npm run db:migrate        # same, reading .env.local
 *
 * DDL runs on the direct (unpooled) connection when one is given, as Neon
 * recommends for migrations. The connection string is never printed: only the
 * host and database name, with credentials stripped.
 */
import process from "node:process";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { PostgresCredentialStripper } from "../src/adapters/outbound/postgres/postgres-credential-stripper.js";
import { PostgresSystemPackSeeder } from "../src/adapters/outbound/postgres/postgres-system-pack-seeder.js";

const MIGRATIONS_FOLDER = fileURLToPath(new URL("../drizzle/migrations", import.meta.url));

/**
 * DATABASE_URL picks the database. DATABASE_URL_UNPOOLED is used only when it is
 * the direct endpoint of that same database (the pooled host minus `-pooler`),
 * so `DATABASE_URL=<other db> npm run db:migrate` never migrates the database
 * whose direct URL sits in .env.local.
 */
function pickConnectionString(): string {
  const pooled = process.env.DATABASE_URL?.trim();
  const direct = process.env.DATABASE_URL_UNPOOLED?.trim();
  if (!pooled) {
    if (direct)
      return direct;
    throw new Error("Set DATABASE_URL to the Postgres to migrate.");
  }
  if (direct) {
    const pooledUrl = new URL(pooled);
    const directUrl = new URL(direct);
    const samePlace = directUrl.hostname === pooledUrl.hostname.replace("-pooler.", ".")
      && directUrl.pathname === pooledUrl.pathname;
    if (samePlace)
      return direct;
  }
  return pooled;
}

async function main(): Promise<void> {
  const connectionString = pickConnectionString();
  const target = new URL(connectionString);
  console.log(`🐘 Migrating ${target.hostname}${target.pathname}`);

  const pool = new Pool({ connectionString, max: 1 });
  try {
    const db = drizzle({ client: pool });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    console.log("✅ Migrations applied");
    const { seededPackIds } = await new PostgresSystemPackSeeder(db).seed();
    console.log(`✅ System Pack: ${seededPackIds.join(", ") || "already present"}`);
  }
  finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error
    ? error.message
    : String(error);
  console.error(`❌ ${PostgresCredentialStripper.strip(message)}`);
  process.exitCode = 1;
});
