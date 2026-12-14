import type { AccountTokenSignerPort } from "../outbound/account-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PasswordHasherPort } from "../outbound/password-hasher.port.js";
import type { InstructorAccountRepositoryPort } from "../outbound/persistence/instructor-account-repository.port.js";

export interface SignInInstructorCommand {
  readonly email: unknown;
  readonly password: unknown;
}

export interface SignInInstructorResult {
  readonly accountId: string;
  readonly email: string;
  readonly accountToken: string;
  readonly expiresAt: Date;
}

export interface SignInInstructorDependencies {
  readonly accountRepo: InstructorAccountRepositoryPort;
  readonly passwordHasher: PasswordHasherPort;
  readonly accountTokenSigner: AccountTokenSignerPort;
  readonly clock: ClockPort;
}

export interface SignInInstructorUseCasePort {
  execute: (command: SignInInstructorCommand, logger?: LoggerPort) => Promise<SignInInstructorResult>;
}
