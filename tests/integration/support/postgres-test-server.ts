import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PostgresDatabase } from "../../../src/adapters/outbound/postgres/postgres-database.types.js";
import { fileURLToPath } from "node:url";
import { NetlifyDB } from "@netlify/database-dev";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/**
 * The Postgres twin of mongo-test-server.ts: Netlify's in-memory Postgres
 * (`@netlify/database-dev`, PGlite behind a Postgres wire-protocol gateway),
 * reached through node-postgres, with the committed drizzle-kit migrations
 * applied by Drizzle's migrator (the same files the build step applies).
 *
 * PGlite is one single-user session: several pooled connections would share
 * its transaction state, so the pool holds one connection and statements run
 * one after another. Real row-lock contention needs a real Postgres (Docker,
 * postgres-adapter 06).
 */
export const POSTGRES_MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../../../drizzle/migrations", import.meta.url),
);

let server: NetlifyDB | null = null;
let pool: Pool | null = null;
let database: NodePgDatabase | null = null;

export async function startPostgresTestServer(): Promise<string> {
  if (server === null) {
    server = new NetlifyDB();
    const url = await server.start();
    pool = new Pool({ connectionString: url, max: 1 });
    const db = drizzle({ client: pool });
    await migrate(db, { migrationsFolder: POSTGRES_MIGRATIONS_FOLDER });
    database = db;
  }
  return pool!.options.connectionString!;
}

/**
 * The node-postgres Drizzle database. Hand it to adapters, which take the
 * driver-neutral `PostgresDatabase`; raw `execute` rows are typed only here.
 */
export async function getPostgresTestDatabase(): Promise<NodePgDatabase> {
  await startPostgresTestServer();
  return database!;
}

/** Fails to compile if the test driver stops fitting the type adapters take. */
export async function getPostgresTestDatabaseForAdapters(): Promise<PostgresDatabase> {
  return getPostgresTestDatabase();
}

/** Empties every application table; the schema and migration history stay. */
export async function clearPostgresTestDatabase(): Promise<void> {
  if (database === null) {
    return;
  }
  const tables = await database.execute<{ tablename: string }>(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  );
  if (tables.rows.length === 0) {
    return;
  }
  const names = tables.rows.map(row => `"public"."${row.tablename.replaceAll("\"", "\"\"")}"`);
  await database.execute(sql.raw(`truncate table ${names.join(", ")} restart identity cascade`));
}

export async function stopPostgresTestServer(): Promise<void> {
  await pool?.end();
  await server?.stop();
  pool = null;
  database = null;
  server = null;
}
