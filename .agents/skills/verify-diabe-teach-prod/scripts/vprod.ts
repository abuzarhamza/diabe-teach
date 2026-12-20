#!/usr/bin/env -S node --import tsx
/**
 * vprod: the verify-diabe-teach-prod target, doctor, probe, guard and evidence helper.
 * It checks a DEPLOYED diabe-teach site (production, or a Netlify deploy preview) and refuses writes
 * on production. Run every command from the repo root:
 *
 *   node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts target https://conceptchainedu.netlify.app
 *   node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts target https://deploy-preview-32--conceptchainedu.netlify.app [--allow-writes]
 *   node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts doctor
 *   node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts probe <feature> <label> GET /api/health --expect 200
 *   node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts probe <feature> <label> POST /api/v1/accounts/sign-up/verify --json '{}' --expect 400 --expect-code INVALID_REQUEST_BODY
 *   node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts guard        (prints the in-page guard for javascript_tool)
 *   <json or text on stdin> | node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts record <feature> <label>
 *   node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts keep <feature> <label> <screenshot-file>
 *   node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts cleanup
 *
 * Why not reuse verify-diabe-teach-web/scripts/vweb.ts: it exports nothing, hard-codes
 * http://localhost:5173 and its .verification/CURRENT run, and runs its CLI (and process.chdir) on
 * import, so it cannot be wrapped with a base URL without editing it. The record/keep/redact ideas
 * are carried over here.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../../..");
const VERIFY_ROOT = join(REPO_ROOT, ".verification");
const CURRENT_FILE = join(VERIFY_ROOT, "PROD_CURRENT");
const PROD_HOST = "conceptchainedu.netlify.app";
const PREVIEW_HOST = /^deploy-preview-(\d+)--conceptchainedu\.netlify\.app$/;
// The only non-GET requests allowed on a read-only target: an EMPTY JSON body, refused by the schema
// check (400 INVALID_REQUEST_BODY) before any database access.
const EMPTY_BODY_PROBES = ["/api/v1/accounts/sign-up/verify", "/api/v1/accounts/sign-up/resend"];
const JWT = /eyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]{5,}/g;

interface Target {
  url: string;
  host: string;
  label: string;
  allowWrites: boolean;
  setAt: string;
}

function fail(message: string): never {
  throw new Error(message);
}

function runDir(): string {
  if (!existsSync(CURRENT_FILE))
    fail("No target. Run `vprod.ts target <url>` first.");
  return join(VERIFY_ROOT, readFileSync(CURRENT_FILE, "utf8").trim());
}

function target(): Target {
  const file = join(runDir(), "target.json");
  if (!existsSync(file))
    fail("No target. Run `vprod.ts target <url>` first.");
  const t = JSON.parse(readFileSync(file, "utf8")) as Target;
  // Belt and braces: whatever the file says, production is never writable.
  return { ...t, allowWrites: t.allowWrites && t.host !== PROD_HOST && PREVIEW_HOST.test(t.host) };
}

function rel(file: string): string {
  return relative(REPO_ROOT, file);
}

function redact(value: unknown, key = ""): unknown {
  if (typeof value === "string") {
    if (/token$|password|secret|apikey/i.test(key))
      return `<redacted ${key}: ${value.length} chars>`;
    return value.replace(JWT, "<redacted jwt>");
  }
  if (Array.isArray(value))
    return value.map(item => redact(item));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [
      k,
      redact(v, k),
    ]));
  }
  return value;
}

function nextPath(feature: string, label: string, ext: string): string {
  const dir = join(runDir(), target().label, feature);
  mkdirSync(dir, { recursive: true });
  const index = String(readdirSync(dir).length + 1).padStart(2, "0");
  return join(dir, `${index}-${label}${ext}`);
}

function writeEvidence(feature: string, label: string, observed: unknown): string {
  const file = nextPath(feature, label, ".json");
  writeFileSync(file, `${JSON.stringify({
    feature,
    label,
    target: target().url,
    at: new Date().toISOString(),
    observed: redact(observed),
  }, null, 2)}\n`);
  return file;
}

function setTarget(args: string[]): void {
  const raw = args.find(a => !a.startsWith("--"));
  if (!raw)
    fail("usage: vprod.ts target <https://host> [--allow-writes] [--run <id>]");
  const url = new URL(raw);
  const host = url.host;
  const preview = PREVIEW_HOST.exec(host);
  if (url.protocol !== "https:" || (host !== PROD_HOST && !preview))
    fail(`refusing ${url.origin}: only https://${PROD_HOST} or https://deploy-preview-<n>--${PROD_HOST} are targets`);
  const allowWrites = args.includes("--allow-writes");
  if (allowWrites && host === PROD_HOST)
    fail(`refusing --allow-writes on ${PROD_HOST}: production is read-only for agents. Use the Human checklist in SKILL.md.`);
  const runIndex = args.indexOf("--run");
  const runId = runIndex >= 0
    ? args[runIndex + 1]
    : `prod-${new Date().toLocaleDateString("en-CA")}`;
  if (!runId || !/^prod-[\w.-]+$/.test(runId))
    fail("--run must look like prod-<something>");
  mkdirSync(join(VERIFY_ROOT, runId), { recursive: true });
  writeFileSync(CURRENT_FILE, `${runId}\n`);
  const t: Target = {
    url: url.origin,
    host,
    label: preview
      ? `preview-${preview[1]}`
      : "production",
    allowWrites,
    setAt: new Date().toISOString(),
  };
  writeFileSync(join(VERIFY_ROOT, runId, "target.json"), `${JSON.stringify(t, null, 2)}\n`);
  console.log(`TARGET ${t.url} (${t.label}) ${allowWrites ? "WRITES ALLOWED: the human named this preview and confirmed it uses the dev database" : "READ-ONLY"}`);
  console.log(`evidence dir ${rel(join(VERIFY_ROOT, runId, t.label))}`);
}

async function fetchText(url: string, init?: RequestInit): Promise<{ status: number | null; headers: Headers | null; text: string }> {
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
      ...init,
    });
    return { status: response.status, headers: response.headers, text: await response.text() };
  }
  catch {
    return { status: null, headers: null, text: "" };
  }
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(text) as unknown;
    return value !== null && typeof value === "object"
      ? value as Record<string, unknown>
      : null;
  }
  catch {
    return null;
  }
}

function isEmptyObject(body: string | undefined): boolean {
  const value = body === undefined
    ? null
    : parseJson(body);
  return value !== null && !Array.isArray(value) && Object.keys(value).length === 0;
}

/** Refuses anything a read-only target must not receive. Returns the reason, or null when allowed. */
function writeRefusal(t: Target, method: string, path: string, body: string | undefined): string | null {
  if (["GET", "HEAD"].includes(method))
    return null;
  if (t.allowWrites)
    return null;
  if (method === "POST" && EMPTY_BODY_PROBES.includes(path) && isEmptyObject(body))
    return null;
  return `refusing ${method} ${path} on ${t.host} (read-only): only GET/HEAD, or POST {} to ${EMPTY_BODY_PROBES.join(" / ")}`;
}

async function doctor(): Promise<void> {
  const t = target();
  const login = await fetchText(`${t.url}/login`);
  const health = await fetchText(`${t.url}/api/health`);
  const nope = await fetchText(`${t.url}/api/nope`);
  const scripts = [
    ...login.text.matchAll(/<(?:script|link)[^>]+(?:src|href)="(\/assets\/[^"]+\.js)"/g),
  ].map(m => m[1]!);
  let bundle = "";
  for (const src of new Set(scripts))
    bundle += (await fetchText(`${t.url}${src}`)).text;
  const hsts = login.headers?.get("strict-transport-security") ?? "";
  const healthBody = parseJson(health.text);
  const nopeBody = parseJson(nope.text);
  const emailCodeFlow = bundle.includes("Enter your code") && bundle.includes("sign-up/verify");
  const probes: Record<string, { status: number | null; code: unknown }> = {};
  if (emailCodeFlow) {
    for (const path of EMPTY_BODY_PROBES) {
      const refusal = writeRefusal(t, "POST", path, "{}");
      if (refusal)
        fail(refusal);
      const r = await fetchText(`${t.url}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "accept": "application/json" },
        body: "{}",
      });
      probes[path] = { status: r.status, code: parseJson(r.text)?.code ?? null };
    }
  }
  const checks: Record<string, boolean | "not deployed yet"> = {
    "GET /login -> 200 with the React root": login.status === 200 && login.text.includes("id=\"root\""),
    "GET /api/health -> 200 {\"status\":\"ok\"}": health.status === 200 && healthBody?.status === "ok",
    "HSTS header on /login": /max-age=\d+/.test(hsts),
    "GET /api/nope -> 404 JSON ROUTE_NOT_FOUND": nope.status === 404 && nopeBody?.code === "ROUTE_NOT_FOUND",
    "served JS found": bundle.length > 0,
    "served JS has no x-api-key header and no VITE_API_KEY": bundle.length > 0 && !/x-api-key|VITE_API_KEY/i.test(bundle),
  };
  for (const path of EMPTY_BODY_PROBES) {
    checks[`POST {} ${path} -> 400 INVALID_REQUEST_BODY`] = emailCodeFlow
      ? probes[path]?.status === 400 && probes[path]?.code === "INVALID_REQUEST_BODY"
      : "not deployed yet";
  }
  const report = {
    at: new Date().toISOString(),
    target: t,
    statuses: { login: login.status, health: health.status, apiNope: nope.status },
    hsts,
    bundle: {
      files: [
        ...new Set(scripts),
      ],
      bytes: bundle.length,
    },
    emailCodeFlow: emailCodeFlow ? "deployed" : "not deployed yet",
    emptyBodyProbes: probes,
    checks,
    healthy: Object.values(checks).every(v => v !== false),
  };
  for (const [name, ok] of Object.entries(checks)) {
    console.log(`${ok === true
      ? "OK  "
      : ok === false
        ? "FAIL"
        : "SKIP"} ${name}${ok === "not deployed yet"
      ? " (email-code flow not deployed yet)"
      : ""}`);
  }
  console.log(`email-code flow (Enter your code, /verify-email): ${report.emailCodeFlow}`);
  const dir = join(runDir(), t.label);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "doctor.json");
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`evidence ${rel(file)}`);
  console.log(report.healthy ? "DOCTOR HEALTHY" : "DOCTOR UNHEALTHY");
  process.exitCode = report.healthy ? 0 : 1;
}

async function probe(args: string[]): Promise<void> {
  const [feature, label, rawMethod, path, ...rest] = args;
  if (!feature || !label || !rawMethod || !path?.startsWith("/"))
    fail("usage: vprod.ts probe <feature> <label> <METHOD> </path> [--json '<body>'] [--expect <status>] [--expect-code <CODE>]");
  const method = rawMethod.toUpperCase();
  const flag = (name: string): string | undefined => {
    const i = rest.indexOf(name);
    return i >= 0
      ? rest[i + 1]
      : undefined;
  };
  const body = flag("--json");
  const t = target();
  const refusal = writeRefusal(t, method, path, body);
  if (refusal)
    fail(refusal);
  const headers: Record<string, string> = { accept: "application/json" };
  if (body !== undefined)
    headers["content-type"] = "application/json";
  const r = await fetchText(`${t.url}${path}`, { method, headers, body });
  const json = parseJson(r.text);
  const expect = flag("--expect");
  const expectCode = flag("--expect-code");
  const ok = (expect === undefined || String(r.status) === expect) && (expectCode === undefined || json?.code === expectCode);
  const file = writeEvidence(feature, label, {
    request: { method, path, body: body ?? null },
    response: {
      status: r.status,
      contentType: r.headers?.get("content-type") ?? null,
      hsts: r.headers?.get("strict-transport-security") ?? null,
      body: json ?? r.text.slice(0, 300),
    },
    expected: { status: expect ?? null, code: expectCode ?? null },
    ok,
  });
  console.log(`${ok ? "OK  " : "FAIL"} ${method} ${path} -> ${r.status}${json?.code
    ? ` ${String(json.code)}`
    : ""}`);
  console.log(`evidence ${rel(file)}`);
  process.exitCode = ok ? 0 : 1;
}

function guard(): void {
  const t = target();
  const source = readFileSync(join(HERE, "guard.js"), "utf8")
    .split("\n")
    .filter(line => !line.startsWith("//") && !line.startsWith("/* global"))
    .join("\n")
    .replace("const CONFIG = __VPROD_CONFIG__;", `const CONFIG = ${JSON.stringify({ host: t.host, allowWrites: t.allowWrites })};`);
  process.stdout.write(source);
}

function record(args: string[]): void {
  const [feature, label] = args;
  if (!feature || !label)
    fail("usage: <stdin> | vprod.ts record <feature> <label>");
  const input = readFileSync(0, "utf8");
  const parsed = parseJson(input);
  let file: string;
  if (parsed) {
    file = writeEvidence(feature, label, parsed);
  }
  else {
    file = nextPath(feature, label, ".txt");
    writeFileSync(file, input.replace(JWT, "<redacted jwt>"));
  }
  console.log(`evidence ${rel(file)}`);
}

function keep(args: string[]): void {
  const [feature, label, source] = args;
  if (!feature || !label || !source || !existsSync(source))
    fail("usage: vprod.ts keep <feature> <label> <existing screenshot file>");
  const file = nextPath(feature, label, extname(source) || ".png");
  copyFileSync(source, file);
  console.log(`evidence ${rel(file)}  (you looked at it: no token, no personal data)`);
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory()
      ? listFiles(full)
      : [full];
  });
}

function cleanup(): void {
  const dir = runDir();
  const targetFile = join(dir, "target.json");
  // Drop any write permission so a later run has to ask the human again.
  if (existsSync(targetFile)) {
    const t = JSON.parse(readFileSync(targetFile, "utf8")) as Target;
    writeFileSync(targetFile, `${JSON.stringify({ ...t, allowWrites: false }, null, 2)}\n`);
  }
  const files = listFiles(dir);
  const leaks = files.filter(f => !/\.(?:png|jpe?g|webp)$/i.test(f) && new RegExp(JWT.source).test(readFileSync(f, "utf8")));
  for (const f of files)
    console.log(`kept ${rel(f)}`);
  if (leaks.length > 0) {
    console.log(`CLEANUP FAILED: JWT-shaped text in ${leaks.map(rel).join(", ")}`);
    process.exitCode = 1;
    return;
  }
  console.log(`EVIDENCE KEPT ${files.length} file(s) in ${rel(dir)}. Close the browser tabs you opened (tabs_close_mcp); this script cannot.`);
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  const commands: Record<string, () => void | Promise<void>> = {
    target: () => setTarget(args),
    doctor,
    probe: () => probe(args),
    guard,
    record: () => record(args),
    keep: () => keep(args),
    cleanup,
  };
  const run = command ? commands[command] : undefined;
  if (!run) {
    console.error("usage: vprod.ts target <url> [--allow-writes] | doctor | probe <feature> <label> <METHOD> <path> [...] | guard | record <feature> <label> | keep <feature> <label> <file> | cleanup");
    process.exitCode = 2;
    return;
  }
  await run();
}

main().catch((error: unknown) => {
  console.error(`vprod: ${error instanceof Error
    ? error.message
    : String(error)}`);
  process.exitCode = 2;
});
