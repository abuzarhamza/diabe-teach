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
 *
 * Options:
 *   --target dev|prod  dev (default) reads .env.local; prod never does.
 *   --db-url <url>     the database to migrate; wins over every env value.
 *   --yes              skip the prod confirmation (for CI only).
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
    },
  });
  if (values.target !== "dev" && values.target !== "prod")
    throw new Error(`--target must be dev or prod, not "${values.target}".`);
  const targetName: Target = values.target;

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
