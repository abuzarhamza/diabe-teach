import type { CallToolResult } from "@modelcontextprotocol/server";
import type { ValidateFunction } from "ajv";
import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";
import type { ApiOperationId } from "../http/request-schemas.generated.js";
import Ajv2020 from "ajv/dist/2020.js";
import { SilentLogger } from "../../../application/services/silent-logger.js";
import { DomainError, MalformedRequestBodyError } from "../../../domain/errors/domain-errors.js";
import { describeSchemaError } from "../http/middy/request-body-schema.middleware.js";
import { requestBodySchemas } from "../http/request-schemas.generated.js";

const ajv = new Ajv2020({
  strict: true,
  discriminator: true,
  allErrors: false,
  validateFormats: false,
  verbose: true,
});

const compiledValidators = new Map<ApiOperationId, ValidateFunction>();

function validatorFor(operationId: ApiOperationId): ValidateFunction | undefined {
  if (!(operationId in requestBodySchemas)) {
    return undefined;
  }
  let validate = compiledValidators.get(operationId);
  if (!validate) {
    const entry = requestBodySchemas[operationId as keyof typeof requestBodySchemas];
    validate = ajv.compile(entry.schema as object);
    compiledValidators.set(operationId, validate);
  }
  return validate;
}

export interface SafeLogIds {
  readonly sessionId?: string;
  readonly packId?: string;
  readonly accountId?: string;
  readonly participantId?: string;
  readonly chainId?: string;
  readonly roundNumber?: number;
}

export interface ExecuteMcpToolOptions<TResult extends Record<string, unknown>> {
  readonly toolName: string;
  readonly safeLogIds?: SafeLogIds;
  readonly run: () => Promise<TResult>;
  readonly extractResultIds?: (result: TResult) => SafeLogIds;
}

/**
 * Shared execution wrapper for every MCP tool:
 * - Provides OpenAPI-derived Ajv request-body schema parity via `validateRequestBody`
 * - Maps DomainErrors to structured MCP `isError: true` payloads without leaking stack traces
 * - Returns both `structuredContent` and a serialized JSON text block
 * - Logs only safe IDs, tool name, outcome, and duration (never args, tokens, passwords, or PII)
 */
export class McpToolExecutor {
  readonly #logger: LoggerPort;

  public constructor(logger?: LoggerPort) {
    this.#logger = logger ?? new SilentLogger();
  }

  public get logger(): LoggerPort {
    return this.#logger;
  }

  public validateRequestBody(operationId: ApiOperationId, body: unknown): void {
    const validate = validatorFor(operationId);
    if (!validate) {
      return;
    }
    const candidate = body ?? {};
    if (validate(candidate)) {
      return;
    }
    const errors = validate.errors ?? [];
    const last = errors[errors.length - 1];
    const { field, reason } = last
      ? describeSchemaError(last)
      : { field: "body", reason: "is not valid" };
    this.#logger.debug({ operationId, field, reason }, "mcp request body rejected");
    throw new MalformedRequestBodyError(`Invalid request body: '${field}' ${reason}.`, { field, reason });
  }

  public async execute<TResult extends Record<string, unknown>>(
    options: ExecuteMcpToolOptions<TResult>,
  ): Promise<CallToolResult> {
    const startedAt = Date.now();
    try {
      const payload = await options.run();
      const resultIds = options.extractResultIds?.(payload) ?? {};
      this.#logger.info(
        {
          toolName: options.toolName,
          ...options.safeLogIds,
          ...resultIds,
          isError: false,
          durationMs: Date.now() - startedAt,
        },
        "mcp tool completed",
      );

      const serialized = JSON.stringify(payload);
      const structuredContent = JSON.parse(serialized) as Record<string, unknown>;

      return {
        structuredContent,
        content: [
          {
            type: "text",
            text: serialized,
          },
        ],
      };
    }
    catch (error) {
      if (error instanceof DomainError) {
        const errorPayload = {
          code: error.code,
          message: error.message,
          ...(error.details
            ? { details: error.details }
            : {}),
        };
        this.#logger.info(
          {
            toolName: options.toolName,
            ...options.safeLogIds,
            isError: true,
            errorCode: error.code,
            durationMs: Date.now() - startedAt,
          },
          "mcp tool refused",
        );
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify(errorPayload),
            },
          ],
        };
      }

      this.#logger.error(
        {
          toolName: options.toolName,
          ...options.safeLogIds,
          isError: true,
          errorCode: "INTERNAL_ERROR",
          err: error,
          durationMs: Date.now() - startedAt,
        },
        "mcp tool failed unexpectedly",
      );
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: JSON.stringify({
              code: "INTERNAL_ERROR",
              message: "An internal error occurred.",
            }),
          },
        ],
      };
    }
  }
}
