#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AppRuntime } from "../../../../src/app-runtime.js";

const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const VERIFY_ROOT = join(ROOT, ".verification");
const CURRENT_FILE = join(VERIFY_ROOT, "CURRENT");

function getRunPort(runDir: string): number {
  const portFile = join(runDir, "port");
  if (existsSync(portFile)) {
    const parsed = Number(readFileSync(portFile, "utf8").trim());
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return 8888;
}

function getMcpUrl(runDir: string): string {
  return `http://localhost:${getRunPort(runDir)}/mcp`;
}

function getDevLogPath(runDir: string): string {
  const port = getRunPort(runDir);
  return join(ROOT, port === 8888
    ? ".netlify/dev-local.log"
    : `.netlify/dev-local-${port}.log`);
}

function utcStamp(): string {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function getRunDir(): string {
  if (!existsSync(CURRENT_FILE)) {
    throw new Error("No active verification run (.verification/CURRENT missing). Run launch.sh first.");
  }
  const id = readFileSync(CURRENT_FILE, "utf8").trim();
  const dir = join(VERIFY_ROOT, id);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function loadVars(runDir: string): Record<string, string> {
  const file = join(runDir, "vars.json");
  if (!existsSync(file)) {
    return {};
  }
  return JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
}

function saveVars(runDir: string, vars: Record<string, string>): void {
  writeFileSync(join(runDir, "vars.json"), `${JSON.stringify(vars, null, 2)}\n`, "utf8");
}

function interpolate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => {
    if (!(key in vars)) {
      throw new Error(`Missing saved var '{{${key}}}'. Run 'vmcp vars' to see available vars.`);
    }
    return vars[key]!;
  });
}

function getByDotPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split(".")) {
    if (cur === null || cur === undefined || typeof cur !== "object") {
      return undefined;
    }
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function redactValue(value: unknown, secrets: Set<string>, keyName?: string): unknown {
  if (keyName && (/token$/i.test(keyName) || /^password$/i.test(keyName) || /^x-api-key$/i.test(keyName) || /^authorization$/i.test(keyName))) {
    return `<redacted ${keyName}>`;
  }
  if (typeof value === "string") {
    let out = value;
    for (const secret of secrets) {
      if (secret.length >= 6 && out.includes(secret)) {
        out = out.split(secret).join("<redacted>");
      }
    }
    return out;
  }
  if (Array.isArray(value)) {
    return value.map(item => redactValue(item, secrets));
  }
  if (value && typeof value === "object") {
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      copy[k] = redactValue(v, secrets, k);
    }
    return copy;
  }
  return value;
}

function nextEvidenceFile(runDir: string, feature: string, label: string): string {
  const dir = join(runDir, feature);
  mkdirSync(dir, { recursive: true });
  const existing = readdirSync(dir).filter(f => /^\d{2}-/.test(f));
  const next = String(existing.length + 1).padStart(2, "0");
  return join(dir, `${next}-${label}.json`);
}

function loadApiKey(): string {
  const config = AppRuntime.loadEnvConfig();
  return config.apiKey ?? "";
}

function extractMongoUriFromDevLog(runDir: string): string | undefined {
  const logPath = getDevLogPath(runDir);
  if (!existsSync(logPath)) {
    return undefined;
  }
  const text = readFileSync(logPath, "utf8");
  const match = /mongodb:\/\/127\.0\.0\.1:\d+\/[^\s"']*/.exec(text);
  return match?.[0];
}

async function sendHttpRpc(
  mcpUrl: string,
  payload: unknown,
  headers: Record<string, string>,
): Promise<{ status: number; headers: Record<string, string>; body: unknown }> {
  const res = await fetch(mcpUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "accept": "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  }
  catch {
    // Keep raw text when not JSON
  }
  const resHeaders: Record<string, string> = {};
  res.headers.forEach((v, k) => {
    resHeaders[k] = v;
  });
  return { status: res.status, headers: resHeaders, body };
}

async function sendStdioRpc(
  messages: unknown[],
  extraEnv: Record<string, string> = {},
): Promise<{ responses: unknown[]; rawStdoutLines: string[]; stderr: string; exitCode: number | null }> {
  const expectedIds = new Set(
    messages
      .map(m => (m as { id?: number | string }).id)
      .filter((id): id is number | string => id !== undefined),
  );
  return new Promise((resolve, reject) => {
    const child = spawn("node", ["--import", "tsx", "scripts/mcp-stdio.ts"], {
      cwd: ROOT,
      env: { ...process.env, ...extraEnv },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let ended = false;
    const seenIds = new Set<number | string>();
    const finishInput = (): void => {
      if (!ended) {
        ended = true;
        child.stdin.end();
      }
    };
    const timer = setTimeout(() => {
      finishInput();
      child.kill("SIGTERM");
    }, 15_000);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      for (const line of stdout.split("\n")) {
        if (line.trim().length === 0) {
          continue;
        }
        try {
          const parsed = JSON.parse(line) as { id?: number | string };
          if (parsed.id !== undefined) {
            seenIds.add(parsed.id);
          }
        }
        catch {
          // Incomplete chunk or non-JSON line; checked on close
        }
      }
      if ([...expectedIds].every(id => seenIds.has(id))) {
        finishInput();
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (exitCode) => {
      clearTimeout(timer);
      const lines = stdout.split("\n").filter(l => l.trim().length > 0);
      const responses = lines.map((line) => {
        try {
          return JSON.parse(line) as unknown;
        }
        catch {
          return { __nonJsonStdoutLine: line };
        }
      });
      resolve({ responses, rawStdoutLines: lines, stderr, exitCode });
    });
    for (const msg of messages) {
      child.stdin.write(`${JSON.stringify(msg)}\n`);
    }
    if (expectedIds.size === 0) {
      finishInput();
    }
  });
}

async function cmdInit(customId?: string, portArg?: string): Promise<void> {
  const runId = customId && customId.trim().length > 0
    ? customId.trim()
    : utcStamp();
  const port = portArg && /^\d+$/.test(portArg.trim())
    ? portArg.trim()
    : "8888";
  mkdirSync(VERIFY_ROOT, { recursive: true });
  const runDir = join(VERIFY_ROOT, runId);
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, "port"), `${port}\n`, "utf8");
  writeFileSync(CURRENT_FILE, `${runId}\n`, "utf8");
  process.stdout.write(`${runDir}\n`);
}

async function cmdDoctor(): Promise<void> {
  const runDir = getRunDir();
  const mcpUrl = getMcpUrl(runDir);
  const apiKey = loadApiKey();
  const gitHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const devLogPath = getDevLogPath(runDir);
  const devLog = existsSync(devLogPath)
    ? readFileSync(devLogPath, "utf8")
    : "";
  const stdoutLogPath = join(runDir, "dev-local.stdout.log");
  const stdoutLog = existsSync(stdoutLogPath)
    ? readFileSync(stdoutLogPath, "utf8")
    : "";

  const checks: Record<string, { ok: boolean; detail: string }> = {};
  checks.devReady = {
    ok: stdoutLog.includes("DEV READY") || devLog.includes("DEV READY"),
    detail: "DEV READY logged by dev:local",
  };
  checks.inMemoryMongo = {
    ok: devLog.includes("mongodb://127.0.0.1"),
    detail: `In-memory MongoDB URI (127.0.0.1) confirmed in ${devLogPath}`,
  };
  checks.apiKeyLoaded = {
    ok: apiKey.length > 0,
    detail: apiKey.length > 0
      ? "API key loaded via AppRuntime.loadEnvConfig()"
      : "No API key configured",
  };

  // GET /mcp -> 405 Allow: POST
  const getRes = await fetch(mcpUrl, { method: "GET" });
  checks.httpGet405 = {
    ok: getRes.status === 405 && getRes.headers.get("allow") === "POST",
    detail: `GET ${mcpUrl} -> ${getRes.status} (Allow: ${getRes.headers.get("allow") ?? "none"})`,
  };

  // POST /mcp without x-api-key -> 401
  const noKey = await sendHttpRpc(
    mcpUrl,
    { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
    {},
  );
  checks.httpNoKey401 = {
    ok: noKey.status === 401,
    detail: `POST ${mcpUrl} without x-api-key -> ${noKey.status}`,
  };

  // POST /mcp with x-api-key -> tools/list (25 tools) + check_api_health
  const listRes = await sendHttpRpc(
    mcpUrl,
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
    { "x-api-key": apiKey },
  );
  const httpTools = ((listRes.body as { result?: { tools?: unknown[] } })?.result?.tools) ?? [];
  checks.httpTools25 = {
    ok: listRes.status === 200 && httpTools.length === 25,
    detail: `POST ${mcpUrl} tools/list -> ${listRes.status}, ${httpTools.length} tools`,
  };

  const healthRes = await sendHttpRpc(
    mcpUrl,
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "check_api_health", arguments: {} } },
    { "x-api-key": apiKey },
  );
  const healthStatus = (healthRes.body as { result?: { structuredContent?: { status?: string } } })
    ?.result?.structuredContent?.status;
  checks.httpHealthOk = {
    ok: healthRes.status === 200 && healthStatus === "ok",
    detail: `POST /mcp check_api_health -> status=${String(healthStatus)}`,
  };

  // Local stdio check: initialize + tools/list (25 tools) + pure JSON stdout
  const stdioOut = await sendStdioRpc([
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "vmcp-doctor", version: "1.0.0" } },
    },
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
  ]);
  const nonJsonStdout = stdioOut.responses.some(r => typeof r === "object" && r !== null && "__nonJsonStdoutLine" in r);
  const stdioList = stdioOut.responses.find(r => (r as { id?: number })?.id === 2) as
    | { result?: { tools?: unknown[] } }
    | undefined;
  const stdioToolCount = stdioList?.result?.tools?.length ?? 0;
  checks.stdioTools25AndCleanStdout = {
    ok: !nonJsonStdout && stdioToolCount === 25,
    detail: `stdio tools/list -> ${stdioToolCount} tools, nonJsonStdout=${String(nonJsonStdout)}`,
  };

  const allOk = Object.values(checks).every(c => c.ok);
  const report = {
    gitHead,
    healthy: allOk,
    checks,
    checkedAt: new Date().toISOString(),
  };
  writeFileSync(join(runDir, "doctor.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  process.stdout.write(`${allOk
    ? "DOCTOR HEALTHY"
    : "DOCTOR UNHEALTHY"} (${gitHead})\n`);
  for (const [k, v] of Object.entries(checks)) {
    process.stdout.write(`  [${v.ok
      ? "OK"
      : "FAIL"}] ${k}: ${v.detail}\n`);
  }
  if (!allOk) {
    process.exit(1);
  }
}

async function cmdRaw(argv: string[]): Promise<void> {
  const [feature, label, method, ...rest] = argv;
  if (!feature || !label || !method) {
    throw new Error("Usage: vmcp raw <feature> <label> <METHOD> [--no-key] [--expect <status>]");
  }
  const runDir = getRunDir();
  const mcpUrl = getMcpUrl(runDir);
  const apiKey = loadApiKey();
  let noKey = false;
  let expectStatus: number | undefined;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--no-key") {
      noKey = true;
    }
    else if (rest[i] === "--expect") {
      expectStatus = Number(rest[++i]);
    }
  }
  const headers: Record<string, string> = {};
  if (!noKey && apiKey) {
    headers["x-api-key"] = apiKey;
  }
  if (method.toUpperCase() === "POST") {
    headers["content-type"] = "application/json";
    headers.accept = "application/json, text/event-stream";
  }
  const res = await fetch(mcpUrl, {
    method: method.toUpperCase(),
    headers,
    ...(method.toUpperCase() === "POST"
      ? { body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) }
      : {}),
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  }
  catch {
    // keep raw
  }
  const pass = expectStatus === undefined || res.status === expectStatus;
  const secrets = new Set<string>(apiKey
    ? [apiKey]
    : []);
  const evidencePath = nextEvidenceFile(runDir, feature, label);
  const evidence = {
    transport: "http-raw",
    method: method.toUpperCase(),
    url: mcpUrl,
    requestHeaders: redactValue(headers, secrets),
    status: res.status,
    allowHeader: res.headers.get("allow"),
    body: redactValue(body, secrets),
    expectStatus,
    verdict: pass
      ? "PASS"
      : "FAIL",
  };
  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  process.stdout.write(`${evidence.verdict} ${res.status} ${method.toUpperCase()} /mcp -> ${evidencePath}\n`);
  if (!pass) {
    process.exit(1);
  }
}

async function cmdCall(argv: string[]): Promise<void> {
  const [feature, label, toolName, ...rest] = argv;
  if (!feature || !label || !toolName) {
    throw new Error("Usage: vmcp call <feature> <label> <toolName> [--transport http|stdio] [--auth <var>] [--json '<args>'] [--no-key] [--expect-error] [--expect-code <CODE>] [--expect-field <path>=<val>]... [--save <var>=<path>]...");
  }
  const runDir = getRunDir();
  const vars = loadVars(runDir);
  const apiKey = loadApiKey();

  let transport: "http" | "stdio" = "http";
  let authVar: string | undefined;
  let jsonArg = "{}";
  let noKey = false;
  let expectError = false;
  let expectCode: string | undefined;
  const expectFields: Array<[string, string]> = [];
  const saves: Array<[string, string]> = [];

  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === "--transport") {
      transport = rest[++i] as "http" | "stdio";
    }
    else if (flag === "--auth") {
      authVar = rest[++i];
    }
    else if (flag === "--json") {
      jsonArg = rest[++i] ?? "{}";
    }
    else if (flag === "--no-key") {
      noKey = true;
    }
    else if (flag === "--expect-error") {
      expectError = true;
    }
    else if (flag === "--expect-code") {
      expectCode = rest[++i];
      expectError = true;
    }
    else if (flag === "--expect-field") {
      const raw = rest[++i] ?? "";
      const eq = raw.indexOf("=");
      expectFields.push([raw.slice(0, eq), interpolate(raw.slice(eq + 1), vars)]);
    }
    else if (flag === "--save") {
      const raw = rest[++i] ?? "";
      const eq = raw.indexOf("=");
      saves.push([raw.slice(0, eq), raw.slice(eq + 1)]);
    }
  }

  const parsedArgs = JSON.parse(interpolate(jsonArg, vars)) as Record<string, unknown>;
  const rpcPayload = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: toolName,
      arguments: parsedArgs,
    },
  };

  const secrets = new Set<string>();
  if (apiKey) {
    secrets.add(apiKey);
  }
  for (const [k, v] of Object.entries(vars)) {
    if (/token$/i.test(k) || /password/i.test(k)) {
      secrets.add(v);
    }
  }

  let httpStatus: number | undefined;
  let mcpResult: { isError?: boolean; structuredContent?: unknown; content?: Array<{ type: string; text?: string }> } | undefined;
  let rawResponse: unknown;
  let stderrText: string | undefined;

  if (transport === "http") {
    const mcpUrl = getMcpUrl(runDir);
    const headers: Record<string, string> = {};
    if (!noKey && apiKey) {
      headers["x-api-key"] = apiKey;
    }
    if (authVar) {
      const tokenVal = vars[authVar];
      if (!tokenVal) {
        throw new Error(`Missing saved auth var '${authVar}'.`);
      }
      headers.authorization = `Bearer ${tokenVal}`;
      secrets.add(tokenVal);
    }
    const res = await sendHttpRpc(mcpUrl, rpcPayload, headers);
    httpStatus = res.status;
    rawResponse = res.body;
    mcpResult = (res.body as { result?: typeof mcpResult })?.result;
  }
  else {
    const extraEnv: Record<string, string> = {};
    const mongoUri = extractMongoUriFromDevLog(runDir);
    if (mongoUri) {
      extraEnv.MONGODB_URI = mongoUri;
      extraEnv.MONGODB_DB_NAME = "diabe_teach_test";
    }
    if (authVar) {
      const tokenVal = vars[authVar];
      if (!tokenVal) {
        throw new Error(`Missing saved auth var '${authVar}'.`);
      }
      let tokenKind: string | undefined;
      try {
        const seg = tokenVal.split(".")[1];
        if (seg) {
          tokenKind = (JSON.parse(Buffer.from(seg, "base64url").toString("utf8")) as { kind?: string }).kind;
        }
      }
      catch {
        // Fallback to var-name heuristic for non-JWT tokens
      }
      if (tokenKind === "account" || (!tokenKind && /account/i.test(authVar))) {
        extraEnv.DIABE_TEACH_ACCOUNT_TOKEN = tokenVal;
      }
      else {
        extraEnv.DIABE_TEACH_CAPABILITY_TOKEN = tokenVal;
      }
      secrets.add(tokenVal);
    }
    const out = await sendStdioRpc(
      [
        {
          jsonrpc: "2.0",
          id: 0,
          method: "initialize",
          params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "vmcp-stdio", version: "1.0.0" } },
        },
        rpcPayload,
      ],
      extraEnv,
    );
    stderrText = out.stderr;
    const callReply = out.responses.find(r => (r as { id?: number })?.id === 1);
    rawResponse = callReply;
    mcpResult = (callReply as { result?: typeof mcpResult })?.result;
  }

  let parsedPayload: unknown = mcpResult?.structuredContent;
  if (parsedPayload === undefined) {
    const firstText = mcpResult?.content?.find(c => c.type === "text")?.text;
    if (firstText) {
      try {
        parsedPayload = JSON.parse(firstText);
      }
      catch {
        parsedPayload = { rawText: firstText };
      }
    }
    else {
      parsedPayload = rawResponse;
    }
  }

  const failures: string[] = [];
  const actualIsError = mcpResult?.isError === true;
  if (expectError && !actualIsError) {
    failures.push("Expected MCP tool error (isError: true), got success.");
  }
  if (!expectError && actualIsError) {
    failures.push(`Expected MCP tool success, got isError: true (${JSON.stringify(parsedPayload)}).`);
  }
  if (expectCode !== undefined) {
    const actualCode = String(getByDotPath(parsedPayload, "code") ?? "");
    if (actualCode !== expectCode) {
      failures.push(`Expected error code '${expectCode}', got '${actualCode}'.`);
    }
  }
  for (const [dotPath, expectedVal] of expectFields) {
    const actualVal = String(getByDotPath(parsedPayload, dotPath) ?? "");
    if (actualVal !== expectedVal) {
      failures.push(`Expected field '${dotPath}'='${expectedVal}', got '${actualVal}'.`);
    }
  }

  if (failures.length === 0) {
    for (const [varName, dotPath] of saves) {
      const val = getByDotPath(parsedPayload, dotPath);
      if (val === undefined || val === null) {
        failures.push(`Cannot save '${varName}' from missing path '${dotPath}'.`);
      }
      else {
        const strVal = String(val);
        vars[varName] = strVal;
        if (/token$/i.test(varName)) {
          secrets.add(strVal);
        }
      }
    }
    saveVars(runDir, vars);
  }

  const verdict = failures.length === 0
    ? "PASS"
    : "FAIL";
  const evidencePath = nextEvidenceFile(runDir, feature, label);
  const evidence = {
    transport,
    toolName,
    authVar: authVar ?? null,
    arguments: redactValue(parsedArgs, secrets),
    ...(httpStatus !== undefined
      ? { httpStatus }
      : {}),
    isError: actualIsError,
    payload: redactValue(parsedPayload, secrets),
    ...(stderrText !== undefined
      ? { stderrLogLines: stderrText.split("\n").filter(Boolean).length }
      : {}),
    failures,
    verdict,
  };
  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  process.stdout.write(`${verdict} [${transport}] ${toolName} -> ${evidencePath}\n`);
  process.stdout.write(`${JSON.stringify(evidence.payload)}\n`);
  if (failures.length > 0) {
    for (const f of failures) {
      process.stderr.write(`  FAIL: ${f}\n`);
    }
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === "init") {
    await cmdInit(rest[0], rest[1]);
  }
  else if (cmd === "doctor") {
    await cmdDoctor();
  }
  else if (cmd === "call") {
    await cmdCall(rest);
  }
  else if (cmd === "raw") {
    await cmdRaw(rest);
  }
  else if (cmd === "vars") {
    const vars = loadVars(getRunDir());
    process.stdout.write(`${Object.keys(vars).sort().join("\n")}\n`);
  }
  else if (cmd === "set") {
    const raw = rest[0] ?? "";
    const eq = raw.indexOf("=");
    if (eq <= 0) {
      throw new Error("Usage: vmcp set <name>=<value>");
    }
    const runDir = getRunDir();
    const vars = loadVars(runDir);
    vars[raw.slice(0, eq)] = raw.slice(eq + 1);
    saveVars(runDir, vars);
  }
  else {
    throw new Error("Usage: vmcp <init|doctor|call|raw|vars|set> ...");
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error
    ? err.message
    : String(err)}\n`);
  process.exit(1);
});
