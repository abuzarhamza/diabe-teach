import type { SignUpEmailVerification } from "../../../application/ports/inbound/sign-up-without-verification.port.js";
import type { AccountTokenSignerPort, AccountTokenVerifierPort } from "../../../application/ports/outbound/account-token.port.js";
import type { BoardSeedGeneratorPort, SeededRandomPort } from "../../../application/ports/outbound/board-randomness.port.js";
import type { CapabilityTokenPort, CapabilityTokenSignerPort } from "../../../application/ports/outbound/capability-token.port.js";
import type { ClockPort } from "../../../application/ports/outbound/clock.port.js";
import type { EmailSenderPort } from "../../../application/ports/outbound/email-sender.port.js";
import type { IdGeneratorPort } from "../../../application/ports/outbound/id-generator.port.js";
import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";
import type { PasswordHasherPort } from "../../../application/ports/outbound/password-hasher.port.js";
import type { PasswordResetServices } from "../../../application/ports/outbound/password-reset.port.js";
import type { CurriculumPackRepositoryPort } from "../../../application/ports/outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "../../../application/ports/outbound/persistence/game-session-repository.port.js";
import type { InstructorAccountRepositoryPort } from "../../../application/ports/outbound/persistence/instructor-account-repository.port.js";
import type { PendingSignUpRepositoryPort } from "../../../application/ports/outbound/persistence/pending-sign-up-repository.port.js";
import type { SignUpCodeEmailTemplatePort } from "../../../application/ports/outbound/sign-up-code-email-template.port.js";
import type { SignUpCodeCipherPort, SignUpCodeSourcePort } from "../../../application/ports/outbound/sign-up-code.port.js";
import type { WriteConflictBackoffPort } from "../../../application/ports/outbound/write-conflict-backoff.port.js";

/**
 * Port-only dependency contract for the MCP inbound adapter.
 * Intentionally decoupled from `AppRuntime` and outbound adapters to satisfy
 * hexagonal boundary rules.
 */
export interface McpServerDependencies {
  readonly packRepo: CurriculumPackRepositoryPort;
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly tokenSigner: CapabilityTokenSignerPort;
  readonly tokenVerifier: CapabilityTokenPort;
  readonly clock: ClockPort;
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
  readonly seededRandom: SeededRandomPort;
  readonly seedGenerator: BoardSeedGeneratorPort;
  readonly accountRepo: InstructorAccountRepositoryPort;
  readonly pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly signUpCodeSource: SignUpCodeSourcePort;
  readonly signUpCodeCipher: SignUpCodeCipherPort;
  readonly emailSender: EmailSenderPort;
  readonly signUpCodeEmailTemplate: SignUpCodeEmailTemplatePort;
  /** SIGN_UP_EMAIL_VERIFICATION; `off` makes sign_up_instructor create the account at once. Unset is `off`. */
  readonly signUpEmailVerification?: SignUpEmailVerification;
  readonly passwordHasher: PasswordHasherPort;
  readonly accountTokenSigner: AccountTokenSignerPort;
  readonly accountTokenVerifier: AccountTokenVerifierPort;
  readonly idGenerator: IdGeneratorPort;
  readonly logger?: LoggerPort;
  /** Forgot-password reset (ADR-0012); absent, both reset tools answer PASSWORD_RESET_UNAVAILABLE. */
  readonly passwordReset?: PasswordResetServices;
}

/**
 * Optional transport-level fallback credentials (used by `stdio` env defaults).
 * Explicit per-tool token arguments and HTTP `Authorization` headers take precedence.
 */
export interface McpDefaultTokens {
  readonly accountToken?: string;
  readonly capabilityToken?: string;
}

export interface CreateMcpServerOptions {
  readonly defaultTokens?: McpDefaultTokens;
}
