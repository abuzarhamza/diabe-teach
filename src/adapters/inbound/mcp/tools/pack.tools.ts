import type { McpServer } from "@modelcontextprotocol/server";
import type { McpAuthResolver } from "../mcp-auth.js";
import type { McpServerDependencies } from "../mcp-server.types.js";
import type { McpToolExecutor } from "../mcp-tool-executor.js";
import { z } from "zod";
import { ArchiveCurriculumPackUseCase } from "../../../../application/use-cases/archive-curriculum-pack.use-case.js";
import { GetCurriculumPackByIdUseCase } from "../../../../application/use-cases/get-curriculum-pack-by-id.use-case.js";
import { ListCurriculumPacksUseCase } from "../../../../application/use-cases/list-curriculum-packs.use-case.js";
import { RegisterCurriculumPackUseCase } from "../../../../application/use-cases/register-curriculum-pack.use-case.js";
import { UnarchiveCurriculumPackUseCase } from "../../../../application/use-cases/unarchive-curriculum-pack.use-case.js";
import { ValidateCurriculumPackUseCase } from "../../../../application/use-cases/validate-curriculum-pack.use-case.js";
import {
  PackAlreadyExistsError,
  PackValidationFailedError,
} from "../../../../domain/errors/domain-errors.js";

export function registerPackTools(
  server: McpServer,
  deps: McpServerDependencies,
  auth: McpAuthResolver,
  executor: McpToolExecutor,
): void {
  const listUseCase = new ListCurriculumPacksUseCase({
    packRepo: deps.packRepo,
    accountRepo: deps.accountRepo,
  });
  const validateUseCase = new ValidateCurriculumPackUseCase();
  const registerUseCase = new RegisterCurriculumPackUseCase({
    packRepo: deps.packRepo,
    clock: deps.clock,
  });
  const getByIdUseCase = new GetCurriculumPackByIdUseCase({
    packRepo: deps.packRepo,
    tokenVerifier: deps.tokenVerifier,
  });
  const archiveUseCase = new ArchiveCurriculumPackUseCase({
    packRepo: deps.packRepo,
    clock: deps.clock,
  });
  const unarchiveUseCase = new UnarchiveCurriculumPackUseCase({
    packRepo: deps.packRepo,
    clock: deps.clock,
  });

  server.registerTool(
    "list_curriculum_packs",
    {
      title: "List Curriculum Packs",
      description: "List the latest Pack Version of available Curriculum Packs with author handles. Set includeArchived=true to include archived packs.",
      inputSchema: z.object({
        includeArchived: z.boolean().optional().describe("When true, include archived Curriculum Packs."),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async args => executor.execute({
      toolName: "list_curriculum_packs",
      run: async () => {
        const result = await listUseCase.execute({
          includeArchived: args.includeArchived === true,
        });
        return { packs: result.packs };
      },
    }),
  );

  server.registerTool(
    "validate_curriculum_pack",
    {
      title: "Validate Curriculum Pack",
      description: "Validate a draft Curriculum Pack without persisting it. Requires a valid Account Token.",
      inputSchema: z.object({
        pack: z.record(z.string(), z.unknown()).describe("Draft Curriculum Pack object to validate."),
        accountToken: z.string().optional().describe("Optional Account Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "validate_curriculum_pack",
      run: async () => {
        await auth.requireAccountAuth(
          args.accountToken,
          ctx,
          executor.logger,
          "An Account Token is required to validate curriculum packs. Sign in first.",
        );
        executor.validateRequestBody("validateCurriculumPack", args.pack);
        const result = await validateUseCase.execute(
          { pack: args.pack as never },
          executor.logger,
        );
        return {
          valid: result.valid,
          errors: result.errors,
          warnings: result.warnings,
        };
      },
    }),
  );

  server.registerTool(
    "register_curriculum_pack",
    {
      title: "Register Curriculum Pack",
      description: "Register a new Curriculum Pack or release a new immutable Pack Version for a non-system pack. Requires a valid Account Token.",
      inputSchema: z.object({
        pack: z.record(z.string(), z.unknown()).describe("Curriculum Pack payload to register."),
        accountToken: z.string().optional().describe("Optional Account Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "register_curriculum_pack",
      run: async () => {
        const account = await auth.requireAccountAuth(
          args.accountToken,
          ctx,
          executor.logger,
          "An Account Token is required to register curriculum packs. Sign in first.",
        );
        executor.validateRequestBody("registerCurriculumPack", args.pack);
        const result = await registerUseCase.execute(
          { pack: args.pack as never, accountId: account.accountId },
          executor.logger,
        );
        if (!result.success) {
          if (result.code === "PACK_ALREADY_EXISTS") {
            throw new PackAlreadyExistsError(result.packId, result.version);
          }
          throw new PackValidationFailedError(result.errors, result.warnings);
        }
        return {
          packId: result.packId,
          version: result.version,
          warnings: result.warnings,
        };
      },
      extractResultIds: result => ({ packId: result.packId }),
    }),
  );

  server.registerTool(
    "get_curriculum_pack",
    {
      title: "Get Curriculum Pack",
      description: "Fetch the latest Pack Version of a Curriculum Pack. Assessment answer keys are included only when authenticated with an Account Token or instructor Capability Token.",
      inputSchema: z.object({
        packId: z.string().describe("Curriculum Pack slug identifier."),
        token: z.string().optional().describe("Optional Account Token or Capability Token JWT for role-aware answer keys."),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "get_curriculum_pack",
      safeLogIds: { packId: args.packId },
      run: async () => {
        const resolved = await auth.optionalBearerOrAccountAuth(args.token, ctx, executor.logger);
        const result = await getByIdUseCase.execute({
          packId: args.packId,
          verifiedAccount: resolved.account ?? undefined,
          verifiedCapability: resolved.capability ?? undefined,
        });
        return { pack: result.pack };
      },
    }),
  );

  server.registerTool(
    "get_curriculum_pack_version",
    {
      title: "Get Curriculum Pack Version",
      description: "Fetch a specific immutable Pack Version of a Curriculum Pack. Assessment answer keys are included only for an Account Token or instructor Capability Token.",
      inputSchema: z.object({
        packId: z.string().describe("Curriculum Pack slug identifier."),
        version: z.string().describe("Exact semantic Pack Version string (e.g. '1.0.0')."),
        token: z.string().optional().describe("Optional Account Token or Capability Token JWT for role-aware answer keys."),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "get_curriculum_pack_version",
      safeLogIds: { packId: args.packId },
      run: async () => {
        const resolved = await auth.optionalBearerOrAccountAuth(args.token, ctx, executor.logger);
        const result = await getByIdUseCase.execute({
          packId: args.packId,
          version: args.version,
          verifiedAccount: resolved.account ?? undefined,
          verifiedCapability: resolved.capability ?? undefined,
        });
        return { pack: result.pack };
      },
    }),
  );

  server.registerTool(
    "archive_curriculum_pack",
    {
      title: "Archive Curriculum Pack",
      description: "Soft-archive a non-system Curriculum Pack so it is hidden from default listings. Refuses System Packs. Requires a valid Account Token.",
      inputSchema: z.object({
        packId: z.string().describe("Curriculum Pack slug identifier to archive."),
        accountToken: z.string().optional().describe("Optional Account Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "archive_curriculum_pack",
      safeLogIds: { packId: args.packId },
      run: async () => {
        const account = await auth.requireAccountAuth(
          args.accountToken,
          ctx,
          executor.logger,
          "An Account Token is required to archive curriculum packs. Sign in first.",
        );
        const result = await archiveUseCase.execute(
          { packId: args.packId, accountId: account.accountId },
          executor.logger,
        );
        return {
          packId: result.packId,
          isArchived: result.isArchived,
          archivedAt: result.archivedAt,
          archivedBy: result.archivedBy,
        };
      },
    }),
  );

  server.registerTool(
    "unarchive_curriculum_pack",
    {
      title: "Unarchive Curriculum Pack",
      description: "Restore an archived Curriculum Pack to default listings. Requires a valid Account Token.",
      inputSchema: z.object({
        packId: z.string().describe("Curriculum Pack slug identifier to unarchive."),
        accountToken: z.string().optional().describe("Optional Account Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "unarchive_curriculum_pack",
      safeLogIds: { packId: args.packId },
      run: async () => {
        const account = await auth.requireAccountAuth(
          args.accountToken,
          ctx,
          executor.logger,
          "An Account Token is required to unarchive curriculum packs. Sign in first.",
        );
        const result = await unarchiveUseCase.execute(
          { packId: args.packId, accountId: account.accountId },
          executor.logger,
        );
        return {
          packId: result.packId,
          isArchived: result.isArchived,
          unarchivedAt: result.unarchivedAt,
          unarchivedBy: result.unarchivedBy,
        };
      },
    }),
  );
}
