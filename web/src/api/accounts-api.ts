// The Instructor Account routes (docs/api/openapi.yaml, /api/v1/accounts/*).
import type { StoredAccount } from "./account-token-store.ts";
import { accountFromSnapshot, readStoredAccountSnapshot, saveAccount } from "./account-token-store.ts";
import { ApiHttpError, apiRequest } from "./http-client.ts";

export type AccountTokenResponse = StoredAccount;

// The body field that carries the Cloudflare Turnstile token (bot check), sent only when there is one.
const HUMAN_CHECK_FIELD = "cf-turnstile-response";

function withHumanCheck(body: Record<string, string>, humanCheckToken?: string): Record<string, string> {
  return humanCheckToken
    ? { ...body, [HUMAN_CHECK_FIELD]: humanCheckToken }
    : body;
}

export interface InstructorAccountView {
  accountId: string;
  email: string;
  createdAt: string;
}

// POST /api/v1/accounts/sign-in (200). The email is trimmed here; the server lower-cases it.
// The returned Account Token is saved, so the teacher stays signed in after a reload.
// `humanCheckToken` is the bot-check token, when the site has the check on.
export async function signInInstructor(email: string, password: string, humanCheckToken?: string): Promise<StoredAccount> {
  const response = await apiRequest<AccountTokenResponse>("POST", "/api/v1/accounts/sign-in", {
    body: withHumanCheck({
      email: email.trim(),
      password,
    }, humanCheckToken),
  });
  return saveAccount(response);
}

export interface SignUpCodeSent {
  status: "code-sent";
  resendAfterSec: number;
}

// What sign-up answered: "code-sent" (202, verification on) or the stored account (201, verification off).
export type SignUpResult
  = | { kind: "code-sent"; sent: SignUpCodeSent }
    | { kind: "signed-in"; account: StoredAccount };

function isCodeSent(body: SignUpCodeSent | AccountTokenResponse): body is SignUpCodeSent {
  return (body as Partial<SignUpCodeSent>).status === "code-sent";
}

// POST /api/v1/accounts/sign-up. With email verification on (202) it stores a Pending Sign-up and emails an
// 8-character code (ADR-0011): no account yet, the teacher confirms the code with verifySignUp.
// With verification off (201) it creates the Instructor Account at once; the Account Token is saved.
// The two answers are told apart by their body. The email is trimmed here; the server lower-cases it.
export async function signUpInstructor(email: string, password: string, humanCheckToken?: string): Promise<SignUpResult> {
  const response = await apiRequest<SignUpCodeSent | AccountTokenResponse>("POST", "/api/v1/accounts/sign-up", {
    body: withHumanCheck({
      email: email.trim(),
      password,
    }, humanCheckToken),
  });
  if (isCodeSent(response))
    return { kind: "code-sent", sent: response };
  return {
    kind: "signed-in",
    account: saveAccount(response),
  };
}

// POST /api/v1/accounts/sign-up/verify (201): the right code creates the Instructor Account and signs it in.
// The code is sent as the teacher typed it, already in capitals without spaces or dashes. The Account Token is saved.
export async function verifySignUp(email: string, code: string): Promise<StoredAccount> {
  const response = await apiRequest<AccountTokenResponse>("POST", "/api/v1/accounts/sign-up/verify", {
    body: {
      email: email.trim(),
      code,
    },
  });
  return saveAccount(response);
}

// POST /api/v1/accounts/sign-up/resend (202): emails the same code again (at most once a minute, five an hour).
export async function resendSignUpCode(email: string, humanCheckToken?: string): Promise<SignUpCodeSent> {
  return apiRequest<SignUpCodeSent>("POST", "/api/v1/accounts/sign-up/resend", {
    body: withHumanCheck({
      email: email.trim(),
    }, humanCheckToken),
  });
}

export interface PasswordResetRequested {
  status: "reset-requested";
  resendAfterSec: number;
}

// POST /api/v1/accounts/password-reset (202): emails a reset code if an account uses the email (ADR-0012).
// The answer is the same for every email, so the screen never learns whether the account exists.
export async function requestPasswordReset(email: string, humanCheckToken?: string): Promise<PasswordResetRequested> {
  return apiRequest<PasswordResetRequested>("POST", "/api/v1/accounts/password-reset", {
    body: withHumanCheck({
      email: email.trim(),
    }, humanCheckToken),
  });
}

// POST /api/v1/accounts/password-reset/confirm (200): the right code sets the new password and signs the
// teacher in. The code is sent in capitals without spaces or dashes. The Account Token is saved.
export async function confirmPasswordReset(email: string, code: string, newPassword: string): Promise<StoredAccount> {
  const response = await apiRequest<AccountTokenResponse>("POST", "/api/v1/accounts/password-reset/confirm", {
    body: {
      email: email.trim(),
      code,
      newPassword,
    },
  });
  return saveAccount(response);
}

// GET /api/v1/accounts/me (200) with the stored Account Token: confirms the server still accepts it.
// A 401 clears the token and leaves the "not accepted" reason for the Login screen (http-client.ts).
export async function getCurrentAccount(): Promise<InstructorAccountView> {
  const account = accountFromSnapshot(readStoredAccountSnapshot());
  if (!account)
    throw new ApiHttpError(401, "UNAUTHORIZED_TOKEN", "Sign in to continue.");
  return apiRequest<InstructorAccountView>("GET", "/api/v1/accounts/me", {
    auth: { kind: "account", token: account.accountToken },
  });
}
