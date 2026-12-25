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
 *
 * `migrateAndSeed` is shared with `scripts/reset-postgres.ts` (`db:reset`).
 */
import type { Pool } from "pg";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool as PgPool } from "pg";
import { PostgresCredentialStripper } from "../src/adapters/outbound/postgres/postgres-credential-stripper.js";
import { PostgresSslModePinner } from "../src/adapters/outbound/postgres/postgres-ssl-mode-pinner.js";
import { PostgresSystemPackSeeder } from "../src/adapters/outbound/postgres/postgres-system-pack-seeder.js";

export const MIGRATIONS_FOLDER = fileURLToPath(new URL("../drizzle/migrations", import.meta.url));

/** DATABASE_URL_UNPOOLED first (direct connection for DDL), then DATABASE_URL. */
export function migrationConnectionString(env: NodeJS.ProcessEnv): string | undefined {
  return env.DATABASE_URL_UNPOOLED?.trim() || env.DATABASE_URL?.trim() || undefined;
}

/** Host and database name only: never the user or password. */
export function describeTarget(connectionString: string): string {
  const target = new URL(connectionString);
  return `${target.hostname}${target.pathname}`;
}

/** Applies every pending migration, then adds any missing System Pack. */
export async function migrateAndSeed(pool: Pool, log: (line: string) => void): Promise<void> {
  const db = drizzle({ client: pool });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  log("✅ Migrations applied");
  const { seededPackIds } = await new PostgresSystemPackSeeder(db).seed();
  log(`✅ System Pack: ${seededPackIds.join(", ") || "already present"}`);
}

async function main(): Promise<void> {
  const connectionString = migrationConnectionString(process.env);
  if (!connectionString) {
    throw new Error("Set DATABASE_URL (or DATABASE_URL_UNPOOLED) to the Postgres to migrate.");
  }
  console.log(`🐘 Migrating ${describeTarget(connectionString)}`);

  const pool = new PgPool({
    connectionString: PostgresSslModePinner.pin(connectionString),
    max: 1,
  });
  try {
    await migrateAndSeed(pool, line => console.log(line));
  }
  finally {
    await pool.end();
  }
}

const isDirectExecution = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main().catch((error: unknown) => {
    const message = error instanceof Error
      ? error.message
      : String(error);
    console.error(`❌ ${PostgresCredentialStripper.strip(message)}`);
    process.exitCode = 1;
  });
}
