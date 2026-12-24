import type { StoredAccount } from "../../api/account-token-store.ts";
import type { InstructorAccountView, PasswordResetRequested, SignUpCodeSent, SignUpResult } from "../../api/accounts-api.ts";
import type { ApiHttpError } from "../../api/http-client.ts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { confirmPasswordReset, getCurrentAccount, requestPasswordReset, resendSignUpCode, signInInstructor, signUpInstructor, verifySignUp } from "../../api/accounts-api.ts";

// The only accounts file that uses TanStack Query. Screens call these hooks by what they do;
// each returns TanStack's result object: `mutate`, `isPending`, `error`, `data`, `reset`.

export interface Credentials {
  email: string;
  password: string;
  // The bot-check token, when the site has the check on.
  humanCheckToken?: string;
}

// What the screen wants to happen after a send: the hook stays free of routing and focus.
export interface SendCallbacks {
  onSuccess: () => void;
  onError: (error: ApiHttpError) => void;
}

// How many times a failed GET /accounts/me is tried again (a 401 never is).
const MAX_RETRIES = 3;

// Sign in to an Instructor Account: POST /api/v1/accounts/sign-in. Stores the Account Token on success.
export function useSignIn({ onSuccess, onError }: SendCallbacks) {
  return useMutation<StoredAccount, ApiHttpError, Credentials>({
    // The call `mutate(credentials)` makes.
    mutationFn: ({ email, password, humanCheckToken }) => signInInstructor(email, password, humanCheckToken),
    // Runs once the API accepts the sign-in.
    onSuccess,
    // Runs once the API refuses it; `error` then holds the refusal for the screen.
    onError,
  });
}

// Create an Instructor Account: POST /api/v1/accounts/sign-up. Either emails a code (nobody signed in yet)
// or, with verification off, creates the account and stores the Account Token.
// `onSuccess` gets the result and the credentials sent, so the screen can open Game Setup or carry
// the email to "Enter your code".
export function useCreateAccount({ onSuccess, onError }: { onSuccess: (result: SignUpResult, credentials: Credentials) => void; onError: (error: ApiHttpError) => void }) {
  return useMutation<SignUpResult, ApiHttpError, Credentials>({
    // The call `mutate(credentials)` makes.
    mutationFn: ({ email, password, humanCheckToken }) => signUpInstructor(email, password, humanCheckToken),
    // Runs once the API accepts the sign-up (code emailed, or account created).
    onSuccess: (result, credentials) => onSuccess(result, credentials),
    // Runs once the API refuses it; `error` then holds the refusal for the screen.
    onError,
  });
}

export interface SignUpCodeEntry {
  email: string;
  code: string;
}

// Confirm the emailed code: POST /api/v1/accounts/sign-up/verify. Creates the account and stores the Account Token.
export function useVerifySignUp({ onSuccess, onError }: SendCallbacks) {
  return useMutation<StoredAccount, ApiHttpError, SignUpCodeEntry>({
    mutationFn: ({ email, code }) => verifySignUp(email, code),
    onSuccess,
    onError,
  });
}

export interface ResendRequest {
  email: string;
  // The bot-check token, when the site has the check on.
  humanCheckToken?: string;
}

// Email the same code again: POST /api/v1/accounts/sign-up/resend.
export function useResendSignUpCode({ onError }: Pick<SendCallbacks, "onError">) {
  return useMutation<SignUpCodeSent, ApiHttpError, ResendRequest>({
    mutationFn: ({ email, humanCheckToken }) => resendSignUpCode(email, humanCheckToken),
    onError,
  });
}

// Forgot password, step one: POST /api/v1/accounts/password-reset (always 202).
export function useRequestPasswordReset({ onSuccess, onError }: SendCallbacks) {
  return useMutation<PasswordResetRequested, ApiHttpError, ResendRequest>({
    mutationFn: ({ email, humanCheckToken }) => requestPasswordReset(email, humanCheckToken),
    onSuccess,
    onError,
  });
}

export interface PasswordResetEntry {
  email: string;
  code: string;
  newPassword: string;
}

// Forgot password, step two: POST /api/v1/accounts/password-reset/confirm. Stores the Account Token.
export function useConfirmPasswordReset({ onSuccess, onError }: SendCallbacks) {
  return useMutation<StoredAccount, ApiHttpError, PasswordResetEntry>({
    mutationFn: ({ email, code, newPassword }) => confirmPasswordReset(email, code, newPassword),
    onSuccess,
    onError,
  });
}

// Confirms the signed-in teacher with GET /api/v1/accounts/me while a teacher screen shows.
export function useCurrentAccount(account: StoredAccount | null) {
  return useQuery<InstructorAccountView, ApiHttpError>({
    // The cache name. `accountId` is in it so a different teacher signing in is asked about afresh,
    // never shown the previous teacher's answer.
    queryKey: ["accounts", "me", account?.accountId],
    // The call that fetches the answer.
    queryFn: getCurrentAccount,
    // Ask only while someone is signed in; with no token there is nothing to confirm.
    enabled: account !== null,
    // Try again on a network or server failure, but not on 401: the token was refused and is already
    // cleared (http-client.ts), so asking again cannot succeed.
    retry: (failureCount, error) => error.status !== 401 && failureCount < MAX_RETRIES,
  });
}
