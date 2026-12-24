import type {
  PasswordResetConfirmResult,
  PasswordResetProps,
  PasswordResetSendPermission,
  StartPasswordResetInput,
} from "./password-reset.types.js";
import { AccountEmail } from "../instructor-account/account-email.js";

/**
 * A forgotten-password reset waiting for its emailed code (ADR-0012). The
 * right code, with a new password, changes the Instructor Account's
 * password. Aggregate Root; one per email. Asking again replaces the code.
 */
export class PasswordReset {
  /** How long a code works. */
  public static readonly LIFETIME_MS = 5 * 24 * 60 * 60 * 1000;
  /** Wrong codes allowed against one code. */
  public static readonly MAX_WRONG_TRIES = 5;
  /** Seconds between two emails of a code. */
  public static readonly RESEND_INTERVAL_SEC = 60;
  /** Emails allowed in any rolling hour. */
  public static readonly MAX_SENDS_PER_HOUR = 5;
  /** The rolling window the hourly limit counts in. */
  public static readonly SEND_WINDOW_MS = 60 * 60 * 1000;

  #props: PasswordResetProps;

  private constructor(props: PasswordResetProps) {
    this.#props = {
      ...props,
      sentAt: [...props.sentAt],
    };
  }

  /** A new Password Reset with its scrambled code, not emailed yet. */
  public static start(input: StartPasswordResetInput): PasswordReset {
    return new PasswordReset({
      email: AccountEmail.parse(input.email).value,
      accountId: input.accountId,
      codeHash: input.codeHash,
      wrongTries: 0,
      sentAt: [],
      lastSentAt: null,
      lastMessageId: null,
      createdAt: input.now,
      expiresAt: new Date(input.now.getTime() + PasswordReset.LIFETIME_MS),
      version: 0,
    });
  }

  /** Restores a Password Reset exactly as stored. */
  public static rehydrate(props: PasswordResetProps): PasswordReset {
    return new PasswordReset(props);
  }

  public get email(): string {
    return this.#props.email;
  }

  public get accountId(): string {
    return this.#props.accountId;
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

  /**
   * Asking again: a new code replaces the old one (which stops working), with
   * no wrong tries and a fresh 5 days. The send history stays, so the limit
   * of one email a minute and five an hour still holds.
   */
  public renew(codeHash: string, now: Date): void {
    this.#props = {
      ...this.#props,
      codeHash,
      wrongTries: 0,
      expiresAt: new Date(now.getTime() + PasswordReset.LIFETIME_MS),
    };
  }

  /** Records that the code was emailed at `now`, with the service's message id. */
  public recordSent(messageId: string, now: Date): void {
    this.#props = {
      ...this.#props,
      sentAt: [
        ...this.#sendsInWindow(now),
        now,
      ],
      lastSentAt: now,
      lastMessageId: messageId,
    };
  }

  /**
   * May a code be emailed at `now`? Refused within 60 s of the last email,
   * or when five went out in the last hour; then `retryAfterSec` is how long
   * to wait.
   */
  public canSend(now: Date): PasswordResetSendPermission {
    const nowMs = now.getTime();
    let allowedFromMs = nowMs;
    const { lastSentAt } = this.#props;
    if (lastSentAt !== null) {
      allowedFromMs = Math.max(allowedFromMs, lastSentAt.getTime() + PasswordReset.RESEND_INTERVAL_SEC * 1000);
    }
    const inWindow = this.#sendsInWindow(now);
    if (inWindow.length >= PasswordReset.MAX_SENDS_PER_HOUR) {
      const freeing = inWindow[inWindow.length - PasswordReset.MAX_SENDS_PER_HOUR]!;
      allowedFromMs = Math.max(allowedFromMs, freeing.getTime() + PasswordReset.SEND_WINDOW_MS);
    }
    if (allowedFromMs <= nowMs) {
      return { allowed: true };
    }
    return {
      allowed: false,
      retryAfterSec: Math.ceil((allowedFromMs - nowMs) / 1000),
    };
  }

  #sendsInWindow(now: Date): Date[] {
    const windowStartMs = now.getTime() - PasswordReset.SEND_WINDOW_MS;
    return this.#props.sentAt
      .filter(sentAt => sentAt.getTime() > windowStartMs)
      .sort((a, b) => a.getTime() - b.getTime());
  }

  /** True from exactly 5 days after the latest code: it no longer works. */
  public isExpired(now: Date): boolean {
    return now.getTime() >= this.#props.expiresAt.getTime();
  }

  /** True once five wrong codes were entered against the latest code. */
  public get isEnded(): boolean {
    return this.#props.wrongTries >= PasswordReset.MAX_WRONG_TRIES;
  }

  /**
   * Applies one code check at `now`. The caller compares the typed code with
   * the stored hash (in constant time) and passes whether it matched. Once
   * expired or ended no code works and nothing is counted; a wrong code
   * counts one try, and the fifth ends the Password Reset.
   */
  public confirm(codeMatches: boolean, now: Date): PasswordResetConfirmResult {
    if (this.isEnded) {
      return { outcome: "ended" };
    }
    if (this.isExpired(now)) {
      return { outcome: "expired" };
    }
    if (codeMatches) {
      return { outcome: "confirmed" };
    }
    const wrongTries = this.#props.wrongTries + 1;
    this.#props = { ...this.#props, wrongTries };
    if (this.isEnded) {
      return { outcome: "ended" };
    }
    return {
      outcome: "wrong-code",
      triesLeft: PasswordReset.MAX_WRONG_TRIES - wrongTries,
    };
  }

  public toProps(): PasswordResetProps {
    return {
      ...this.#props,
      sentAt: [...this.#props.sentAt],
    };
  }
}
