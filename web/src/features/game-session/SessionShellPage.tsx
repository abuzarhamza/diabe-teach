import type { SessionSeat } from "../../api/session-seat-store.ts";
import type { PublicSessionState } from "../../api/sessions-api.ts";
import type { PhaseScreen } from "../../domain/session-phase.ts";
import { Link, useParams } from "react-router";
import { PHASE_STEP_COUNT, phaseScreen, roundViewKey } from "../../domain/session-phase.ts";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { InstructorControls } from "./InstructorControls.tsx";
import { LearnerControls } from "./LearnerControls.tsx";
import { PhaseTimer } from "./PhaseTimer.tsx";
import { useSessionState } from "./session-hooks.ts";
import { useSessionSeat } from "./use-session-seat.ts";
import { ChainMappingView } from "./views/ChainMappingView.tsx";
import { ComingSoonView } from "./views/ComingSoonView.tsx";
import { LearnerResultsView } from "./views/LearnerResultsView.tsx";
import { LearnerSurveyView } from "./views/LearnerSurveyView.tsx";
import { LobbyView } from "./views/LobbyView.tsx";
import { OrientationView } from "./views/OrientationView.tsx";
import { PeerReviewView } from "./views/PeerReviewView.tsx";
import { PostTestView } from "./views/PostTestView.tsx";
import { RoundSummaryView } from "./views/RoundSummaryView.tsx";
import { SoloReviewView } from "./views/SoloReviewView.tsx";
import { SoloSkippedView } from "./views/SoloSkippedView.tsx";
import { SoloStartView } from "./views/SoloStartView.tsx";
import { TeacherMappingView } from "./views/TeacherMappingView.tsx";
import { TeacherResultsView } from "./views/TeacherResultsView.tsx";
import { TeacherSurveyView } from "./views/TeacherSurveyView.tsx";

interface PhaseViewProps {
  screen: PhaseScreen;
  state: PublicSessionState;
  seat: SessionSeat;
}

interface SoloPhaseViewProps {
  screen: PhaseScreen;
  state: PublicSessionState;
  participantId: string;
}

// The Solo Practice player's views: the start screen, the trial round, then in each round the learner's
// board, a solo review of their own chains and the learner's round summary, and at the end their own Results.
// Post-test and the feedback survey are not played solo: if the game is ever there, Next moves on.
function SoloPhaseView({ screen, state, participantId }: SoloPhaseViewProps) {
  switch (screen.view) {
    case "solo-start":
      return <SoloStartView />;
    case "orientation":
      return <OrientationView state={state} />;
    case "chain-mapping":
      return <ChainMappingView screen={screen} state={state} />;
    case "solo-review":
      return <SoloReviewView screen={screen} state={state} participantId={participantId} />;
    case "round-summary":
      return state.activeRoundNumber
        ? <RoundSummaryView state={state} roundNumber={state.activeRoundNumber} participantId={participantId} solo />
        : <ComingSoonView title={screen.title} />;
    case "assessment":
    case "survey":
      return <SoloSkippedView title={screen.title} />;
    case "results":
      return <LearnerResultsView state={state} participantId={participantId} />;
    default:
      return <ComingSoonView title={screen.title} />;
  }
}

// The view session-phase.ts picks for the phase. Views not built yet show a placeholder.
function PhaseView({ screen, state, seat }: PhaseViewProps) {
  if (seat.role === "solo")
    return <SoloPhaseView screen={screen} state={state} participantId={seat.participantId} />;
  switch (screen.view) {
    case "lobby":
      return <LobbyView state={state} seat={seat} />;
    case "orientation":
      return <OrientationView state={state} />;
    case "chain-mapping":
      return seat.role === "participant"
        ? <ChainMappingView screen={screen} state={state} />
        : <TeacherMappingView screen={screen} state={state} />;
    case "adjudication":
      return seat.role === "participant"
        ? <PeerReviewView screen={screen} state={state} participantId={seat.participantId} />
        : <TeacherMappingView screen={screen} state={state} />;
    case "round-summary":
      return state.activeRoundNumber
        ? <RoundSummaryView state={state} roundNumber={state.activeRoundNumber} participantId={seat.participantId} />
        : <ComingSoonView title={screen.title} />;
    case "assessment":
      return <PostTestView />;
    case "survey":
      return seat.role === "participant"
        ? <LearnerSurveyView state={state} participantId={seat.participantId} />
        : <TeacherSurveyView state={state} />;
    case "results":
      return seat.role === "participant"
        ? <LearnerResultsView state={state} participantId={seat.participantId} />
        : <TeacherResultsView state={state} />;
    default:
      return <ComingSoonView title={screen.title} />;
  }
}

function NotJoined() {
  return (
    <div className="wrap">
      <section className="panel login">
        <h2>You haven't joined this game</h2>
        <p className="note">This browser tab holds no seat for this Game Session.</p>
        <Link className="btn primary" to="/login">Join with a room code</Link>
      </section>
    </div>
  );
}

// /sessions/:sessionId: the single owner of the Game Session state. It polls the state every 2 seconds
// with this tab's seat (useSessionState) and renders the view for `state.currentPhase`, keyed by phase and
// round so each new phase or round starts its view afresh (no useEffect).
export function SessionShellPage() {
  const { sessionId = "" } = useParams();
  const seat = useSessionSeat(sessionId);
  const session = useSessionState(sessionId);

  if (!seat)
    return <NotJoined />;

  const state = session.data;
  if (!state) {
    return (
      <div className="wrap">
        {session.error
          ? <ErrorBanner error={session.error} />
          : <p className="note" role="status">Loading the game…</p>}
      </div>
    );
  }

  const screen = phaseScreen(state.currentPhase, seat.role);
  // The instructor's timer sits in the control bar; everyone else's sits in the header.
  const hasControlBar = screen.canAdvance || screen.canEnd;
  return (
    <div className="wrap">
      <header className="top">
        <div className="brand">
          <h1>
            Concept
            {" "}
            <span>Chain</span>
          </h1>
        </div>
        <div className="timer">
          <span className="phase-pill" title={`Step ${screen.step} of ${PHASE_STEP_COUNT}`}>{screen.title}</span>
          {!hasControlBar && screen.showsTimer && <PhaseTimer timing={state} />}
        </div>
      </header>
      {(hasControlBar || screen.canStartNewGame) && <InstructorControls screen={screen} state={state} />}
      {screen.canLeave && <LearnerControls sessionId={state.sessionId} />}
      {/* A failed poll keeps the last state on screen and says why; the next poll may succeed. */}
      {session.error && <ErrorBanner error={session.error} />}
      <PhaseView key={roundViewKey(state.currentPhase, state.activeRoundNumber ?? null)} screen={screen} state={state} seat={seat} />
    </div>
  );
}
