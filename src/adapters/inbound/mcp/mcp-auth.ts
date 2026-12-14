import type { ServerContext } from "@modelcontextprotocol/server";
import type { AccountTokenVerifierPort, VerifiedAccount } from "../../../application/ports/outbound/account-token.port.js";
import type { CapabilityTokenPort, VerifiedCapability } from "../../../application/ports/outbound/capability-token.port.js";
import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";
import type { McpDefaultTokens } from "./mcp-server.types.js";
import { decodeJwt } from "jose";
import { CapabilitySessionGuard } from "../../../application/services/capability-session-guard.js";
import { UnauthorizedTokenError } from "../../../domain/errors/domain-errors.js";

const KNOWN_TOKEN_KINDS: readonly string[] = ["account", "capability"];
const INVALID_ACCOUNT_TOKEN_MESSAGE = "Malformed, invalid, or expired account token.";
const INVALID_CAPABILITY_TOKEN_MESSAGE = "Malformed, invalid, or expired capability token.";
const INVALID_EITHER_TOKEN_MESSAGE = "Malformed, invalid, or expired capability or account token.";

function nonEmpty(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0
    ? trimmed
    : undefined;
}

function claimedTokenKind(token: string): string | null {
  try {
    const kind = decodeJwt(token).kind;
    return typeof kind === "string" && KNOWN_TOKEN_KINDS.includes(kind)
      ? kind
      : null;
  }
  catch {
    return null;
  }
}

function warnTokenRefused(logger: LoggerPort, scheme: string, token: string): void {
  logger.warn({
    scheme,
    claimedKind: claimedTokenKind(token),
  }, "mcp bearer token refused");
}

function extractHttpBearerToken(ctx: ServerContext | undefined): string | undefined {
  const rawAuth = ctx?.http?.req?.headers.get("authorization");
  if (!rawAuth) {
    return undefined;
  }
  const match = /^Bearer\s+(\S+)$/.exec(rawAuth.trim());
  if (!match || !match[1]) {
    throw new UnauthorizedTokenError("Malformed Authorization header. Expected 'Bearer <token>'.");
  }
  return match[1];
}

function normalizeArgToken(token: string | undefined): string | undefined {
  if (token === undefined) {
    return undefined;
  }
  const trimmed = token.trim();
  if (trimmed.length === 0) {
    throw new UnauthorizedTokenError("Malformed, invalid, or expired token.");
  }
  return trimmed;
}

export interface BearerOrAccountResult {
  readonly account: VerifiedAccount | null;
  readonly capability: VerifiedCapability | null;
}

/**
 * Resolves and verifies Account Tokens and Capability Tokens fail-closed
 * across explicit per-tool args, HTTP `Authorization` headers, and stdio env defaults.
 */
export class McpAuthResolver {
  readonly #accountTokenVerifier: AccountTokenVerifierPort;
  readonly #capabilityTokenVerifier: CapabilityTokenPort;
  readonly #defaultTokens: McpDefaultTokens;

  public constructor(
    accountTokenVerifier: AccountTokenVerifierPort,
    capabilityTokenVerifier: CapabilityTokenPort,
    defaultTokens: McpDefaultTokens = {},
  ) {
    this.#accountTokenVerifier = accountTokenVerifier;
    this.#capabilityTokenVerifier = capabilityTokenVerifier;
    this.#defaultTokens = defaultTokens;
  }

  public async requireAccountAuth(
    argToken: string | undefined,
    ctx: ServerContext | undefined,
    logger: LoggerPort,
    missingMessage = "Sign in to your Instructor Account first.",
  ): Promise<VerifiedAccount> {
    const verified = await this.optionalAccountAuth(argToken, ctx, logger);
    if (!verified) {
      throw new UnauthorizedTokenError(missingMessage);
    }
    return verified;
  }

  public async optionalAccountAuth(
    argToken: string | undefined,
    ctx: ServerContext | undefined,
    logger: LoggerPort,
  ): Promise<VerifiedAccount | null> {
    const raw = normalizeArgToken(argToken)
      ?? extractHttpBearerToken(ctx)
      ?? nonEmpty(this.#defaultTokens.accountToken);

    if (!raw) {
      return null;
    }

    const verified = await this.#accountTokenVerifier.verifyAccountToken(raw);
    if (!verified) {
      warnTokenRefused(logger, "AccountAuth", raw);
      throw new UnauthorizedTokenError(INVALID_ACCOUNT_TOKEN_MESSAGE);
    }
    return verified;
  }

  public async requireCapabilityAuth(
    argToken: string | undefined,
    ctx: ServerContext | undefined,
    logger: LoggerPort,
    expectedSessionId?: string,
  ): Promise<VerifiedCapability> {
    const raw = normalizeArgToken(argToken)
      ?? extractHttpBearerToken(ctx)
      ?? nonEmpty(this.#defaultTokens.capabilityToken);

    if (!raw) {
      throw new UnauthorizedTokenError("Authentication required.");
    }

    const verified = await this.#capabilityTokenVerifier.verifyToken(raw);
    if (!verified) {
      warnTokenRefused(logger, "BearerAuth", raw);
      throw new UnauthorizedTokenError(INVALID_CAPABILITY_TOKEN_MESSAGE);
    }

    if (expectedSessionId !== undefined) {
      CapabilitySessionGuard.assertMatchesSession(verified, expectedSessionId);
    }

    return verified;
  }

  public async optionalBearerOrAccountAuth(
    argToken: string | undefined,
    ctx: ServerContext | undefined,
    logger: LoggerPort,
  ): Promise<BearerOrAccountResult> {
    const raw = normalizeArgToken(argToken)
      ?? extractHttpBearerToken(ctx)
      ?? nonEmpty(this.#defaultTokens.capabilityToken)
      ?? nonEmpty(this.#defaultTokens.accountToken);

    if (!raw) {
      return { account: null, capability: null };
    }

    const capability = await this.#capabilityTokenVerifier.verifyToken(raw);
    const account = capability
      ? null
      : await this.#accountTokenVerifier.verifyAccountToken(raw);

    if (!capability && !account) {
      warnTokenRefused(logger, "BearerOrAccountAuth", raw);
      throw new UnauthorizedTokenError(INVALID_EITHER_TOKEN_MESSAGE);
    }

    return { account, capability };
  }
}
