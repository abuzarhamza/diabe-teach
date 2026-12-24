import { DomainError } from "../../domain/errors/domain-errors.js";

/**
 * Password reset needs email (EMAIL_PROVIDER) and SIGN_UP_CODE_SECRET; a
 * deployed site without both answers this (503) on both reset routes,
 * before looking anything up, so it reveals nothing about the email.
 */
export class PasswordResetUnavailableError extends DomainError {
  public readonly code = "PASSWORD_RESET_UNAVAILABLE" as const;

  public constructor() {
    super("Password reset is not available on this site: email is not set up. Contact the site owner.");
  }
}
