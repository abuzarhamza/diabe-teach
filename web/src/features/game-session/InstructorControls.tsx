import type { PublicSessionState } from "../../api/sessions-api.ts";
import type { PhaseScreen } from "../../domain/session-phase.ts";
import { Link } from "react-router";
import { ALREADY_MOVED_ON, phaseActionRefusal } from "../../domain/phase-actions.ts";
import { nextPhaseLabel } from "../../domain/session-phase.ts";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { PhaseTimer } from "./PhaseTimer.tsx";
import { useAdvancePhase } from "./session-hooks.ts";

interface InstructorControlsProps {
  screen: PhaseScreen;
  state: PublicSessionState;
}

// The instructor's control bar on the game screen: the phase timer and the next-phase button, named by
// where it leads. Every control is disabled while an action is in flight. Once the game has ended, the
// bar gives way to "Start a new game". What shows comes only from `phaseScreen`.
export function InstructorControls({ screen, state }: InstructorControlsProps) {
  const advance = useAdvancePhase(state.sessionId);
  const label = nextPhaseLabel(state.currentPhase);

  if (screen.canStartNewGame) {
    return (
      <div>
        <Link className="btn primary" to="/setup">Start a new game</Link>
      </div>
    );
  }
  if (!screen.canAdvance)
    return null;

  const busy = advance.isPending;
  const refusal = advance.error && phaseActionRefusal(advance.error);
  return (
    <section className="bar" aria-label="Game controls">
      <PhaseTimer timing={state} />
      {label && (
        <button className="btn primary" type="button" disabled={busy} onClick={() => advance.mutate()}>
          {label}
        </button>
      )}
      <ErrorBanner
        alert
        error={advance.error}
        sentence={refusal === "moved-on"
          ? ALREADY_MOVED_ON
          : null}
      />
    </section>
  );
}
