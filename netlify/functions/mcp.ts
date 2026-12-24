import type { McpServer } from "@modelcontextprotocol/server";
import type { Config, Context } from "@netlify/functions";
import type { McpServerDependencies } from "../../src/adapters/inbound/mcp/mcp-server.types.js";
import type { LoggerPort } from "../../src/application/ports/outbound/logger.port.js";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { performance } from "node:perf_hooks";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { createDiabeTeachMcpServer } from "../../src/adapters/inbound/mcp/create-mcp-server.js";
import { AppRuntime } from "../../src/app-runtime.js";
import { SilentLogger } from "../../src/application/services/silent-logger.js";

export interface McpHttpHandlerOptions {
  readonly deps?: McpServerDependencies;
  readonly apiKey?: string;
  readonly requireApiKey?: boolean;
  readonly afterInvocation?: () => Promise<void>;
  readonly createServer?: (deps: McpServerDependencies) => McpServer;
}

function resolveProductionMcpDeps(): {
  deps: McpServerDependencies;
  apiKey?: string;
  requireApiKey?: boolean;
} {
  const prod = AppRuntime.getProductionDependencies();
  return {
    deps: {
      packRepo: prod.packRepo,
      sessionRepo: prod.sessionRepo!,
      tokenSigner: prod.tokenSigner!,
      tokenVerifier: prod.tokenVerifier!,
      clock: prod.clock!,
      writeConflictBackoff: prod.writeConflictBackoff,
      seededRandom: prod.seededRandom!,
      seedGenerator: prod.seedGenerator!,
      accountRepo: prod.accountRepo,
      pendingSignUpRepo: prod.pendingSignUpRepo!,
      signUpCodeSource: prod.signUpCodeSource!,
      signUpCodeCipher: prod.signUpCodeCipher!,
      emailSender: prod.emailSender!,
      signUpCodeEmailTemplate: prod.signUpCodeEmailTemplate!,
      passwordReset: prod.passwordReset,
      signUpEmailVerification: prod.signUpEmailVerification,
      passwordHasher: prod.passwordHasher!,
      accountTokenSigner: prod.accountTokenSigner!,
      accountTokenVerifier: prod.accountTokenVerifier!,
      idGenerator: prod.idGenerator!,
      logger: prod.logger,
    },
    apiKey: prod.apiKey,
    requireApiKey: prod.requireApiKey,
  };
}

function isApiKeyValid(provided: string | null, expected: string | undefined): boolean {
  if (!expected || expected.trim().length === 0 || typeof provided !== "string") {
    return false;
  }
  const actualBuf = Buffer.from(provided.trim(), "utf8");
  const expectedBuf = Buffer.from(expected.trim(), "utf8");
  return actualBuf.length === expectedBuf.length && timingSafeEqual(actualBuf, expectedBuf);
}

function logRequestCompleted(
  logger: LoggerPort,
  statusCode: number,
  startedAt: number,
): void {
  const fields = {
    statusCode,
    durationMs: Math.round(performance.now() - startedAt),
  };
  if (statusCode >= 500) {
    logger.error(fields, "request completed");
  }
  else {
    logger.info(fields, "request completed");
  }
}

export function createMcpHttpHandler(options?: McpHttpHandlerOptions) {
  return async function handleMcpRequest(request: Request, context?: Context): Promise<Response> {
    const startedAt = performance.now();
    const resolved = options?.deps
      ? {
          deps: options.deps,
          apiKey: options.apiKey,
          requireApiKey: options.requireApiKey,
        }
      : resolveProductionMcpDeps();

    const requestLogger = (resolved.deps.logger ?? new SilentLogger()).child({
      requestId: context?.requestId ?? randomUUID(),
      route: "/mcp",
      method: request.method,
    });

    if (request.method !== "POST") {
      const response = new Response(
        JSON.stringify({
          code: "METHOD_NOT_ALLOWED",
          message: "Only POST requests are supported on /mcp.",
        }),
        {
          status: 405,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Allow": "POST",
          },
        },
      );
      logRequestCompleted(requestLogger, response.status, startedAt);
      return response;
    }

    const shouldEnforceApiKey
      = resolved.requireApiKey === false
        ? false
        : resolved.requireApiKey === true
          || (typeof resolved.apiKey === "string" && resolved.apiKey.trim().length > 0);

    if (shouldEnforceApiKey && !isApiKeyValid(request.headers.get("x-api-key"), resolved.apiKey)) {
      requestLogger.warn({}, "mcp x-api-key refused");
      const response = new Response(
        JSON.stringify({
          code: "UNAUTHORIZED_TOKEN",
          message: "Missing or invalid x-api-key header.",
        }),
        {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        },
      );
      logRequestCompleted(requestLogger, response.status, startedAt);
      return response;
    }

    const afterInvocation = options?.afterInvocation ?? AppRuntime.invocationOptions.afterInvocation;
    const requestDeps: McpServerDependencies = {
      ...resolved.deps,
      logger: requestLogger,
    };
    let server: McpServer | undefined;
    try {
      server = (options?.createServer ?? createDiabeTeachMcpServer)(requestDeps);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      const response = await transport.handleRequest(request);
      logRequestCompleted(requestLogger, response.status, startedAt);
      return response;
    }
    catch (error) {
      requestLogger.error(
        { err: error },
        "mcp http handler failed unexpectedly",
      );
      const response = new Response(
        JSON.stringify({
          code: "INTERNAL_ERROR",
          message: "An internal error occurred.",
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        },
      );
      logRequestCompleted(requestLogger, response.status, startedAt);
      return response;
    }
    finally {
      await server?.close().catch(() => {});
      await afterInvocation?.();
    }
  };
}

export const config: Config = {
  path: "/mcp",
};

export default createMcpHttpHandler();
