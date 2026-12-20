import type { FormEvent } from "react";
import type { SignUpCodeErrorView, SignUpCodeField } from "../../domain/sign-up-code.ts";
import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  normaliseSignUpCode,
  resendProblem,
  resendSentence,
  SIGN_UP_NOT_FOUND_SENTENCE,
  signUpCodeErrorView,
  verifyProblem,
} from "../../domain/sign-up-code.ts";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { useHumanCheck } from "../shared/human-check.tsx";
import { useResendSignUpCode, useVerifySignUp } from "./account-hooks.ts";

// The email Create account carried here in the navigation state, or "" when the screen was opened directly.
function emailFromState(state: unknown): string {
  if (state && typeof state === "object" && "email" in state && typeof state.email === "string")
    return state.email;
  return "";
}

// "Enter your code" (sign-up-code-screen spec; ADR-0011): the teacher types the 8-character code emailed by
// Create account. The right code creates the Instructor Account, stores its Account Token and opens Game Setup.
// The Email field stays on the screen, so a reload, another device or a return within 30 days still works.
export function VerifyEmailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [knownEmail] = useState(() => emailFromState(location.state));
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const focusedOnOpenRef = useRef(false);
  // A refusal found before anything is sent; server refusals come from the mutations.
  const [localProblem, setLocalProblem] = useState<SignUpCodeErrorView | null>(null);
  // The bot check guards Send the code again only (it sends an email); the code itself needs none.
  const humanCheck = useHumanCheck();

  function focusField(field: SignUpCodeField | null) {
    if (field === "email")
      emailRef.current?.focus();
    else if (field === "code")
      codeRef.current?.focus();
  }

  const verify = useVerifySignUp({
    onSuccess: () => navigate("/setup"),
    onError: error => focusField(signUpCodeErrorView(error).focusField),
  });
  const resend = useResendSignUpCode({
    onError: error => focusField(signUpCodeErrorView(error).focusField),
  });

  // Derived during render: each send resets the other mutation, so at most one holds a result.
  const isPending = verify.isPending || resend.isPending;
  const serverError = verify.error ?? resend.error;
  const shown = localProblem ?? (serverError
    ? signUpCodeErrorView(serverError)
    : null);
  const signUpEnded = shown?.sentence === SIGN_UP_NOT_FOUND_SENTENCE;

  function emailValue(): string {
    return emailRef.current?.value ?? "";
  }

  // Runs the pre-check, clears every earlier answer, then sends with `send` when nothing is wrong.
  function attempt(problem: SignUpCodeErrorView | null, send: () => void) {
    setLocalProblem(problem);
    verify.reset();
    resend.reset();
    if (problem) {
      focusField(problem.focusField);
      return;
    }
    send();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = emailValue();
    const code = codeRef.current?.value ?? "";
    attempt(verifyProblem(email, code), () => verify.mutate({
      email,
      code: normaliseSignUpCode(code),
    }));
  }

  function handleResend() {
    const email = emailValue();
    const problem = resendProblem(email) ?? (humanCheck.problem
      ? { sentence: humanCheck.problem, focusField: null }
      : null);
    attempt(problem, () => {
      resend.mutate({ email, humanCheckToken: humanCheck.token });
      // A token works once: ask the widget for a new one for the next send.
      humanCheck.reset();
    });
  }

  // The cursor starts in Code when the email is known, otherwise in Email (once, when the form first renders).
  function attachEmail(input: HTMLInputElement | null) {
    emailRef.current = input;
    if (input && !knownEmail && !focusedOnOpenRef.current) {
      focusedOnOpenRef.current = true;
      input.focus();
    }
  }

  function attachCode(input: HTMLInputElement | null) {
    codeRef.current = input;
    if (input && knownEmail && !focusedOnOpenRef.current) {
      focusedOnOpenRef.current = true;
      input.focus();
    }
  }

  return (
    <div className="wrap">
      <section className="panel login">
        <div className="brand">
          <h1>Enter your code</h1>
          <p>
            {knownEmail
              ? (
                  <>
                    We emailed an 8-character code to
                    {" "}
                    <b>{knownEmail}</b>
                    . It works for 30 days.
                  </>
                )
              : "Type the email you signed up with and the 8-character code we emailed you. It works for 30 days."}
          </p>
        </div>

        <form className="col" aria-label="Enter your code" noValidate onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="verify-email">Email</label>
            <input ref={attachEmail} type="email" id="verify-email" name="email" maxLength={254} autoComplete="username" required defaultValue={knownEmail} placeholder="name@school.org" />
          </div>
          <div className="field">
            <label htmlFor="verify-code">Code</label>
            <input
              ref={attachCode}
              type="text"
              id="verify-code"
              name="code"
              maxLength={12}
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              required
              placeholder="K7PM4RX9"
              aria-describedby="verify-code-hint"
            />
            <span className="note" id="verify-code-hint">8 letters and numbers. Check your spam folder if it has not arrived.</span>
          </div>
          {humanCheck.widget}
          <div className="row">
            <button className="btn primary" type="submit" disabled={isPending}>Create my account</button>
            <button className="btn" type="button" disabled={isPending} onClick={handleResend}>Send the code again</button>
          </div>
          {resend.isSuccess && <p className="toast ok" role="status">{resendSentence()}</p>}
          <ErrorBanner sentence={shown?.sentence} error={localProblem ? null : serverError} />
          {signUpEnded && <p className="foot"><Link to="/login">Back to Create account</Link></p>}
        </form>

        <p className="foot">
          Already have an account?
          {" "}
          <Link to="/login">Sign in</Link>
        </p>
      </section>
    </div>
  );
}
