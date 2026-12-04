import { ConfirmButton } from "../shared/ConfirmButton.tsx";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { useLeaveGame } from "./session-hooks.ts";

interface LearnerControlsProps {
  sessionId: string;
}

export const LEAVE_FAILED = "You couldn't leave the game. Please try again.";

// The learner's "Leave game", with the same in-page confirm as the instructor's End game. Shown while
// `phaseScreen(...).canLeave` holds (a learner, before the game has ended). It is disabled while the leave
// is in flight; a refusal keeps the learner in the game and says so in plain words.
export function LearnerControls({ sessionId }: LearnerControlsProps) {
  const leave = useLeaveGame(sessionId);
  return (
    <section className="bar" aria-label="Learner controls">
      <ConfirmButton
        label="Leave game"
        question="Leave this game?"
        confirmLabel="Yes, leave the game"
        disabled={leave.isPending}
        onConfirm={() => leave.mutate()}
      />
      <ErrorBanner alert error={leave.error} sentence={leave.error ? LEAVE_FAILED : null} />
    </section>
  );
}
