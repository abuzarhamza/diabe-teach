import type { FormEvent } from "react";
import type { PasswordResetErrorView, PasswordResetField } from "../../domain/password-reset.ts";
import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { MIN_PASSWORD_LENGTH } from "../../domain/login-errors.ts";
import {
  confirmResetProblem,
  passwordResetErrorView,
  requestResetProblem,
  RESET_REQUESTED_SENTENCE,
} from "../../domain/password-reset.ts";
import { normaliseSignUpCode } from "../../domain/sign-up-code.ts";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { useHumanCheck } from "../shared/human-check.tsx";
import { useConfirmPasswordReset, useRequestPasswordReset } from "./account-hooks.ts";

type Step = "ask" | "set";

// The email the Login screen carried here in the navigation state, or "" when the screen was opened directly.
function emailFromState(state: unknown): string {
  if (state && typeof state === "object" && "email" in state && typeof state.email === "string")
    return state.email;
  return "";
}

// "Forgot your password?" (password-reset-web spec; ADR-0012). Step one asks for the email and emails a
// code; the answer is the same whether or not an account uses the email. Step two takes the code and a new
// password: the right code sets it, stores the Account Token and opens Game Setup, as sign-in does.
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [initialEmail] = useState(() => emailFromState(location.state));
  const [step, setStep] = useState<Step>("ask");
  const [email, setEmail] = useState(initialEmail);
  const [localProblem, setLocalProblem] = useState<PasswordResetErrorView | null>(null);
  const refs = {
    email: useRef<HTMLInputElement>(null),
    code: useRef<HTMLInputElement>(null),
    newPassword: useRef<HTMLInputElement>(null),
    confirmPassword: useRef<HTMLInputElement>(null),
  };
  // The bot check guards the requests that send an email; setting the password needs none (the code is the proof).
  const humanCheck = useHumanCheck();

  function focusField(field: PasswordResetField | null) {
    if (field)
      refs[field].current?.focus();
  }

  const request = useRequestPasswordReset({
    onSuccess: () => {
      setStep("set");
    },
    onError: error => focusField(passwordResetErrorView(error).focusField),
  });
  const confirm = useConfirmPasswordReset({
    onSuccess: () => navigate("/setup"),
    onError: error => focusField(passwordResetErrorView(error).focusField),
  });

  const isPending = request.isPending || confirm.isPending;
  const serverError = request.error ?? confirm.error;
  const shown = localProblem ?? (serverError
    ? passwordResetErrorView(serverError)
    : null);

  function clearAnswers(problem: PasswordResetErrorView | null) {
    setLocalProblem(problem);
    request.reset();
    confirm.reset();
    focusField(problem?.focusField ?? null);
  }

  function sendCode() {
    const problem = requestResetProblem(email) ?? (humanCheck.problem
      ? { sentence: humanCheck.problem, focusField: null }
      : null);
    clearAnswers(problem);
    if (problem)
      return;
    request.mutate({ email, humanCheckToken: humanCheck.token });
    // A token works once: ask the widget for a new one for the next send.
    humanCheck.reset();
  }

  function handleAsk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendCode();
  }

  function handleSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = refs.code.current?.value ?? "";
    const newPassword = refs.newPassword.current?.value ?? "";
    const confirmPassword = refs.confirmPassword.current?.value ?? "";
    const problem = confirmResetProblem(email, code, newPassword, confirmPassword);
    clearAnswers(problem);
    if (problem)
      return;
    confirm.mutate({
      email,
      code: normaliseSignUpCode(code),
      newPassword,
    });
  }

  function haveCode() {
    clearAnswers(null);
    setStep("set");
  }

  const emailField = (
    <div className="field">
      <label htmlFor="reset-email">Email</label>
      <input
        ref={refs.email}
        type="email"
        id="reset-email"
        name="email"
        maxLength={254}
        autoComplete="username"
        required
        value={email}
        onChange={event => setEmail(event.target.value)}
        placeholder="name@school.org"
        autoFocus={step === "ask"}
      />
    </div>
  );

  return (
    <div className="wrap">
      <section className="panel login">
        <div className="brand">
          <h1>Reset your password</h1>
          <p>
            {step === "ask"
              ? "Type the email you sign in with. We'll email you an 8-character code."
              : "Type the code from the email and choose a new password."}
          </p>
        </div>

        {step === "ask"
          ? (
              <form className="col" aria-label="Ask for a password reset code" noValidate onSubmit={handleAsk}>
                {emailField}
                {humanCheck.widget}
                <div className="row">
                  <button className="btn primary" type="submit" disabled={isPending}>Email me a code</button>
                  <button className="btn" type="button" disabled={isPending} onClick={haveCode}>I have a code</button>
                </div>
                <ErrorBanner sentence={shown?.sentence} error={localProblem ? null : serverError} />
              </form>
            )
          : (
              <form className="col" aria-label="Set a new password" noValidate onSubmit={handleSet}>
                {request.isSuccess && <p className="toast ok" role="status">{RESET_REQUESTED_SENTENCE}</p>}
                {emailField}
                <div className="field">
                  <label htmlFor="reset-code">Code</label>
                  <input
                    ref={refs.code}
                    type="text"
                    id="reset-code"
                    name="code"
                    maxLength={12}
                    autoComplete="one-time-code"
                    autoCapitalize="characters"
                    spellCheck={false}
                    required
                    placeholder="K7PM4RX9"
                    autoFocus
                    aria-describedby="reset-code-hint"
                  />
                  <span className="note" id="reset-code-hint">8 letters and numbers. Check your spam folder if it has not arrived.</span>
                </div>
                <div className="field">
                  <label htmlFor="reset-new-password">New password</label>
                  <input ref={refs.newPassword} type="password" id="reset-new-password" name="newPassword" maxLength={1024} autoComplete="new-password" required aria-describedby="reset-password-hint" />
                  <span className="note" id="reset-password-hint">{`At least ${MIN_PASSWORD_LENGTH} characters.`}</span>
                </div>
                <div className="field">
                  <label htmlFor="reset-confirm-password">Confirm new password</label>
                  <input ref={refs.confirmPassword} type="password" id="reset-confirm-password" name="confirmPassword" maxLength={1024} autoComplete="new-password" required />
                </div>
                {humanCheck.widget}
                <div className="row">
                  <button className="btn primary" type="submit" disabled={isPending}>Set new password</button>
                  <button className="btn" type="button" disabled={isPending} onClick={sendCode}>Send a new code</button>
                </div>
                <ErrorBanner sentence={shown?.sentence} error={localProblem ? null : serverError} />
              </form>
            )}

        <p className="foot">
          Remembered it?
          {" "}
          <Link to="/login">Sign in</Link>
        </p>
      </section>
    </div>
  );
}
