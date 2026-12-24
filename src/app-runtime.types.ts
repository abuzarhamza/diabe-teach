import type { SignUpEmailVerification } from "./application/ports/inbound/sign-up-without-verification.port.js";
import type { AccountTokenSignerPort, AccountTokenVerifierPort } from "./application/ports/outbound/account-token.port.js";
import type { BoardSeedGeneratorPort, SeededRandomPort } from "./application/ports/outbound/board-randomness.port.js";
import type { CapabilityTokenPort, CapabilityTokenSignerPort } from "./application/ports/outbound/capability-token.port.js";
import type { ClockPort } from "./application/ports/outbound/clock.port.js";
import type { EmailSenderPort } from "./application/ports/outbound/email-sender.port.js";
import type { HumanCheckPort } from "./application/ports/outbound/human-check.port.js";
import type { IdGeneratorPort } from "./application/ports/outbound/id-generator.port.js";
import type { LoggerPort, LogLevel } from "./application/ports/outbound/logger.port.js";
import type { PasswordHasherPort } from "./application/ports/outbound/password-hasher.port.js";
import type { PasswordResetServices } from "./application/ports/outbound/password-reset.port.js";
import type { CurriculumPackRepositoryPort } from "./application/ports/outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "./application/ports/outbound/persistence/game-session-repository.port.js";
import type { InstructorAccountRepositoryPort } from "./application/ports/outbound/persistence/instructor-account-repository.port.js";
import type { PasswordResetRepositoryPort } from "./application/ports/outbound/persistence/password-reset-repository.port.js";
import type { PendingSignUpRepositoryPort } from "./application/ports/outbound/persistence/pending-sign-up-repository.port.js";
import type { SignUpCodeEmailTemplatePort } from "./application/ports/outbound/sign-up-code-email-template.port.js";
import type { SignUpCodeCipherPort, SignUpCodeSourcePort } from "./application/ports/outbound/sign-up-code.port.js";
import type { WriteConflictBackoffPort } from "./application/ports/outbound/write-conflict-backoff.port.js";

/** Which store backs the three repositories; one per deployment (ADR-0010). */
export type DatabaseProvider = "mongo" | "postgres";

/**
 * Which email sender `AppRuntime` builds: Resend (EMAIL_PROVIDER=resend), the
 * local outbox (always under netlify dev), or none (a deployed site with no
 * EMAIL_PROVIDER, whose sends fail closed).
 */
export type EmailConfig
  = | {
    readonly provider: "resend";
    /** RESEND_API_KEY. */
    readonly resendApiKey: string;
    /** EMAIL_FROM, for example `Concept Chain <no-reply@your-domain>`. */
    readonly from: string;
  }
  | { readonly provider: "outbox"; readonly outboxPath: string }
  | { readonly provider: "none" };

export interface RuntimeEnvConfig {
  /** From DATABASE_PROVIDER / `database.provider`; `mongo` when unset. */
  readonly databaseProvider: DatabaseProvider;
  /** From DATABASE_URL, else NETLIFY_DB_URL, else `postgres.url`; only read when the provider is postgres. */
  readonly postgresUrl?: string;
  readonly mongoUri?: string;
  readonly mongoDbName: string;
  readonly capabilityTokenSecret?: string;
  /** Signs Account Tokens; kept apart so rotating one secret never invalidates the other token kind. */
  readonly accountTokenSecret?: string;
  readonly apiKey?: string;
  /** From LOG_LEVEL / `logging.level`; `info` by default, `debug` under netlify dev. */
  readonly logLevel: LogLevel;
  /** A LOG_LEVEL / `logging.level` value that isn't a level; `logLevel` is then `info`. */
  readonly invalidLogLevel?: string;
  /** From LOG_PRETTY / `logging.pretty`; only ever true under netlify dev. */
  readonly logPretty: boolean;
  /** From EMAIL_PROVIDER, RESEND_API_KEY and EMAIL_FROM; the outbox under netlify dev. */
  readonly email: EmailConfig;
  /**
   * From SIGN_UP_CODE_SECRET / `auth.sign_up_code_secret`; under netlify dev
   * a fixed dev-only value when neither is set. Undefined on a deployed site
   * without one, where sign-up and verify fail closed.
   */
  readonly signUpCodeSecret?: string;
  /**
   * From SITE_URL, else Netlify's URL; `http://localhost:8888` under netlify
   * dev. Undefined on a deployed site with neither: the sign-up email then
   * has no button.
   */
  readonly siteUrl?: string;
  /** From SIGN_UP_EMAIL_VERIFICATION; `off` when unset. */
  readonly signUpEmailVerification: SignUpEmailVerification;
  /** From TURNSTILE_SECRET_KEY; unset turns the bot check off (local work, tests, CI). */
  readonly turnstileSecretKey?: string;
}

export interface ProductionDependencies {
  readonly packRepo: CurriculumPackRepositoryPort;
  readonly sessionRepo?: GameSessionRepositoryPort;
  readonly tokenSigner?: CapabilityTokenSignerPort;
  readonly tokenVerifier?: CapabilityTokenPort;
  readonly clock?: ClockPort;
  /** Jittered waits between Game Session write-conflict retries. */
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
  readonly seededRandom?: SeededRandomPort;
  readonly seedGenerator?: BoardSeedGeneratorPort;
  readonly accountRepo: InstructorAccountRepositoryPort;
  /** Pending Sign-ups (ADR-0011), from the same store as the other repositories. */
  readonly pendingSignUpRepo?: PendingSignUpRepositoryPort;
  /** Secure random 8-character sign-up codes. */
  readonly signUpCodeSource?: SignUpCodeSourcePort;
  /** Scrambles sign-up codes with SIGN_UP_CODE_SECRET. */
  readonly signUpCodeCipher?: SignUpCodeCipherPort;
  readonly passwordHasher?: PasswordHasherPort;
  readonly accountTokenSigner?: AccountTokenSignerPort;
  readonly accountTokenVerifier?: AccountTokenVerifierPort;
  readonly idGenerator?: IdGeneratorPort;
  readonly apiKey?: string;
  readonly requireApiKey?: boolean;
  readonly logger?: LoggerPort;
  /** Sends transactional email (Resend, the dev outbox, or the fail-closed sender). */
  readonly emailSender?: EmailSenderPort;
  /** Writes the sign-up code email (subject, text, HTML); built once, shared by sign-up and resend. */
  readonly signUpCodeEmailTemplate?: SignUpCodeEmailTemplatePort;
  /** `off` makes sign-up create the account at once (201); `on`, or unset, emails a code (202). */
  readonly signUpEmailVerification?: SignUpEmailVerification;
  /** The bot check on sign-up, sign-in and resend; undefined (off) without TURNSTILE_SECRET_KEY. */
  readonly humanCheck?: HumanCheckPort;
  /**
   * Forgot-password reset (ADR-0012): present only when the site can send
   * email and has SIGN_UP_CODE_SECRET; absent, both reset routes answer 503
   * PASSWORD_RESET_UNAVAILABLE.
   */
  readonly passwordReset?: PasswordResetServices;
  /**
   * The Password Reset store, wired whatever the email settings, so the
   * daily cleanup can always run.
   */
  readonly passwordResetRepo?: PasswordResetRepositoryPort;
}
