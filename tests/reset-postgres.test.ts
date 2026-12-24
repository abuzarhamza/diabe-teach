import { NetlifyDB } from "@netlify/database-dev";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  EXIT_FAILED,
  EXIT_NOT_CONFIRMED,
  EXIT_OK,
  resetPostgres,
} from "../scripts/reset-postgres.js";

/**
 * `npm run db:reset` against its own in-memory Postgres (`@netlify/database-dev`),
 * never a dev or production database. PGlite is one shared session, so every
 * query here opens one client, runs, and closes before the script connects.
 */
let server: NetlifyDB;
let url: string;

async function query<T extends Record<string, unknown>>(text: string): Promise<T[]> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query<T>(text)).rows;
  }
  finally {
    await client.end();
  }
}

async function publicTables(): Promise<string[]> {
  const rows = await query<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public' order by tablename");
  return rows.map(row => row.tablename);
}

async function run(args: string[], env: NodeJS.ProcessEnv = { DATABASE_URL_UNPOOLED: url }) {
  const logs: string[] = [];
  const errors: string[] = [];
  const code = await resetPostgres({
    env,
    args,
    output: {
      log: line => logs.push(line),
      error: line => errors.push(line),
    },
  });
  return {
    code,
    logs,
    errors,
    all: [
      ...logs,
      ...errors,
    ].join("\n"),
  };
}

describe("db:reset (scripts/reset-postgres.ts)", () => {
  beforeAll(async () => {
    server = new NetlifyDB();
    url = await server.start();
    await query("create table public.leftover (id int)");
    await query("insert into public.leftover values (1)");
    // Production shape: a limited app role that gets every new table through
    // the owner's default privileges in schema public.
    await query("create role reset_test_app nologin");
    await query("grant usage on schema public to reset_test_app");
    await query("alter default privileges in schema public grant select, insert, update, delete on tables to reset_test_app");
  }, 60_000);

  afterAll(async () => {
    await server?.stop();
  });

  it("refuses without a connection string", async () => {
    const result = await run([], {});
    expect(result.code).toBe(EXIT_FAILED);
    expect(result.all).toContain("DATABASE_URL_UNPOOLED");
  });

  it("changes nothing without --confirm, and names the host to confirm", async () => {
    const result = await run([]);
    const host = new URL(url).hostname;
    expect(result.code).toBe(EXIT_NOT_CONFIRMED);
    expect(result.all).toContain(`--confirm ${host}`);
    expect(await publicTables()).toEqual(["leftover"]);
  });

  it("changes nothing when --confirm names another host", async () => {
    const result = await run(["--confirm", "prod.example.neon.tech"]);
    expect(result.code).toBe(EXIT_NOT_CONFIRMED);
    expect(result.all).toContain("does not match");
    expect(await publicTables()).toEqual(["leftover"]);
  });

  it("wipes every table, re-applies all migrations and seeds the System Pack", async () => {
    const host = new URL(url).hostname;
    const result = await run(["--confirm", host]);

    expect(result.errors).toEqual([]);
    expect(result.code).toBe(EXIT_OK);
    expect(result.all).toContain("Database wiped");
    expect(result.all).toContain("Reset complete");

    const tables = await publicTables();
    expect(tables).not.toContain("leftover");
    expect(tables).toEqual(expect.arrayContaining([
      "instructor_accounts",
      "pending_sign_ups",
      "game_sessions",
      "pack_versions",
    ]));

    const packs = await query<{ count: string }>("select count(*)::text as count from pack_versions");
    expect(Number(packs[0]!.count)).toBeGreaterThanOrEqual(1);
    const accounts = await query<{ count: string }>("select count(*)::text as count from instructor_accounts");
    expect(accounts[0]!.count).toBe("0");
  }, 60_000);

  it("keeps the public schema's grants and default privileges, so an app role can use the rebuilt tables", async () => {
    const rows = await query<{ usage: boolean; select: boolean; insert: boolean }>(
      "select has_schema_privilege('reset_test_app', 'public', 'USAGE') as usage, "
      + "has_table_privilege('reset_test_app', 'public.pending_sign_ups', 'SELECT') as select, "
      + "has_table_privilege('reset_test_app', 'public.instructor_accounts', 'INSERT') as insert",
    );
    expect(rows[0]).toEqual({ usage: true, select: true, insert: true });
    const acls = await query<{ n: number }>("select count(*)::int as n from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace where n.nspname = 'public'");
    expect(acls[0]!.n).toBeGreaterThanOrEqual(1);
  });

  it("runs again on an already-reset database (the --confirm= form too)", async () => {
    const host = new URL(url).hostname;
    const result = await run([`--confirm=${host}`]);
    expect(result.errors).toEqual([]);
    expect(result.code).toBe(EXIT_OK);
    expect(result.all).toContain("instructor_accounts=0");
  }, 60_000);

  it("never prints the connection string's password", async () => {
    const password = new URL(url).password;
    const host = new URL(url).hostname;
    const outputs = [await run([]), await run(["--confirm", host])];
    for (const output of outputs) {
      expect(output.all).not.toContain(url);
      if (password.length > 0) {
        expect(output.all).not.toContain(password);
      }
    }
  }, 60_000);
});
