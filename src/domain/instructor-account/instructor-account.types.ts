/** Everything stored for an Instructor Account. Never holds the plain password. */
export interface InstructorAccountProps {
  readonly accountId: string;
  /** Trimmed and lower-cased; unique across accounts. */
  readonly email: string;
  /** An argon2id hash of the password (an encoded PHC string). */
  readonly passwordHash: string;
  /** Wrong passwords in a row since the last successful sign-in. */
  readonly failedSignInCount: number;
  /** While set and in the future, sign-in is refused. */
  readonly lockedUntil: Date | null;
  readonly createdAt: Date;
  /**
   * When the password was last changed by a reset (ADR-0012); null or absent
   * when it never was. Kept so a later change can refuse Account Tokens
   * issued before it.
   */
  readonly passwordChangedAt?: Date | null;
}

export interface RegisterInstructorAccountInput {
  readonly accountId: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly createdAt: Date;
}
