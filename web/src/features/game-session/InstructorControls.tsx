import type { PublicSessionState } from "../../api/sessions-api.ts";
import type { PhaseScreen } from "../../domain/session-phase.ts";
import { Link } from "react-router";
import { uncheckedCount } from "../../domain/adjudication.ts";
import { ALREADY_MOVED_ON, nextAction, offersExtend, phaseActionRefusal } from "../../domain/phase-actions.ts";
import { nextPhaseLabel } from "../../domain/session-phase.ts";
import { ConfirmButton } from "../shared/ConfirmButton.tsx";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { PhaseTimer } from "./PhaseTimer.tsx";
import { useAdvanceIntoSurvey, useAdvancePhase, useEndGame, useExtendPhase, useRoundChains } from "./session-hooks.ts";

interface InstructorControlsProps {
  screen: PhaseScreen;
  state: PublicSessionState;
}

// "N chains still to check" beside Next phase in peer adjudication, from the round's polled chain list (the
// same query the review panel reads). It is a polite live region and never blocks Next: chains left To check
// stay pending-review for good.
function UncheckedNote({ sessionId, roundNumber }: { sessionId: string; roundNumber: number }) {
  const chains = useRoundChains(sessionId, roundNumber).data?.chains ?? [];
  const n = uncheckedCount(chains);
  return (
    <span className="note" aria-live="polite">
      {n > 0 && `${n} ${n === 1
        ? "chain"
        : "chains"} still to check`}
    </span>
  );
}

// The instructor's control bar on the game screen: the phase timer, the next-phase button (named by
// where it leads; at Round 2's end and in Post-test it follows the Setup survey choice, and without the
// survey it ends the game with no confirm, since the game is genuinely over), "+1 min" while the phase has a deadline, and "End game" with an in-page confirm. Every
// control is disabled while any action is in flight, and the banner shows the latest action's refusal.
// Once the game has ended, the bar gives way to "Start a new game" (the solo player's "Practise again", back
// to Solo Practice on /login). What shows comes only from
// `phaseScreen` and the phase timer rules.
export function InstructorControls({ screen, state }: InstructorControlsProps) {
  const advance = useAdvancePhase(state.sessionId);
  const advanceIntoSurvey = useAdvanceIntoSurvey(state.sessionId);
  const extend = useExtendPhase(state.sessionId);
  const end = useEndGame(state.sessionId);
  const actions = [
    advance,
    advanceIntoSurvey,
    extend,
    end,
  ];
  // Only the solo player holds the controls of a Solo Practice game.
  const role = state.mode === "solo"
    ? "solo"
    : "instructor";
  const label = nextPhaseLabel(state.currentPhase, state.includeSurvey, role);
  const next = {
    "advance": advance,
    "advance-twice": advanceIntoSurvey,
    "end": end,
  }[nextAction(state.currentPhase, state.includeSurvey, role)];

  if (screen.canStartNewGame) {
    return (
      <div>
        {role === "solo"
          ? <Link className="btn primary" to="/login">Practise again</Link>
          : <Link className="btn primary" to="/setup">Start a new game</Link>}
      </div>
    );
  }
  if (!screen.canAdvance && !screen.canEnd)
    return null;

  // Pressing one action clears the others' refusals, so the banner speaks of the latest only.
  function run(action: typeof advance) {
    actions.filter(other => other !== action).forEach(other => other.reset());
    action.mutate();
  }

  const busy = actions.some(action => action.isPending);
  const error = actions.find(action => action.error)?.error ?? null;
  const refusal = error && phaseActionRefusal(error);
  return (
    <section className="bar" aria-label="Game controls">
      {screen.showsTimer && <PhaseTimer timing={state} />}
      {offersExtend(screen, state) && (
        <button className="btn" type="button" disabled={busy} onClick={() => run(extend)}>+1 min</button>
      )}
      {screen.view === "adjudication" && state.activeRoundNumber && (
        <UncheckedNote sessionId={state.sessionId} roundNumber={state.activeRoundNumber} />
      )}
      {screen.canAdvance && label && (
        <button className="btn primary" type="button" disabled={busy} onClick={() => run(next)}>
          {label}
        </button>
      )}
      {screen.canEnd && (
        <ConfirmButton
          label="End game"
          question={role === "solo"
            ? "End your practice game?"
            : "End the game for everyone?"}
          confirmLabel={role === "solo"
            ? "Yes, end it"
            : "Yes, end the game"}
          disabled={busy}
          onConfirm={() => run(end)}
        />
      )}
      <ErrorBanner
        alert
        error={error}
        sentence={refusal === "moved-on"
          ? ALREADY_MOVED_ON
          : null}
      />
    </section>
  );
}
