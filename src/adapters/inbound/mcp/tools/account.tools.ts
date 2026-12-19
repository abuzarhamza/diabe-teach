import type { McpServer } from "@modelcontextprotocol/server";
import type { McpAuthResolver } from "../mcp-auth.js";
import type { McpServerDependencies } from "../mcp-server.types.js";
import type { McpToolExecutor } from "../mcp-tool-executor.js";
import { z } from "zod";
import { GetCurrentInstructorAccountUseCase } from "../../../../application/use-cases/get-current-instructor-account.use-case.js";
import { SignInInstructorUseCase } from "../../../../application/use-cases/sign-in-instructor.use-case.js";
import { StartSignUpUseCase } from "../../../../application/use-cases/start-sign-up.use-case.js";
import { VerifySignUpUseCase } from "../../../../application/use-cases/verify-sign-up.use-case.js";

export function registerAccountTools(
  server: McpServer,
  deps: McpServerDependencies,
  auth: McpAuthResolver,
  executor: McpToolExecutor,
): void {
  const signUpUseCase = new StartSignUpUseCase({
    accountRepo: deps.accountRepo,
    pendingSignUpRepo: deps.pendingSignUpRepo,
    passwordHasher: deps.passwordHasher,
    signUpCodeSource: deps.signUpCodeSource,
    signUpCodeCipher: deps.signUpCodeCipher,
    emailSender: deps.emailSender,
    clock: deps.clock,
  });

  const verifySignUpUseCase = new VerifySignUpUseCase({
    accountRepo: deps.accountRepo,
    pendingSignUpRepo: deps.pendingSignUpRepo,
    signUpCodeCipher: deps.signUpCodeCipher,
    accountTokenSigner: deps.accountTokenSigner,
    idGenerator: deps.idGenerator,
    clock: deps.clock,
  });

  const signInUseCase = new SignInInstructorUseCase({
    accountRepo: deps.accountRepo,
    passwordHasher: deps.passwordHasher,
    accountTokenSigner: deps.accountTokenSigner,
    clock: deps.clock,
  });

  const getCurrentAccountUseCase = new GetCurrentInstructorAccountUseCase({
    accountRepo: deps.accountRepo,
  });

  server.registerTool(
    "sign_up_instructor",
    {
      title: "Start an Instructor Account Sign-up",
      description: "Start creating an Instructor Account: emails an 8-digit code to the address (password minimum 10 characters). No account or Account Token yet; confirm the code with verify_sign_up.",
      inputSchema: z.object({
        email: z.string().describe("Instructor email address (trimmed and lower-cased)."),
        password: z.string().describe("Password (minimum 10 characters)."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async args => executor.execute({
      toolName: "sign_up_instructor",
      run: async () => {
        const body = { email: args.email, password: args.password };
        executor.validateRequestBody("signUpInstructor", body);
        const result = await signUpUseCase.execute(body, executor.logger);
        return {
          status: result.status,
          resendAfterSec: result.resendAfterSec,
        };
      },
    }),
  );

  server.registerTool(
    "verify_sign_up",
    {
      title: "Verify an Instructor Account Sign-up",
      description: "Confirm the 8-digit code emailed by sign_up_instructor: creates the Instructor Account and returns a 12-hour Account Token. A wrong code answers SIGN_UP_CODE_WRONG with triesLeft.",
      inputSchema: z.object({
        email: z.string().describe("The email the sign-up was started with."),
        code: z.string().describe("The 8-digit code from the email; spaces and dashes are ignored."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async args => executor.execute({
      toolName: "verify_sign_up",
      run: async () => {
        const body = { email: args.email, code: args.code };
        executor.validateRequestBody("verifySignUp", body);
        const result = await verifySignUpUseCase.execute(body, executor.logger);
        return {
          accountId: result.accountId,
          email: result.email,
          accountToken: result.accountToken,
          expiresAt: result.expiresAt,
        };
      },
      extractResultIds: result => ({ accountId: result.accountId }),
    }),
  );

  server.registerTool(
    "sign_in_instructor",
    {
      title: "Sign In Instructor Account",
      description: "Authenticate an existing Instructor Account and return a 12-hour Account Token. Locks for 15 minutes after 5 consecutive wrong passwords.",
      inputSchema: z.object({
        email: z.string().describe("Instructor email address."),
        password: z.string().describe("Instructor password."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async args => executor.execute({
      toolName: "sign_in_instructor",
      run: async () => {
        const body = { email: args.email, password: args.password };
        executor.validateRequestBody("signInInstructor", body);
        const result = await signInUseCase.execute(body, executor.logger);
        return {
          accountId: result.accountId,
          email: result.email,
          accountToken: result.accountToken,
          expiresAt: result.expiresAt,
        };
      },
      extractResultIds: result => ({ accountId: result.accountId }),
    }),
  );

  server.registerTool(
    "get_current_instructor_account",
    {
      title: "Get Current Instructor Account",
      description: "Return the Instructor Account identity associated with a valid Account Token.",
      inputSchema: z.object({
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
      toolName: "get_current_instructor_account",
      run: async () => {
        const verified = await auth.requireAccountAuth(args.accountToken, ctx, executor.logger);
        const result = await getCurrentAccountUseCase.execute({ accountId: verified.accountId });
        return {
          accountId: result.accountId,
          email: result.email,
          createdAt: result.createdAt,
        };
      },
      extractResultIds: result => ({ accountId: result.accountId }),
    }),
  );
}
