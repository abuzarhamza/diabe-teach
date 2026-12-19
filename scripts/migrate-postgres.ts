/**
 * Applies the Drizzle migrations in `drizzle/migrations/` to one Postgres, then
 * adds the System Pack if it is missing. Safe to run again: applied migrations
 * are skipped and the seed never overwrites a stored Pack Version.
 *
 *   npm run db:migrate:dev                         # the database in .env.local
 *   npm run db:migrate:dev -- --db-url '<url>'     # another dev database
 *   npm run db:migrate:prod                        # asks for the URL (hidden), then to confirm
 *   npm run db:migrate:prod -- --db-url '<url>'    # URL given; still asks to confirm
 *   npm run db:migrate                             # same as db:migrate:dev
 *   npm run db:setup:prod                          # migrate, then grant + check diabe_app_prod
 *   npm run db:setup:dev                           # migrate, then grant + check diabe_app_dev
 *
 * Options:
 *   --target dev|prod  dev (default) reads .env.local; prod never does.
 *   --db-url <url>     the database to migrate; wins over every env value.
 *   --yes              skip the prod confirmation (for CI only).
 *   --app-role <name>  after migrating, give this existing login role CONNECT,
 *                      schema USAGE and SELECT/INSERT/UPDATE/DELETE on every
 *                      table (now and in later migrations), then check it.
 *                      Run as the owner role (neondb_owner); never as the app role.
 *
 * Without --db-url, dev uses DATABASE_URL (its direct endpoint from
 * DATABASE_URL_UNPOOLED when that is the same database). The connection string
 * is never printed: only the host and database name.
 */
import process from "node:process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { PostgresCredentialStripper } from "../src/adapters/outbound/postgres/postgres-credential-stripper.js";
import { PostgresSystemPackSeeder } from "../src/adapters/outbound/postgres/postgres-system-pack-seeder.js";

const MIGRATIONS_FOLDER = fileURLToPath(new URL("../drizzle/migrations", import.meta.url));

type Target = "dev" | "prod";

const APP_TABLE_RIGHTS = "SELECT, INSERT, UPDATE, DELETE";

/** Quotes a Postgres identifier (role or database name). */
function quoteIdentifier(name: string): string {
  return `"${name.replaceAll("\"", "\"\"")}"`;
}

/**
 * Gives the app role exactly what the API needs: connect, see `public`, and read
 * and write rows. No DDL, no TRUNCATE. Every statement is idempotent.
 */
async function grantAppRole(pool: Pool, role: string, databaseName: string): Promise<void> {
  const exists = await pool.query("select 1 from pg_roles where rolname = $1 and rolcanlogin", [role]);
  if (exists.rowCount === 0)
    throw new Error(`Login role "${role}" does not exist on this branch: create it first (CREATE ROLE ${role} WITH LOGIN PASSWORD '...').`);
  const r = quoteIdentifier(role);
  await pool.query(`GRANT CONNECT ON DATABASE ${quoteIdentifier(databaseName)} TO ${r}`);
  await pool.query(`GRANT USAGE ON SCHEMA public TO ${r}`);
  await pool.query(`GRANT ${APP_TABLE_RIGHTS} ON ALL TABLES IN SCHEMA public TO ${r}`);
  await pool.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ${APP_TABLE_RIGHTS} ON TABLES TO ${r}`);

  const check = await pool.query<{ tables: number; missing: number; extra: number; connect: boolean }>(
    `select count(*)::int as tables,
            count(*) filter (where not has_table_privilege($1, c.oid, 'SELECT,INSERT,UPDATE,DELETE'))::int as missing,
            count(*) filter (where has_table_privilege($1, c.oid, 'TRUNCATE'))::int as extra,
            has_database_privilege($1, current_database(), 'CONNECT') as connect
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'`,
    [role],
  );
  const { tables, missing, extra, connect } = check.rows[0]!;
  if (!connect || missing > 0)
    throw new Error(`Grant check failed for "${role}": connect=${connect}, ${missing} of ${tables} tables lack read/write.`);
  console.log(`✅ App role ${role}: connect, read/write on ${tables} tables${extra > 0
    ? ` (note: TRUNCATE also allowed on ${extra})`
    : ", no TRUNCATE"}`);
}

/**
 * DATABASE_URL picks the database. DATABASE_URL_UNPOOLED is used only when it is
 * the direct endpoint of that same database (the pooled host minus `-pooler`).
 */
function connectionStringFromEnv(): string {
  const pooled = process.env.DATABASE_URL?.trim();
  const direct = process.env.DATABASE_URL_UNPOOLED?.trim();
  if (!pooled) {
    if (direct)
      return direct;
    throw new Error("Set DATABASE_URL in .env.local, or pass --db-url '<url>'.");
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

/** Reads one line from the terminal without showing what is typed or pasted. */
async function readHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY)
    throw new Error("No terminal to ask in: pass --db-url '<url>'.");
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    function onData(chunk: string): void {
      for (const character of chunk) {
        if (character === "\r" || character === "\n")
          return finish();
        if (character === "\u0003")
          return finish(new Error("Cancelled."));
        value = character === "\u007F"
          ? value.slice(0, -1)
          : value + character;
      }
    }
    function finish(error?: Error): void {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error)
        reject(error);
      else resolve(value.trim());
    }
    stdin.on("data", onData);
  });
}

/** Prod only: the person types the database name shown, or nothing happens. */
async function confirmProd(target: URL): Promise<void> {
  const databaseName = target.pathname.replace(/^\//, "");
  if (!process.stdin.isTTY)
    throw new Error("Production needs confirmation: run it in a terminal, or pass --yes.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`⚠️  This changes PRODUCTION at ${target.hostname}.\n   Type the database name (${databaseName}) to continue: `);
    if (answer.trim() !== databaseName)
      throw new Error("Not confirmed: nothing was changed.");
  }
  finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      "target": { type: "string", default: "dev" },
      "db-url": { type: "string" },
      "yes": { type: "boolean", default: false },
      "app-role": { type: "string" },
    },
  });
  if (values.target !== "dev" && values.target !== "prod")
    throw new Error(`--target must be dev or prod, not "${values.target}".`);
  const targetName: Target = values.target;
  const appRole = values["app-role"]?.trim();
  if (appRole !== undefined && !/^[a-z_][a-z0-9_]{0,62}$/.test(appRole))
    throw new Error("--app-role must be a plain role name (lower-case letters, digits, _).");

  let connectionString = values["db-url"]?.trim();
  if (!connectionString) {
    connectionString = targetName === "prod"
      ? await readHidden("Production database URL (input hidden): ")
      : connectionStringFromEnv();
  }
  if (!connectionString)
    throw new Error("No database URL given.");
  let target: URL;
  try {
    target = new URL(connectionString);
  }
  catch {
    throw new Error("The database URL is not a valid URL (put it in single quotes).");
  }
  if (!target.protocol.startsWith("postgres"))
    throw new Error("The database URL must start with postgresql://.");

  console.log(`🐘 Migrating ${targetName}: ${target.hostname}${target.pathname}`);
  if (targetName === "prod" && !values.yes)
    await confirmProd(target);

  const pool = new Pool({ connectionString, max: 1 });
  try {
    const db = drizzle({ client: pool });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    console.log("✅ Migrations applied");
    const { seededPackIds } = await new PostgresSystemPackSeeder(db).seed();
    console.log(`✅ System Pack: ${seededPackIds.join(", ") || "already present"}`);
    if (appRole)
      await grantAppRole(pool, appRole, target.pathname.replace(/^\//, ""));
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
