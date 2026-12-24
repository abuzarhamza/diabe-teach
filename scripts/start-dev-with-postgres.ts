#!/usr/bin/env node
/**
 * Starts Netlify Dev on Postgres: the sibling of `start-dev-with-mongodb.ts`
 * (postgres-adapter 07). MongoDB stays the default; this script is opt-in.
 *
 * 1. Starts Netlify's in-memory Postgres (`@netlify/database-dev`, PGlite
 *    behind a Postgres wire-protocol gateway) on a random free port.
 * 2. Applies the committed drizzle-kit migrations (`drizzle/migrations/`)
 *    with Drizzle's migrator, the same files the build step applies.
 * 3. Adds the System Pack (`PostgresSystemPackSeeder`, idempotent).
 * 4. Runs `netlify dev` with `DATABASE_PROVIDER=postgres` and `DATABASE_URL`
 *    pointing at a one-client-at-a-time relay in front of that Postgres.
 *
 * Why the relay: PGlite is a single session, and the gateway hands every
 * connection to it, so two connections would share one transaction state
 * (one's `rollback` undoes the other's writes). `netlify dev` runs each
 * invocation in its own worker thread with its own pool (one connection,
 * ended after the invocation; see `AppRuntime`), so concurrent requests would
 * open concurrent connections. The relay admits one client connection at a
 * time and queues the rest until it closes, which serialises requests the way
 * one Postgres session needs. Deployed Postgres has no such limit.
 *
 * Prints exactly one `DEV READY http://localhost:8888` line once every
 * function has loaded and `GET /api/v1/packs` answers with a non-404 status.
 * Then run BDD unchanged (this is what "test:bdd:postgres" means):
 *   npm run test:bdd                                  # every feature
 *   npm run test:bdd -- classroom-session-journey     # one feature
 *
 * Output also goes to `.netlify/dev-local.log` (emptied at each start), which
 * `npm run test:bdd` points at when a feature fails. Stop it with
 * `npm run dev:local:stop`, the same command as for `dev:local`.
 *
 * Usage:
 *   npm run dev:local:postgres
 *   LOG_LEVEL=silent npm run dev:local:postgres   # quiet server logs during BDD
 */

import type { ChildProcess } from "node:child_process";
import type { Server, Socket } from "node:net";
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, readdirSync } from "node:fs";
import { connect, createServer } from "node:net";
import { basename, extname } from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { NetlifyDB } from "@netlify/database-dev";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { PostgresCredentialStripper } from "../src/adapters/outbound/postgres/postgres-credential-stripper.js";
import { PostgresSystemPackSeeder } from "../src/adapters/outbound/postgres/postgres-system-pack-seeder.js";

const DEV_PORT = 8888;
const DEV_URL = `http://localhost:${DEV_PORT}`;
const READY_PROBE_PATH = "/api/v1/packs";
const READY_TIMEOUT_MS = 180_000;
const STOP_GRACE_MS = 5_000;
const FUNCTIONS_DIR = "netlify/functions";
const LOG_FILE = ".netlify/dev-local.log";
const MIGRATIONS_FOLDER = fileURLToPath(new URL("../drizzle/migrations", import.meta.url));
// eslint-disable-next-line no-control-regex
const ANSI = /\x1B\[[0-9;]*m/g;

let database: NetlifyDB | null = null;
let relay: Server | null = null;
let netlifyProcess: ChildProcess | null = null;
let shuttingDown = false;
const loadedFunctions = new Set<string>();
mkdirSync(".netlify", { recursive: true });
const logFile = createWriteStream(LOG_FILE, { flags: "w" });

/** Prints a line to the console and to the log file. */
function say(line: string, target: NodeJS.WriteStream = process.stdout): void {
  target.write(`${line}\n`);
  logFile.write(`${line}\n`);
}

function isShuttingDown(): boolean {
  return shuttingDown;
}

function expectedFunctions(): Set<string> {
  return new Set(
    readdirSync(FUNCTIONS_DIR, { withFileTypes: true })
      .filter(entry => entry.isFile() && [".ts", ".js", ".mts", ".mjs"].includes(extname(entry.name)))
      .map(entry => basename(entry.name, extname(entry.name))),
  );
}

/** Starts the in-memory Postgres, applies the migrations and adds the System Pack. */
async function startPostgres(): Promise<URL> {
  console.log("🚀 Starting in-memory Postgres (NetlifyDB)...");
  database = new NetlifyDB({
    logger: (...message: unknown[]) => say(`[postgres] ${message.map(String).join(" ")}`),
  });
  const url = new URL(await database.start());
  say(`✅ Postgres started at: ${PostgresCredentialStripper.strip(url.href)}`);

  const pool = new Pool({ connectionString: url.href, max: 1 });
  try {
    const db = drizzle({ client: pool });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    console.log("✅ Migrations applied");
    const { seededPackIds } = await new PostgresSystemPackSeeder(db).seed();
    console.log(`✅ System Pack seeded: ${seededPackIds.join(", ") || "already present"}`);
  }
  finally {
    await pool.end();
  }
  return url;
}

/**
 * A TCP relay to the Postgres at `target` that lets one client connection
 * through at a time; later ones wait (unread) until the current one closes.
 */
async function startSerialisingRelay(target: URL): Promise<URL> {
  const waiting: Socket[] = [];
  let busy = false;

  const admitNext = (): void => {
    if (busy) {
      return;
    }
    const client = waiting.shift();
    if (client === undefined) {
      return;
    }
    if (client.destroyed) {
      admitNext();
      return;
    }
    busy = true;
    const upstream = connect(Number(target.port), target.hostname);
    let released = false;
    const release = (): void => {
      if (released) {
        return;
      }
      released = true;
      client.destroy();
      upstream.destroy();
      busy = false;
      admitNext();
    };
    client.on("close", release);
    client.on("error", release);
    upstream.on("close", release);
    upstream.on("error", release);
    client.pipe(upstream);
    upstream.pipe(client);
  };

  relay = createServer((client) => {
    client.pause();
    client.on("error", () => client.destroy());
    waiting.push(client);
    admitNext();
  });
  await new Promise<void>((resolve, reject) => {
    relay!.once("error", reject);
    relay!.listen(0, "localhost", () => resolve());
  });
  const address = relay.address();
  if (address === null || typeof address === "string") {
    throw new Error("relay has no TCP address");
  }
  const relayUrl = new URL(target.href);
  relayUrl.port = String(address.port);
  say(`✅ One-connection-at-a-time relay at: ${PostgresCredentialStripper.strip(relayUrl.href)}`);
  return relayUrl;
}

/** Echoes child output and records every `Loaded function <name>` line. */
function forwardOutput(stream: NodeJS.ReadableStream | null, target: NodeJS.WriteStream): void {
  let pending = "";
  stream?.on("data", (chunk: Buffer) => {
    target.write(chunk);
    logFile.write(chunk);
    pending += chunk.toString("utf8");
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) {
      const match = /Loaded function (\S+)/.exec(line.replace(ANSI, ""));
      if (match?.[1]) {
        loadedFunctions.add(match[1]);
      }
    }
  });
}

function startNetlifyDev(databaseUrl: URL): void {
  console.log("🚀 Starting Netlify Dev (DATABASE_PROVIDER=postgres)...");

  // `detached` puts npx and everything it starts into one process group,
  // so shutdown can signal the whole tree with `process.kill(-pid)`.
  netlifyProcess = spawn("npx", ["netlify", "dev"], {
    stdio: ["inherit", "pipe", "pipe"],
    detached: true,
    env: {
      ...process.env,
      DATABASE_PROVIDER: "postgres",
      DATABASE_URL: databaseUrl.href,
      // Local runs keep the emailed-code step on (BDD and verify skills exercise
      // it); deployed sites default to off. Set it in the shell to override.
      SIGN_UP_EMAIL_VERIFICATION: process.env.SIGN_UP_EMAIL_VERIFICATION ?? "on",
    },
  });
  forwardOutput(netlifyProcess.stdout, process.stdout);
  forwardOutput(netlifyProcess.stderr, process.stderr);

  netlifyProcess.on("error", (err) => {
    console.error("❌ Failed to start Netlify Dev:", err);
    void shutdown(1);
  });

  netlifyProcess.on("exit", (code) => {
    console.log(`Netlify Dev exited with code ${code}`);
    void shutdown(code ?? 0);
  });
}

async function probeStatus(): Promise<number | null> {
  try {
    const response = await fetch(`${DEV_URL}${READY_PROBE_PATH}`, {
      signal: AbortSignal.timeout(5_000),
    });
    await response.body?.cancel();
    return response.status;
  }
  catch {
    return null;
  }
}

async function waitUntilReady(): Promise<void> {
  const expected = expectedFunctions();
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (!isShuttingDown() && Date.now() < deadline) {
    const allLoaded = [...expected].every(name => loadedFunctions.has(name));
    if (allLoaded) {
      const status = await probeStatus();
      if (status !== null && status !== 404) {
        say(`DEV LOG ${LOG_FILE}`);
        say(`DEV READY ${DEV_URL}`);
        return;
      }
    }
    await delay(500);
  }
  if (!isShuttingDown()) {
    const missing = [...expected].filter(name => !loadedFunctions.has(name));
    say(`DEV NOT READY after ${READY_TIMEOUT_MS / 1000}s (functions not loaded: ${missing.join(", ") || "none"}; ${READY_PROBE_PATH} still 404 or unreachable)`, process.stderr);
  }
}

function signalGroup(signal: NodeJS.Signals): void {
  const pid = netlifyProcess?.pid;
  if (pid === undefined) {
    return;
  }
  try {
    process.kill(-pid, signal);
  }
  catch {
    // The group is already gone.
  }
}

function groupAlive(): boolean {
  const pid = netlifyProcess?.pid;
  if (pid === undefined) {
    return false;
  }
  try {
    process.kill(-pid, 0);
    return true;
  }
  catch {
    return false;
  }
}

async function stopNetlifyGroup(): Promise<void> {
  signalGroup("SIGTERM");
  const deadline = Date.now() + STOP_GRACE_MS;
  while (groupAlive() && Date.now() < deadline) {
    await delay(200);
  }
  if (groupAlive()) {
    signalGroup("SIGKILL");
  }
}

async function shutdown(exitCode: number): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log("\n🧹 Cleaning up...");

  await stopNetlifyGroup();
  relay?.close();
  if (database) {
    await database.stop();
    console.log("✅ Postgres stopped");
  }
  process.exit(exitCode);
}

process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));
process.on("SIGHUP", () => void shutdown(0));

async function main(): Promise<void> {
  try {
    const postgresUrl = await startPostgres();
    const relayUrl = await startSerialisingRelay(postgresUrl);
    startNetlifyDev(relayUrl);
    await waitUntilReady();
  }
  catch (err) {
    console.error("❌ Failed to start:", err);
    await shutdown(1);
  }
}

void main();
