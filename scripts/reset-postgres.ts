/**
 * Wipes a Postgres database and rebuilds it: drops every table, view, sequence
 * and enum type in `public` (every row: Instructor Accounts, Pending Sign-ups,
 * Packs, Game Sessions) and the `drizzle` schema (the record of applied
 * migrations), then applies every migration again and adds the System Pack,
 * exactly as `db:migrate`. The `public` schema itself stays, with its grants.
 *
 * Run it as the role that owns the tables (on Neon usually `neondb_owner`), not
 * a limited app role: only the owner may drop them, and tables the owner
 * creates pick up its default grants to the app role.
 *
 *   npm run db:reset                                  # dev (.env.local): prints the host, does nothing
 *   npm run db:reset -- --confirm <host>              # dev: wipes and rebuilds
 *   DATABASE_URL_UNPOOLED="$PROD_DB" npm run db:reset -- --confirm <host>   # prod
 *
 * The database is DATABASE_URL_UNPOOLED, else DATABASE_URL (a value set in the
 * shell wins over .env.local). Nothing is touched unless `--confirm` names the
 * exact host the connection string points at, so a dev command can never wipe
 * production by accident. There is no undo. The connection string is never
 * printed: only the host and database name.
 */
import type { Pool } from "pg";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { Pool as PgPool } from "pg";
import { PostgresCredentialStripper } from "../src/adapters/outbound/postgres/postgres-credential-stripper.js";
import { PostgresSslModePinner } from "../src/adapters/outbound/postgres/postgres-ssl-mode-pinner.js";
import { describeTarget, migrateAndSeed, migrationConnectionString } from "./migrate-postgres.js";

export const EXIT_OK = 0;
export const EXIT_FAILED = 1;
export const EXIT_NOT_CONFIRMED = 2;

/** Tables whose row counts are shown before the wipe, so the owner sees what goes. */
const COUNTED_TABLES = [
  "instructor_accounts",
  "pending_sign_ups",
  "game_sessions",
  "pack_versions",
] as const;

export interface ResetOutput {
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
}

export interface ResetOptions {
  readonly env: NodeJS.ProcessEnv;
  readonly args: readonly string[];
  readonly output: ResetOutput;
}

export async function resetPostgres(options: ResetOptions): Promise<number> {
  const { env, args, output } = options;
  const connectionString = migrationConnectionString(env);
  if (connectionString === undefined) {
    output.error("❌ Set DATABASE_URL_UNPOOLED (or DATABASE_URL) to the Postgres to reset.");
    return EXIT_FAILED;
  }

  let host: string;
  let target: string;
  try {
    host = new URL(connectionString).hostname;
    target = describeTarget(connectionString);
  }
  catch {
    output.error("❌ The connection string is not a valid URL.");
    return EXIT_FAILED;
  }

  const confirmed = confirmValue(args);
  if (confirmed !== host) {
    output.log(`🐘 Target: ${target}`);
    if (confirmed !== undefined) {
      output.error(`❌ --confirm "${confirmed}" does not match the target host. Nothing was changed.`);
    }
    output.log("⚠️  This deletes EVERY table and row in that database, then rebuilds it with the System Pack. There is no undo.");
    output.log(`   To go ahead, run again with: --confirm ${host}`);
    return EXIT_NOT_CONFIRMED;
  }

  output.log(`🐘 Resetting ${target}`);
  const pool = new PgPool({
    connectionString: PostgresSslModePinner.pin(connectionString),
    max: 1,
  });
  try {
    await logRowCounts(pool, output);
    await wipe(pool);
    output.log("🧹 Database wiped");
    await migrateAndSeed(pool, output.log);
    output.log("✅ Reset complete");
    return EXIT_OK;
  }
  catch (error: unknown) {
    const message = error instanceof Error
      ? error.message
      : String(error);
    output.error(`❌ ${PostgresCredentialStripper.strip(message)}`);
    return EXIT_FAILED;
  }
  finally {
    await pool.end();
  }
}

function confirmValue(args: readonly string[]): string | undefined {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--confirm") {
      return args[i + 1];
    }
    if (arg.startsWith("--confirm=")) {
      return arg.slice("--confirm=".length);
    }
  }
  return undefined;
}

async function logRowCounts(pool: Pool, output: ResetOutput): Promise<void> {
  const existing = await pool.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public'",
  );
  const names = new Set(existing.rows.map(row => row.tablename));
  const counts: string[] = [];
  for (const table of COUNTED_TABLES) {
    if (names.has(table)) {
      const result = await pool.query<{ count: string }>(`select count(*)::text as count from "public"."${table}"`);
      counts.push(`${table}=${result.rows[0]?.count ?? "0"}`);
    }
  }
  output.log(`   Deleting ${names.size} tables${counts.length > 0
    ? ` (${counts.join(", ")})`
    : ""}`);
}

/**
 * Objects the migrations create in `public`, dropped in dependency order.
 * Extension members are left alone. The `public` schema itself is kept, so
 * its grants and default privileges survive: on a database where an owner
 * role auto-grants new tables to a separate app role (`ALTER DEFAULT
 * PRIVILEGES … IN SCHEMA public`), dropping the schema would silently cut the
 * app off from every rebuilt table.
 */
const PUBLIC_OBJECTS_SQL = `
  select kind, name from (
    select case c.relkind when 'v' then 'view' when 'm' then 'materialized view' when 'S' then 'sequence' else 'table' end as kind,
           c.relname as name,
           case c.relkind when 'v' then 1 when 'm' then 1 when 'r' then 2 when 'p' then 2 else 3 end as step
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S') and c.relispartition = false
      and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype in ('e', 'a', 'i'))
    union all
    select case t.typtype when 'd' then 'domain' else 'type' end, t.typname, 4
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typtype in ('e', 'd')
      and not exists (select 1 from pg_depend d where d.objid = t.oid and d.deptype = 'e')
  ) objects
  order by step, name`;

function quoteIdentifier(name: string): string {
  return `"${name.replaceAll("\"", "\"\"")}"`;
}

/** One transaction: either `drizzle` is gone and `public` is empty, or nothing changed. */
async function wipe(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("drop schema if exists drizzle cascade");
    const objects = await client.query<{ kind: string; name: string }>(PUBLIC_OBJECTS_SQL);
    for (const { kind, name } of objects.rows) {
      await client.query(`drop ${kind} if exists "public".${quoteIdentifier(name)} cascade`);
    }
    await client.query("commit");
  }
  catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  }
  finally {
    client.release();
  }
}

const isDirectExecution = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  process.exitCode = await resetPostgres({
    env: process.env,
    args: process.argv.slice(2),
    output: {
      log: line => console.log(line),
      error: line => console.error(line),
    },
  });
}
