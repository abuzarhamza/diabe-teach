import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import { MAX_DISPLAY_NAME_LENGTH } from "../../domain/join-session.ts";
import { soloRefusalSentence } from "../../domain/solo-practice.ts";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { useStartSoloPractice } from "./session-hooks.ts";

// Solo Practice (react-solo spec), shown on /login: an optional name, then a game alone on the built-in
// pack, opened in its trial round. No account and no room code.
export function SoloPracticeForm() {
  const navigate = useNavigate();
  const start = useStartSoloPractice({
    onSuccess: ({ seat }) => navigate(`/sessions/${encodeURIComponent(seat.sessionId)}`),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    start.mutate(String(data.get("soloName") ?? ""));
  }

  return (
    <form className="col" aria-label="Solo Practice" noValidate onSubmit={handleSubmit}>
      <p className="note">Play a whole game on your own, at your own pace, and rule on your own chains.</p>
      <div className="field">
        <label htmlFor="solo-name">Your name</label>
        <input type="text" id="solo-name" name="soloName" maxLength={MAX_DISPLAY_NAME_LENGTH} autoComplete="nickname" placeholder="Optional" />
      </div>
      <button className="btn primary" type="submit" disabled={start.isPending}>
        {start.isPending
          ? "Starting Solo Practice…"
          : "Start Solo Practice"}
      </button>
      <ErrorBanner
        sentence={start.error && soloRefusalSentence(start.error)}
        error={start.error}
      />
    </form>
  );
}
