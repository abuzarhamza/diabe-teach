import type { FakeEmailSender } from "../../src/adapters/outbound/email/fake-email-sender.js";
import { PassThrough } from "node:stream";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { describe, expect, it } from "vitest";
import { createDiabeTeachMcpServer } from "../../src/adapters/inbound/mcp/create-mcp-server.js";
import { PinoLogger } from "../../src/adapters/outbound/pino-logger.js";
import { InMemoryLogSink } from "../support/in-memory-log-sink.js";
import {
  createConnectedMcpHarness,
  createInMemoryMcpDependencies,
  MCP_TEST_SIGN_UP_CODE,
  parseToolJson,
  signUpTeacherViaMcp,
} from "./mcp-test-harness.js";

describe("mCP server: health, Instructor Accounts, auth and stdio isolation", () => {
  it("the sign-up and resend tool descriptions name EMAIL_NOT_SENT (503) for an email that cannot be sent", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const { tools } = await harness.client.listTools();
      const byName = new Map(tools.map(t => [t.name, t]));

      for (const name of ["sign_up_instructor", "resend_sign_up_code"]) {
        expect(byName.get(name)?.description, name).toMatch(/EMAIL_NOT_SENT \(503\)/);
      }
    }
    finally {
      await harness.close();
    }
  });

  it("the sign-up tool description names both answers: a code emailed, or the account at once when verification is off", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const { tools } = await harness.client.listTools();
      const description = tools.find(t => t.name === "sign_up_instructor")?.description;

      expect(description).toMatch(/code-sent/);
      expect(description).toMatch(/verify_sign_up/);
      expect(description).toMatch(/SIGN_UP_EMAIL_VERIFICATION/);
      expect(description).toMatch(/Account Token/);
    }
    finally {
      await harness.close();
    }
  });

  it("with SIGN_UP_EMAIL_VERIFICATION=off, sign_up_instructor creates the account at once and returns a working Account Token, emailing nothing", async () => {
    const world = createInMemoryMcpDependencies();
    const harness = await createConnectedMcpHarness(undefined, {
      ...world,
      deps: { ...world.deps, signUpEmailVerification: "off" },
    });
    try {
      const signUpRes = await harness.client.callTool({
        name: "sign_up_instructor",
        arguments: { email: "Dr.Rahman@AKU.edu", password: "correct-horse-battery-staple" },
      });
      expect(signUpRes.isError).not.toBe(true);
      const signedUp = parseToolJson<{ accountId: string; email: string; accountToken: string; expiresAt: string }>(signUpRes);
      expect(signedUp.email).toBe("dr.rahman@aku.edu");
      expect(signUpRes.structuredContent).toEqual(signedUp);
      expect((harness.deps.emailSender as FakeEmailSender).sent).toHaveLength(0);
      expect(await harness.deps.pendingSignUpRepo.findByEmail("dr.rahman@aku.edu")).toBeNull();

      const meRes = await harness.client.callTool({
        name: "get_current_instructor_account",
        arguments: { accountToken: signedUp.accountToken },
      });
      expect(meRes.isError).not.toBe(true);
      expect(parseToolJson<{ accountId: string }>(meRes).accountId).toBe(signedUp.accountId);

      const verifyRes = await harness.client.callTool({
        name: "verify_sign_up",
        arguments: { email: "dr.rahman@aku.edu", code: MCP_TEST_SIGN_UP_CODE },
      });
      expect(parseToolJson<{ code: string }>(verifyRes).code).toBe("SIGN_UP_NOT_FOUND");
    }
    finally {
      await harness.close();
    }
  });

  it("lists health and Instructor Account tools with root object schemas and accurate annotations", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const { tools } = await harness.client.listTools();
      const byName = new Map(tools.map(t => [t.name, t]));

      expect(byName.get("check_api_health")).toMatchObject({
        inputSchema: { type: "object" },
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      });
      expect(byName.get("sign_up_instructor")).toMatchObject({
        inputSchema: { type: "object" },
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      });
      expect(byName.get("verify_sign_up")).toMatchObject({
        inputSchema: { type: "object" },
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      });
      expect(byName.get("resend_sign_up_code")).toMatchObject({
        inputSchema: { type: "object" },
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      });
      expect(byName.get("sign_in_instructor")).toMatchObject({
        inputSchema: { type: "object" },
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      });
      expect(byName.get("get_current_instructor_account")).toMatchObject({
        inputSchema: { type: "object" },
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      });
    }
    finally {
      await harness.close();
    }
  });

  it("checks API health without authentication and returns structuredContent + JSON text", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const result = await harness.client.callTool({
        name: "check_api_health",
        arguments: {},
      });

      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toEqual({ status: "ok" });
      expect(parseToolJson(result)).toEqual({ status: "ok" });
    }
    finally {
      await harness.close();
    }
  });

  it("signs up, signs in, reads current Instructor Account, and refuses duplicate/short/invalid credentials", async () => {
    const harness = await createConnectedMcpHarness();
    const secretPassword = "correct-horse-battery-staple";
    const teacherEmail = "Dr.Rahman@AKU.edu";
    try {
      // Short password refused
      const shortRes = await harness.client.callTool({
        name: "sign_up_instructor",
        arguments: { email: teacherEmail, password: "short" },
      });
      expect(shortRes.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(shortRes).code).toMatch(/INVALID_ACCOUNT_PASSWORD|INVALID_REQUEST_BODY/);

      // Valid sign-up emails a code; no account or token yet
      const signUpRes = await harness.client.callTool({
        name: "sign_up_instructor",
        arguments: { email: teacherEmail, password: secretPassword },
      });
      expect(signUpRes.isError).not.toBe(true);
      expect(signUpRes.structuredContent).toEqual({ status: "code-sent", resendAfterSec: 60 });
      const emails = (harness.deps.emailSender as FakeEmailSender).sent;
      expect(emails).toHaveLength(1);
      expect(emails[0]?.to).toBe("dr.rahman@aku.edu");
      expect(emails[0]?.text).toContain(MCP_TEST_SIGN_UP_CODE);

      // A wrong code counts a try
      const wrongRes = await harness.client.callTool({
        name: "verify_sign_up",
        arguments: { email: teacherEmail, code: "AAAAAAAA" },
      });
      expect(wrongRes.isError).toBe(true);
      expect(parseToolJson<{ code: string; details: unknown }>(wrongRes)).toMatchObject({
        code: "SIGN_UP_CODE_WRONG",
        details: { triesLeft: 4 },
      });

      // The right code creates the account and signs it in
      const verifyRes = await harness.client.callTool({
        name: "verify_sign_up",
        arguments: { email: teacherEmail, code: MCP_TEST_SIGN_UP_CODE },
      });
      expect(verifyRes.isError).not.toBe(true);
      const signedUp = parseToolJson<{
        accountId: string;
        email: string;
        accountToken: string;
        expiresAt: string;
      }>(verifyRes);
      expect(signedUp.email).toBe("dr.rahman@aku.edu");
      expect(signedUp.accountToken.length).toBeGreaterThan(20);
      expect(verifyRes.structuredContent).toEqual(signedUp);

      // Duplicate email refused
      const dupRes = await harness.client.callTool({
        name: "sign_up_instructor",
        arguments: { email: "dr.rahman@aku.edu", password: secretPassword },
      });
      expect(dupRes.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(dupRes).code).toBe("EMAIL_ALREADY_REGISTERED");

      // Sign-in returns fresh token
      const signInRes = await harness.client.callTool({
        name: "sign_in_instructor",
        arguments: { email: teacherEmail, password: secretPassword },
      });
      expect(signInRes.isError).not.toBe(true);
      const signedIn = parseToolJson<{ accountId: string; accountToken: string }>(signInRes);
      expect(signedIn.accountId).toBe(signedUp.accountId);

      // get_current_instructor_account with explicit accountToken
      const meRes = await harness.client.callTool({
        name: "get_current_instructor_account",
        arguments: { accountToken: signedIn.accountToken },
      });
      expect(meRes.isError).not.toBe(true);
      expect(meRes.structuredContent).toMatchObject({
        accountId: signedUp.accountId,
        email: "dr.rahman@aku.edu",
      });

      // Logs must never leak password, email, or Account Token
      const rawLogs = harness.logSink.raw;
      expect(rawLogs).not.toContain(secretPassword);
      expect(rawLogs).not.toContain("dr.rahman@aku.edu");
      expect(rawLogs).not.toContain(teacherEmail);
      expect(rawLogs).not.toContain(signedUp.accountToken);
      expect(rawLogs).not.toContain(signedIn.accountToken);
      expect(rawLogs).not.toContain(MCP_TEST_SIGN_UP_CODE);
      expect(rawLogs).toContain("sign_up_instructor");
      expect(rawLogs).toContain("verify_sign_up");
      expect(rawLogs).toContain(signedUp.accountId);
    }
    finally {
      await harness.close();
    }
  });

  it("re-sends the same code with resend_sign_up_code, and refuses one too soon with RESEND_TOO_SOON", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      await harness.client.callTool({
        name: "sign_up_instructor",
        arguments: { email: "resend@aku.edu", password: "valid-password-123" },
      });

      const tooSoon = await harness.client.callTool({
        name: "resend_sign_up_code",
        arguments: { email: "resend@aku.edu" },
      });
      expect(tooSoon.isError).toBe(true);
      expect(parseToolJson<{ code: string; details: unknown }>(tooSoon)).toMatchObject({
        code: "RESEND_TOO_SOON",
        details: { retryAfterSec: 60 },
      });

      harness.clock.advanceSeconds(60);
      const resent = await harness.client.callTool({
        name: "resend_sign_up_code",
        arguments: { email: "resend@aku.edu" },
      });
      expect(resent.isError).not.toBe(true);
      expect(resent.structuredContent).toEqual({ status: "code-sent", resendAfterSec: 60 });
      const emails = (harness.deps.emailSender as FakeEmailSender).sent;
      expect(emails).toHaveLength(2);
      expect(emails[1]?.text).toContain(MCP_TEST_SIGN_UP_CODE);

      const unknown = await harness.client.callTool({
        name: "resend_sign_up_code",
        arguments: { email: "nobody@aku.edu" },
      });
      expect(unknown.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(unknown).code).toBe("SIGN_UP_NOT_FOUND");
      expect(harness.logSink.raw).not.toContain(MCP_TEST_SIGN_UP_CODE);
    }
    finally {
      await harness.close();
    }
  });

  it("locks Instructor Account after 5 consecutive wrong passwords via sign_in_instructor", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      await signUpTeacherViaMcp(harness.client, "lock@aku.edu", "valid-password-123");

      for (let i = 0; i < 4; i++) {
        const res = await harness.client.callTool({
          name: "sign_in_instructor",
          arguments: { email: "lock@aku.edu", password: "wrong-password-123" },
        });
        expect(res.isError).toBe(true);
        expect(parseToolJson<{ code: string }>(res).code).toBe("INVALID_CREDENTIALS");
      }

      const fifth = await harness.client.callTool({
        name: "sign_in_instructor",
        arguments: { email: "lock@aku.edu", password: "wrong-password-123" },
      });
      expect(fifth.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(fifth).code).toBe("ACCOUNT_TEMPORARILY_LOCKED");
    }
    finally {
      await harness.close();
    }
  });

  it("fails closed on missing, invalid, or wrong-kind tokens and supports default env token fallback", async () => {
    const base = createInMemoryMcpDependencies();
    const harness = await createConnectedMcpHarness(undefined, base);
    let fallbackHarness: Awaited<ReturnType<typeof createConnectedMcpHarness>> | undefined;
    try {
      const { accountId, accountToken } = await signUpTeacherViaMcp(
        harness.client,
        "fallback@aku.edu",
        "valid-password-123",
      );

      // Missing token
      const missingRes = await harness.client.callTool({
        name: "get_current_instructor_account",
        arguments: {},
      });
      expect(missingRes.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(missingRes).code).toBe("UNAUTHORIZED_TOKEN");

      // Wrong-kind Capability Token refused on AccountAuth tool
      const capToken = await base.deps.tokenSigner.signToken({
        role: "instructor",
        sessionId: "sess-1",
      });
      const wrongKindRes = await harness.client.callTool({
        name: "get_current_instructor_account",
        arguments: { accountToken: capToken },
      });
      expect(wrongKindRes.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(wrongKindRes).code).toBe("UNAUTHORIZED_TOKEN");

      // Default token fallback (stdio env) succeeds without per-tool argument
      fallbackHarness = await createConnectedMcpHarness(
        {
          defaultTokens: { accountToken },
        },
        base,
      );
      const fallbackRes = await fallbackHarness.client.callTool({
        name: "get_current_instructor_account",
        arguments: {},
      });
      expect(fallbackRes.isError).not.toBe(true);
      expect(fallbackRes.structuredContent).toMatchObject({
        accountId,
        email: "fallback@aku.edu",
      });
    }
    finally {
      await fallbackHarness?.close();
      await harness.close();
    }
  });

  it("keeps stdout strictly pure JSON-RPC on StdioServerTransport while routing Pino logs to stderr", async () => {
    const stderrSink = new InMemoryLogSink();
    const base = createInMemoryMcpDependencies();
    const stderrLogger = PinoLogger.create({
      level: "debug",
      pretty: false,
      destination: stderrSink,
    });
    const server = createDiabeTeachMcpServer({
      ...base.deps,
      logger: stderrLogger,
    });

    const stdinStream = new PassThrough();
    const stdoutStream = new PassThrough();
    const stdoutChunks: string[] = [];
    stdoutStream.on("data", (chunk: Buffer | string) => {
      stdoutChunks.push(chunk.toString());
    });

    const transport = new StdioServerTransport(stdinStream, stdoutStream);
    await server.connect(transport);

    const request = `${JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "check_api_health", arguments: {} },
    })}\n`;
    stdinStream.write(request);

    await new Promise(resolve => setTimeout(resolve, 50));
    await server.close();

    const stdoutLines = stdoutChunks
      .join("")
      .split("\n")
      .filter(line => line.trim().length > 0);
    expect(stdoutLines.length).toBeGreaterThanOrEqual(1);
    for (const line of stdoutLines) {
      const parsed = JSON.parse(line) as { jsonrpc: string };
      expect(parsed.jsonrpc).toBe("2.0");
    }

    // Structured Pino log went to stderr, never stdout
    expect(stderrSink.raw).toContain("check_api_health");
    expect(stdoutChunks.join("")).not.toContain("mcp tool completed");
  });

  it("logs unexpected tool errors via { err } so Pino strips MongoDB credentials", async () => {
    const base = createInMemoryMcpDependencies();
    const failingDeps = {
      ...base.deps,
      accountRepo: {
        create: base.deps.accountRepo.create.bind(base.deps.accountRepo),
        findById: base.deps.accountRepo.findById.bind(base.deps.accountRepo),
        findByEmail: async () => {
          throw new Error("connection refused for mongodb+srv://dbuser:topsecret@cluster.example.net/db");
        },
        saveSignInCounters: base.deps.accountRepo.saveSignInCounters.bind(base.deps.accountRepo),
        savePassword: base.deps.accountRepo.savePassword.bind(base.deps.accountRepo),
        recordFailedSignIn: base.deps.accountRepo.recordFailedSignIn.bind(base.deps.accountRepo),
      },
    };
    const harness = await createConnectedMcpHarness(undefined, {
      ...base,
      deps: failingDeps,
    });
    try {
      const res = await harness.client.callTool({
        name: "sign_in_instructor",
        arguments: { email: "err@aku.edu", password: "valid-password-123" },
      });
      expect(res.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(res)).toEqual({
        code: "INTERNAL_ERROR",
        message: "An internal error occurred.",
      });

      const errLine = harness.logSink.lines().find(l => l.msg === "mcp tool failed unexpectedly");
      expect(errLine).toBeDefined();
      expect(errLine?.err).toBeDefined();
      expect(harness.logSink.raw).not.toContain("dbuser:topsecret");
      expect(harness.logSink.raw).toContain("mongodb+srv://cluster.example.net/db");
    }
    finally {
      await harness.close();
    }
  });
});
