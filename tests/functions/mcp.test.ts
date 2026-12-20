import type { Context } from "@netlify/functions";
import { describe, expect, it, vi } from "vitest";
import { config, createMcpHttpHandler } from "../../netlify/functions/mcp.js";
import { createInMemoryMcpDependencies, MCP_TEST_SIGN_UP_CODE } from "../adapters/mcp-test-harness.js";

function makeMcpPostRequest(
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("http://localhost:8888/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "accept": "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("netlify function: stateless Streamable HTTP POST /mcp", () => {
  it("handles initialize, tools/list, and tools/call over POST /mcp with JSON responses", async () => {
    const { deps } = createInMemoryMcpDependencies();
    const afterInvocation = vi.fn(async () => {});
    const handler = createMcpHttpHandler({ deps, afterInvocation });

    const initRes = await handler(makeMcpPostRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "test-http-client", version: "1.0.0" },
      },
    }));
    expect(initRes.status).toBe(200);
    expect(initRes.headers.get("content-type")).toContain("application/json");
    const initJson = await initRes.json() as { result: { serverInfo: { name: string } } };
    expect(initJson.result.serverInfo.name).toBe("diabe-teach");

    const listRes = await handler(makeMcpPostRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    }));
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json() as { result: { tools: Array<{ name: string }> } };
    expect(listJson.result.tools).toHaveLength(27);

    const callRes = await handler(makeMcpPostRequest({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "check_api_health", arguments: {} },
    }));
    expect(callRes.status).toBe(200);
    const callJson = await callRes.json() as {
      result: { structuredContent: { status: string } };
    };
    expect(callJson.result.structuredContent).toEqual({ status: "ok" });
    expect(afterInvocation).toHaveBeenCalledTimes(3);
  });

  it("rejects GET and other non-POST methods with 405 Method Not Allowed", async () => {
    const { deps } = createInMemoryMcpDependencies();
    const afterInvocation = vi.fn(async () => {});
    const handler = createMcpHttpHandler({ deps, afterInvocation });

    const getRes = await handler(new Request("http://localhost:8888/mcp", { method: "GET" }));
    expect(getRes.status).toBe(405);
    expect(getRes.headers.get("allow")).toBe("POST");
  });

  it("enforces x-api-key using constant-time comparison when configured", async () => {
    const { deps } = createInMemoryMcpDependencies();
    const handler = createMcpHttpHandler({
      deps,
      apiKey: "super-secret-platform-key",
      requireApiKey: true,
    });

    const missingKeyRes = await handler(makeMcpPostRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "check_api_health", arguments: {} },
    }));
    expect(missingKeyRes.status).toBe(401);
    const missingBody = await missingKeyRes.json() as { code: string };
    expect(missingBody.code).toBe("UNAUTHORIZED_TOKEN");

    const wrongKeyRes = await handler(makeMcpPostRequest(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "check_api_health", arguments: {} },
      },
      { "x-api-key": "wrong-key" },
    ));
    expect(wrongKeyRes.status).toBe(401);

    const okRes = await handler(makeMcpPostRequest(
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "check_api_health", arguments: {} },
      },
      { "x-api-key": "super-secret-platform-key" },
    ));
    expect(okRes.status).toBe(200);
  });

  it("passes incoming HTTP Authorization header to MCP tool auth fallback", async () => {
    const { deps } = createInMemoryMcpDependencies();
    const handler = createMcpHttpHandler({ deps });

    await handler(makeMcpPostRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "sign_up_instructor",
        arguments: { email: "http-header@aku.edu", password: "valid-password-123" },
      },
    }));
    const verifyRes = await handler(makeMcpPostRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "verify_sign_up",
        arguments: { email: "http-header@aku.edu", code: MCP_TEST_SIGN_UP_CODE },
      },
    }));
    const verifyJson = await verifyRes.json() as {
      result: { structuredContent: { accountId: string; accountToken: string } };
    };
    const { accountId, accountToken } = verifyJson.result.structuredContent;

    const meRes = await handler(makeMcpPostRequest(
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "get_current_instructor_account",
          arguments: {},
        },
      },
      { authorization: `Bearer ${accountToken}` },
    ));
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json() as {
      result: { isError?: boolean; structuredContent: { accountId: string; email: string } };
    };
    expect(meJson.result.isError).not.toBe(true);
    expect(meJson.result.structuredContent).toMatchObject({
      accountId,
      email: "http-header@aku.edu",
    });
  });

  it("invokes afterInvocation cleanup in finally even when an unexpected error occurs", async () => {
    const { deps, logSink } = createInMemoryMcpDependencies();
    const afterInvocation = vi.fn(async () => {});
    const handler = createMcpHttpHandler({
      deps,
      afterInvocation,
      createServer: () => {
        throw new Error("failed connecting to mongodb+srv://alice:supersecret@cluster.example.net/db");
      },
    });

    const res = await handler(
      makeMcpPostRequest({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        params: {},
      }),
      { requestId: "req-err-500" } as Context,
    );
    expect(res.status).toBe(500);
    expect(afterInvocation).toHaveBeenCalledTimes(1);

    const lines = logSink.lines();
    const errLine = lines.find(l => l.msg === "mcp http handler failed unexpectedly");
    expect(errLine).toMatchObject({
      requestId: "req-err-500",
      route: "/mcp",
      method: "POST",
    });
    expect(errLine?.err).toBeDefined();
    expect(logSink.raw).not.toContain("alice:supersecret");

    const summaryLine = lines.find(l => l.msg === "request completed");
    expect(summaryLine).toMatchObject({
      level: "error",
      requestId: "req-err-500",
      route: "/mcp",
      method: "POST",
      statusCode: 500,
    });
    expect(typeof summaryLine?.durationMs).toBe("number");
  });

  it("exports Netlify config with path '/mcp' and no method restriction so GET reaches 405 handler", () => {
    expect(config).toEqual({ path: "/mcp" });
    expect("method" in config).toBe(false);
  });

  it("skips x-api-key check when requireApiKey is explicitly false even with a non-empty apiKey", async () => {
    const { deps } = createInMemoryMcpDependencies();
    const handler = createMcpHttpHandler({
      deps,
      apiKey: "super-secret-platform-key",
      requireApiKey: false,
    });

    const res = await handler(makeMcpPostRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "check_api_health", arguments: {} },
    }));
    expect(res.status).toBe(200);
  });

  it("emits a request completed summary log carrying requestId, route, method, statusCode, and durationMs", async () => {
    const { deps, logSink } = createInMemoryMcpDependencies();
    const handler = createMcpHttpHandler({ deps });

    const res = await handler(
      makeMcpPostRequest({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "check_api_health", arguments: {} },
      }),
      { requestId: "req-summary-123" } as Context,
    );
    expect(res.status).toBe(200);

    const lines = logSink.lines();
    const summaryLine = lines.find(l => l.msg === "request completed");
    expect(summaryLine).toMatchObject({
      level: "info",
      requestId: "req-summary-123",
      route: "/mcp",
      method: "POST",
      statusCode: 200,
    });
    expect(typeof summaryLine?.durationMs).toBe("number");

    const toolLine = lines.find(l => l.msg === "mcp tool completed");
    expect(toolLine).toMatchObject({
      requestId: "req-summary-123",
      route: "/mcp",
      method: "POST",
    });
  });
});
