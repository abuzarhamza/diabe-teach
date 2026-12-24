import type { FormEvent, MouseEvent } from "react";
import type { LoginErrorView, LoginField } from "../../domain/login-errors.ts";
import type { Credentials } from "./account-hooks.ts";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { clearAccount } from "../../api/account-token-store.ts";
import { takeLoginReason } from "../../api/login-reason-store.ts";
import { loginErrorView, MIN_PASSWORD_LENGTH, signInCredentialsProblem, signUpCredentialsProblem } from "../../domain/login-errors.ts";
import { JoinSessionForm } from "../game-session/JoinSessionForm.tsx";
import { SoloPracticeForm } from "../game-session/SoloPracticeForm.tsx";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { useHumanCheck } from "../shared/human-check.tsx";
import { useCreateAccount, useSignIn } from "./account-hooks.ts";
import { useSignedInAccount } from "./use-signed-in-account.ts";

function credentialsFrom(form: HTMLFormElement): Credentials {
  const data = new FormData(form);
  return {
    email: String(data.get("email") ?? ""),
    password: String(data.get("password") ?? ""),
  };
}

// Teacher login (claudPoc/concept-chain/login.html): sign in to an Instructor Account (then Game Setup),
// or create one: Create account emails a code and opens "Enter your code" (/verify-email) with the email,
// or, when the site runs with email verification off, signs the teacher in and opens Game Setup.
// A teacher who is already signed in sees the signed-in panel instead of the form.
// Below it, the learner's Quick Join (room code and name), which needs no account.
export function LoginPage() {
  const navigate = useNavigate();
  const account = useSignedInAccount();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const focusEmailOnShowRef = useRef(false);
  // A refusal found before anything is sent (pre-checks); server refusals come from the mutations.
  const [localProblem, setLocalProblem] = useState<LoginErrorView | null>(null);
  // Why a teacher screen sent the teacher here, taken once when the screen opens (gone after a reload).
  const [sentHereReason] = useState(takeLoginReason);
  // The bot check (teacher-bot-check-web): off without VITE_TURNSTILE_SITE_KEY.
  const humanCheck = useHumanCheck();

  function focusField(field: LoginField | null) {
    if (field === "email")
      emailRef.current?.focus();
    else if (field === "password")
      passwordRef.current?.focus();
  }

  const signIn = useSignIn({
    onSuccess: () => navigate("/setup"),
    onError: error => focusField(loginErrorView(error).focusField),
  });

  const signUp = useCreateAccount({
    onSuccess: (result, { email }) => {
      if (result.kind === "signed-in") {
        navigate("/setup");
        return;
      }
      navigate("/verify-email", {
        state: {
          email: email.trim(),
        },
      });
    },
    onError: error => focusField(loginErrorView(error).focusField),
  });

  // Derived during render: only one mutation holds an error at a time (each send resets the other).
  const isPending = signIn.isPending || signUp.isPending;
  const serverError = signIn.error ?? signUp.error;
  const shown = localProblem ?? (serverError
    ? loginErrorView(serverError)
    : null);

  // Runs the pre-check and the bot check, then sends with `send` (one mutation) after clearing every
  // earlier refusal. The bot-check token works once, so the widget is asked for a new one after each send.
  function attempt(credentials: Credentials, fieldProblem: LoginErrorView | null, send: { mutate: (credentials: Credentials) => void }) {
    const problem = fieldProblem ?? (humanCheck.problem
      ? { sentence: humanCheck.problem, focusField: null }
      : null);
    setLocalProblem(problem);
    signIn.reset();
    signUp.reset();
    if (problem) {
      focusField(problem.focusField);
      return;
    }
    send.mutate({ ...credentials, humanCheckToken: humanCheck.token });
    humanCheck.reset();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const credentials = credentialsFrom(event.currentTarget);
    attempt(credentials, signInCredentialsProblem(credentials.email, credentials.password), signIn);
  }

  function handleCreateAccount(event: MouseEvent<HTMLButtonElement>) {
    const form = event.currentTarget.form;
    if (!form)
      return;
    const credentials = credentialsFrom(form);
    attempt(credentials, signUpCredentialsProblem(credentials.email, credentials.password), signUp);
  }

  // "Forgot your password?" opens /reset-password with the email typed so far (read at click time).
  function carryEmail(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    navigate("/reset-password", {
      state: { email: emailRef.current?.value.trim() ?? "" },
    });
  }

  function handleSignOut() {
    // The Email field does not exist until the form renders, so its ref callback takes the cursor then.
    focusEmailOnShowRef.current = true;
    clearAccount();
  }

  function attachEmail(input: HTMLInputElement | null) {
    emailRef.current = input;
    if (input && focusEmailOnShowRef.current) {
      focusEmailOnShowRef.current = false;
      input.focus();
    }
  }

  return (
    <div className="wrap">
      <section className="panel login">
        <div className="brand">
          <h1>
            Concept
            {" "}
            <span>Chain</span>
          </h1>
          <p>Teacher login</p>
        </div>

        {sentHereReason && <p className="toast warn" role="alert">{sentHereReason}</p>}

        {account
          ? (
              <div className="col">
                <p>
                  Signed in as
                  {" "}
                  <b>{account.email}</b>
                </p>
                <div className="row">
                  <Link className="btn primary" to="/setup">Continue to Game setup →</Link>
                  <button className="btn sm" type="button" onClick={handleSignOut}>Sign out</button>
                </div>
              </div>
            )
          : (
              <form className="col" aria-label="Teacher sign in" noValidate onSubmit={handleSubmit}>
                <div className="field">
                  <label htmlFor="email">Email</label>
                  <input ref={attachEmail} type="email" id="email" name="email" maxLength={254} autoComplete="username" required placeholder="name@school.org" />
                </div>
                <div className="field">
                  <label htmlFor="password">Password</label>
                  <input ref={passwordRef} type="password" id="password" name="password" maxLength={1024} autoComplete="current-password" required aria-describedby="password-hint" />
                  <span className="note" id="password-hint">{`At least ${MIN_PASSWORD_LENGTH} characters.`}</span>
                </div>
                {humanCheck.widget}
                <div className="row">
                  <button className="btn primary" type="submit" disabled={isPending}>Sign in</button>
                  <button className="btn" type="button" disabled={isPending} onClick={handleCreateAccount}>Create account</button>
                </div>
                <ErrorBanner sentence={shown?.sentence} error={localProblem ? null : serverError} />
                <p className="foot">
                  <Link to="/reset-password" onClick={carryEmail}>Forgot your password?</Link>
                  {" · "}
                  <Link to="/verify-email">Already have a code? Enter it</Link>
                </p>
              </form>
            )}

        <p className="foot">Learners don't sign in: they join with the room code below.</p>
      </section>

      <section className="panel login">
        <div className="brand">
          <p>Join your class game</p>
        </div>
        <JoinSessionForm />
      </section>

      <section className="panel login">
        <div className="brand">
          <p>Solo Practice</p>
        </div>
        <SoloPracticeForm />
      </section>
    </div>
  );
}
