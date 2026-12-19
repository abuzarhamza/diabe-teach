import type {
  PendingSignUpProps,
  PendingSignUpVerifyResult,
  StartPendingSignUpInput,
} from "./pending-sign-up.types.js";
import { AccountEmail } from "../instructor-account/account-email.js";

/**
 * A sign-up waiting for its emailed code. No Instructor Account exists until
 * the right code turns this into one. Aggregate Root; one per email.
 */
export class PendingSignUp {
  /** How long the code works. */
  public static readonly LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
  /** Wrong codes allowed. */
  public static readonly MAX_WRONG_TRIES = 5;
  /** Seconds between two emails of the code. */
  public static readonly RESEND_INTERVAL_SEC = 60;

  #props: PendingSignUpProps;

  private constructor(props: PendingSignUpProps) {
    this.#props = {
      ...props,
      sentAt: [...props.sentAt],
    };
  }

  /** A new Pending Sign-up with its scrambled code, not emailed yet. */
  public static start(input: StartPendingSignUpInput): PendingSignUp {
    return new PendingSignUp({
      email: AccountEmail.parse(input.email).value,
      passwordHash: input.passwordHash,
      codeHash: input.code.hash,
      codeCiphertext: input.code.ciphertext,
      wrongTries: 0,
      sentAt: [],
      lastSentAt: null,
      lastMessageId: null,
      createdAt: input.now,
      expiresAt: new Date(input.now.getTime() + PendingSignUp.LIFETIME_MS),
      version: 0,
    });
  }

  /** Restores a Pending Sign-up exactly as stored. */
  public static rehydrate(props: PendingSignUpProps): PendingSignUp {
    return new PendingSignUp(props);
  }

  public get email(): string {
    return this.#props.email;
  }

  public get passwordHash(): string {
    return this.#props.passwordHash;
  }

  public get codeHash(): string {
    return this.#props.codeHash;
  }

  public get wrongTries(): number {
    return this.#props.wrongTries;
  }

  public get lastMessageId(): string | null {
    return this.#props.lastMessageId;
  }

  public get version(): number {
    return this.#props.version;
  }

  /** Records that the code was emailed at `now`, with the service's message id. */
  public recordSent(messageId: string, now: Date): void {
    this.#props = {
      ...this.#props,
      sentAt: [...this.#props.sentAt, now],
      lastSentAt: now,
      lastMessageId: messageId,
    };
  }

  /** Seconds from `now` until the code may be emailed again (0 when it may now). */
  public resendAfterSec(now: Date): number {
    const { lastSentAt } = this.#props;
    if (lastSentAt === null) {
      return 0;
    }
    const nextAllowedMs = lastSentAt.getTime() + PendingSignUp.RESEND_INTERVAL_SEC * 1000;
    return Math.max(0, Math.ceil((nextAllowedMs - now.getTime()) / 1000));
  }

  /**
   * Applies one code check. The caller compares the typed code with the
   * stored hash (in constant time) and passes whether it matched; a wrong
   * code counts one try.
   */
  public verify(codeMatches: boolean): PendingSignUpVerifyResult {
    if (codeMatches) {
      return { outcome: "verified" };
    }
    const wrongTries = this.#props.wrongTries + 1;
    this.#props = { ...this.#props, wrongTries };
    return {
      outcome: "wrong-code",
      triesLeft: Math.max(0, PendingSignUp.MAX_WRONG_TRIES - wrongTries),
    };
  }

  public toProps(): PendingSignUpProps {
    return {
      ...this.#props,
      sentAt: [...this.#props.sentAt],
    };
  }
}
