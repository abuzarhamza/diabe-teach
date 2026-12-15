/**
 * Applies the Drizzle migrations in `drizzle/migrations/` to the Postgres at
 * DATABASE_URL_UNPOOLED (or DATABASE_URL), then adds the System Pack if it is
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

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("Set DATABASE_URL (or DATABASE_URL_UNPOOLED) to the Postgres to migrate.");
  }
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
