// The "Forgot your password?" rules (password-reset-web spec; the API's ADR-0012): the checks made before
// anything is sent, and the API's refusals as the teacher reads them. Pure rules: no React, no fetch, no storage.

import type { ApiRefusal } from "./login-errors.ts";
import { EMAIL_NOT_SENT_SENTENCE, FIELD_SENTENCES, isEmailShaped, loginErrorView, MIN_PASSWORD_LENGTH } from "./login-errors.ts";
import { CODE_SHAPE_SENTENCE, normaliseSignUpCode } from "./sign-up-code.ts";

export type PasswordResetField = "email" | "code" | "newPassword" | "confirmPassword";

export interface PasswordResetErrorView {
  sentence: string;
  focusField: PasswordResetField | null;
}

// The code has the sign-up code's shape (the server uses the same alphabet for both).
const CODE_SHAPE = /^[A-HJ-NP-Z2-9]{8}$/;

export const RESET_REQUESTED_SENTENCE = "If an account uses this email, we sent it a code. It works for 5 days.";
export const RESET_NOT_FOUND_SENTENCE
  = "That code has ended (after 5 days or too many wrong tries), or no reset was asked for this email. Ask for a new code.";
export const PASSWORD_RESET_UNAVAILABLE_SENTENCE = "Password reset isn't available on this site yet. Contact the site owner.";
export const PASSWORDS_DIFFER_SENTENCE = "The two new passwords don't match.";

function emailProblem(email: string): PasswordResetErrorView | null {
  return isEmailShaped(email)
    ? null
    : { sentence: FIELD_SENTENCES.email, focusField: "email" };
}

// Before "Email me a code" or "Send a new code": only the email is needed.
export function requestResetProblem(email: string): PasswordResetErrorView | null {
  return emailProblem(email);
}

// Before "Set new password": the email, the code's shape, the password rule, then that both passwords match.
export function confirmResetProblem(email: string, code: string, newPassword: string, confirmPassword: string): PasswordResetErrorView | null {
  const problem = emailProblem(email);
  if (problem)
    return problem;
  if (!CODE_SHAPE.test(normaliseSignUpCode(code)))
    return { sentence: CODE_SHAPE_SENTENCE, focusField: "code" };
  if (newPassword.length < MIN_PASSWORD_LENGTH)
    return { sentence: FIELD_SENTENCES.password, focusField: "newPassword" };
  if (newPassword !== confirmPassword)
    return { sentence: PASSWORDS_DIFFER_SENTENCE, focusField: "confirmPassword" };
  return null;
}

function triesText(count: number): string {
  return `${count} ${count === 1
    ? "try"
    : "tries"}`;
}

export function passwordResetErrorView(error: ApiRefusal): PasswordResetErrorView {
  switch (error.code) {
    case "RESET_CODE_WRONG": {
      const triesLeft = error.details?.triesLeft;
      return {
        sentence: typeof triesLeft === "number"
          ? `That code is not right. ${triesText(triesLeft)} left.`
          : "That code is not right.",
        focusField: "code",
      };
    }
    case "RESET_NOT_FOUND":
      return { sentence: RESET_NOT_FOUND_SENTENCE, focusField: null };
    case "PASSWORD_RESET_UNAVAILABLE":
      return { sentence: PASSWORD_RESET_UNAVAILABLE_SENTENCE, focusField: null };
    case "EMAIL_NOT_SENT":
      return { sentence: EMAIL_NOT_SENT_SENTENCE, focusField: null };
    case "INVALID_REQUEST_BODY":
      if (error.details?.field === "code")
        return { sentence: CODE_SHAPE_SENTENCE, focusField: "code" };
      if (error.details?.field === "newPassword")
        return { sentence: FIELD_SENTENCES.password, focusField: "newPassword" };
      if (error.details?.field === "email")
        return { sentence: FIELD_SENTENCES.email, focusField: "email" };
      return { sentence: error.message, focusField: null };
    default: {
      const view = loginErrorView(error);
      return {
        sentence: view.sentence,
        focusField: view.focusField === "email"
          ? "email"
          : null,
      };
    }
  }
}
