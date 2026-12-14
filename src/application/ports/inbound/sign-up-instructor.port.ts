import type { AccountTokenSignerPort } from "../outbound/account-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { IdGeneratorPort } from "../outbound/id-generator.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PasswordHasherPort } from "../outbound/password-hasher.port.js";
import type { InstructorAccountRepositoryPort } from "../outbound/persistence/instructor-account-repository.port.js";

export interface SignUpInstructorCommand {
  readonly email: unknown;
  readonly password: unknown;
}

export interface SignUpInstructorResult {
  readonly accountId: string;
  readonly email: string;
  readonly accountToken: string;
  readonly expiresAt: Date;
}

export interface SignUpInstructorDependencies {
  readonly accountRepo: InstructorAccountRepositoryPort;
  readonly passwordHasher: PasswordHasherPort;
  readonly accountTokenSigner: AccountTokenSignerPort;
  readonly idGenerator: IdGeneratorPort;
  readonly clock: ClockPort;
}

export interface SignUpInstructorUseCasePort {
  execute: (command: SignUpInstructorCommand, logger?: LoggerPort) => Promise<SignUpInstructorResult>;
}
