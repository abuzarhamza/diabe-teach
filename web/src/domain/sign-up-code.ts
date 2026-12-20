// The "Enter your code" rules (sign-up-code-screen spec; the API's ADR-0011): what a sign-up code looks
// like, the checks made before anything is sent, and the API's refusals as the teacher reads them.
// Pure rules: no React, no fetch, no storage.

import type { ApiRefusal } from "./login-errors.ts";
import { EMAIL_NOT_SENT_SENTENCE, FIELD_SENTENCES, isEmailShaped, loginErrorView } from "./login-errors.ts";

export type SignUpCodeField = "email" | "code";

export interface SignUpCodeErrorView {
  sentence: string;
  focusField: SignUpCodeField | null;
}

// 8 characters from ABCDEFGHJKLMNPQRSTUVWXYZ23456789: capital letters and digits without 0, O, 1 and I,
// the alphabet the server uses (src/domain/pending-sign-up/sign-up-code.ts).
const CODE_SHAPE = /^[A-HJ-NP-Z2-9]{8}$/;
// Spaces and dashes a teacher may type between the characters.
const SEPARATORS = /[\s-]/g;

export const CODE_SHAPE_SENTENCE = "Enter the 8 letters and numbers from the email. Codes never use 0, O, 1 or I.";
export const SIGN_UP_NOT_FOUND_SENTENCE
  = "No sign-up is waiting for this email: it ended after 30 days or too many wrong codes. Create your account again.";

const SECONDS_PER_MINUTE = 60;

// The code as the server reads it: capitals, no spaces or dashes.
export function normaliseSignUpCode(code: string): string {
  return code.replace(SEPARATORS, "").toUpperCase();
}

function emailProblem(email: string): SignUpCodeErrorView | null {
  return isEmailShaped(email)
    ? null
    : { sentence: FIELD_SENTENCES.email, focusField: "email" };
}

// Before "Send the code again": only the email is needed.
export function resendProblem(email: string): SignUpCodeErrorView | null {
  return emailProblem(email);
}

// Before "Create my account": the email first, then the code's shape.
export function verifyProblem(email: string, code: string): SignUpCodeErrorView | null {
  const problem = emailProblem(email);
  if (problem)
    return problem;
  if (!CODE_SHAPE.test(normaliseSignUpCode(code)))
    return { sentence: CODE_SHAPE_SENTENCE, focusField: "code" };
  return null;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1
    ? one
    : many}`;
}

// "42 seconds" under a minute, otherwise whole minutes rounded up ("2 minutes" for 61 s).
function waitText(seconds: number): string {
  if (seconds < SECONDS_PER_MINUTE)
    return plural(seconds, "second", "seconds");
  return plural(Math.ceil(seconds / SECONDS_PER_MINUTE), "minute", "minutes");
}

function numberDetail(error: ApiRefusal, key: string): number | null {
  const value = error.details?.[key];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

export function signUpCodeErrorView(error: ApiRefusal): SignUpCodeErrorView {
  switch (error.code) {
    case "SIGN_UP_CODE_WRONG": {
      const triesLeft = numberDetail(error, "triesLeft");
      return {
        sentence: triesLeft === null
          ? "That code is not right."
          : `That code is not right. ${plural(triesLeft, "try", "tries")} left.`,
        focusField: "code",
      };
    }
    case "SIGN_UP_NOT_FOUND":
      return { sentence: SIGN_UP_NOT_FOUND_SENTENCE, focusField: "email" };
    case "RESEND_TOO_SOON": {
      const seconds = numberDetail(error, "retryAfterSec");
      return {
        sentence: seconds === null
          ? "Wait a minute before asking again."
          : `Wait ${waitText(seconds)} before asking again.`,
        focusField: null,
      };
    }
    case "EMAIL_NOT_SENT":
      return { sentence: EMAIL_NOT_SENT_SENTENCE, focusField: null };
    case "INVALID_REQUEST_BODY":
      if (error.details?.field === "code")
        return { sentence: CODE_SHAPE_SENTENCE, focusField: "code" };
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

// What the screen says after "Send the code again" is accepted.
export function resendSentence(): string {
  return "We emailed the code again.";
}
