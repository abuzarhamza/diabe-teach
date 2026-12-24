import type { McpServer } from "@modelcontextprotocol/server";
import type { McpAuthResolver } from "../mcp-auth.js";
import type { McpServerDependencies } from "../mcp-server.types.js";
import type { McpToolExecutor } from "../mcp-tool-executor.js";
import { z } from "zod";
import { ConfirmPasswordResetUseCase } from "../../../../application/use-cases/confirm-password-reset.use-case.js";
import { GetCurrentInstructorAccountUseCase } from "../../../../application/use-cases/get-current-instructor-account.use-case.js";
import { RequestPasswordResetUseCase } from "../../../../application/use-cases/request-password-reset.use-case.js";
import { ResendSignUpCodeUseCase } from "../../../../application/use-cases/resend-sign-up-code.use-case.js";
import { SignInInstructorUseCase } from "../../../../application/use-cases/sign-in-instructor.use-case.js";
import { SignUpWithoutVerificationUseCase } from "../../../../application/use-cases/sign-up-without-verification.use-case.js";
import { StartSignUpUseCase } from "../../../../application/use-cases/start-sign-up.use-case.js";
import { VerifySignUpUseCase } from "../../../../application/use-cases/verify-sign-up.use-case.js";

export function registerAccountTools(
  server: McpServer,
  deps: McpServerDependencies,
  auth: McpAuthResolver,
  executor: McpToolExecutor,
): void {
  const signUpWithoutVerificationUseCase = deps.signUpEmailVerification === "off"
    ? new SignUpWithoutVerificationUseCase({
        accountRepo: deps.accountRepo,
        passwordHasher: deps.passwordHasher,
        accountTokenSigner: deps.accountTokenSigner,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      })
    : undefined;

  const signUpUseCase = new StartSignUpUseCase({
    accountRepo: deps.accountRepo,
    pendingSignUpRepo: deps.pendingSignUpRepo,
    passwordHasher: deps.passwordHasher,
    signUpCodeSource: deps.signUpCodeSource,
    signUpCodeCipher: deps.signUpCodeCipher,
    emailSender: deps.emailSender,
    signUpCodeEmailTemplate: deps.signUpCodeEmailTemplate,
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

  const resendSignUpCodeUseCase = new ResendSignUpCodeUseCase({
    pendingSignUpRepo: deps.pendingSignUpRepo,
    signUpCodeCipher: deps.signUpCodeCipher,
    emailSender: deps.emailSender,
    signUpCodeEmailTemplate: deps.signUpCodeEmailTemplate,
    clock: deps.clock,
  });

  const requestPasswordResetUseCase = new RequestPasswordResetUseCase({
    accountRepo: deps.accountRepo,
    passwordReset: deps.passwordReset,
    codeSource: deps.signUpCodeSource,
    emailSender: deps.emailSender,
    clock: deps.clock,
  });

  const confirmPasswordResetUseCase = new ConfirmPasswordResetUseCase({
    accountRepo: deps.accountRepo,
    passwordReset: deps.passwordReset,
    passwordHasher: deps.passwordHasher,
    accountTokenSigner: deps.accountTokenSigner,
    emailSender: deps.emailSender,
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
      description: "Create an Instructor Account (password minimum 10 characters). Two answers, depending on the server's SIGN_UP_EMAIL_VERIFICATION setting: with verification on it emails an 8-character code and answers { status: \"code-sent\", resendAfterSec }, with no account or Account Token yet, so ask for the code and confirm it with verify_sign_up; EMAIL_NOT_SENT (503) when the email cannot be sent: the sign-up waits, so try resend_sign_up_code later. With verification off (the default) it creates the account at once and answers { accountId, email, accountToken, expiresAt } with a 12-hour Account Token, and no code is needed. EMAIL_ALREADY_REGISTERED when the email already has an account.",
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
        if (signUpWithoutVerificationUseCase) {
          const created = await signUpWithoutVerificationUseCase.execute(body, executor.logger);
          return {
            accountId: created.accountId,
            email: created.email,
            accountToken: created.accountToken,
            expiresAt: created.expiresAt,
          };
        }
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
      description: "Confirm the 8-character code emailed by sign_up_instructor: creates the Instructor Account and returns a 12-hour Account Token. A wrong code answers SIGN_UP_CODE_WRONG with triesLeft.",
      inputSchema: z.object({
        email: z.string().describe("The email the sign-up was started with."),
        code: z.string().describe("The 8-character code from the email (letters and digits); case, spaces and dashes are ignored."),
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
    "resend_sign_up_code",
    {
      title: "Send the Sign-up Code Again",
      description: "Email the same 8-character code of a waiting sign-up again. At most once a minute and five times an hour: RESEND_TOO_SOON gives retryAfterSec. SIGN_UP_NOT_FOUND when no sign-up waits (never started, expired or ended). EMAIL_NOT_SENT (503) when the email cannot be sent; the failed try does not count toward the limit.",
      inputSchema: z.object({
        email: z.string().describe("The email the sign-up was started with."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async args => executor.execute({
      toolName: "resend_sign_up_code",
      run: async () => {
        const body = { email: args.email };
        executor.validateRequestBody("resendSignUpCode", body);
        const result = await resendSignUpCodeUseCase.execute(body, executor.logger);
        return {
          status: result.status,
          resendAfterSec: result.resendAfterSec,
        };
      },
    }),
  );

  server.registerTool(
    "request_password_reset",
    {
      title: "Forgot Password: Email a Reset Code",
      description: "Email an 8-character password reset code (works for 5 days) to an email that has an Instructor Account. Always answers { status: \"reset-requested\", resendAfterSec: 60 }, with an account or not, and sends at most one email a minute and five an hour; asking again sends a new code and the old one stops working. Then set the new password with confirm_password_reset. PASSWORD_RESET_UNAVAILABLE (503) when the site cannot send email.",
      inputSchema: z.object({
        email: z.string().describe("The Instructor Account's email."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async args => executor.execute({
      toolName: "request_password_reset",
      run: async () => {
        const body = { email: args.email };
        executor.validateRequestBody("requestPasswordReset", body);
        const result = await requestPasswordResetUseCase.execute(body, executor.logger);
        return {
          status: result.status,
          resendAfterSec: result.resendAfterSec,
        };
      },
    }),
  );

  server.registerTool(
    "confirm_password_reset",
    {
      title: "Forgot Password: Set a New Password",
      description: "Set a new password (minimum 10 characters) with the 8-character code from request_password_reset: changes the password, clears any sign-in lock and returns a 12-hour Account Token. RESET_CODE_WRONG gives triesLeft; RESET_NOT_FOUND when no reset waits (never asked, expired, used, or five wrong codes): ask for a new code.",
      inputSchema: z.object({
        email: z.string().describe("The Instructor Account's email."),
        code: z.string().describe("The 8-character code from the email (letters and digits); case, spaces and dashes are ignored."),
        newPassword: z.string().describe("The new password, at least 10 characters."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async args => executor.execute({
      toolName: "confirm_password_reset",
      run: async () => {
        const body = { email: args.email, code: args.code, newPassword: args.newPassword };
        executor.validateRequestBody("confirmPasswordReset", body);
        const result = await confirmPasswordResetUseCase.execute(body, executor.logger);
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
