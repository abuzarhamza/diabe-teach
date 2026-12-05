import type { PublicSessionState } from "../../../api/sessions-api.ts";
import {
  surveyAnsweredCount,
  surveyAnsweredSentence,
  surveyItems,
  surveyRoster,
} from "../../../domain/feedback-survey.ts";
import { usePinnedPack } from "../../packs/pack-hooks.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";

interface TeacherSurveyViewProps {
  state: PublicSessionState;
}

// feedback-survey for an instructor seat: shows how many active learners have submitted the feedback
// survey ("N of M learners have answered." in a polite live region) and the roster with a tick beside
// each learner who has answered and "(left)" for departed learners. Ratings and comments are never shown.
// When the pinned Pack Version has no survey items, shows the no-survey notice instead.
export function TeacherSurveyView({ state }: TeacherSurveyViewProps) {
  const pack = usePinnedPack(state.packId, state.packVersion);

  if (!pack.data) {
    return (
      <section className="panel">
        <h2>Feedback survey</h2>
        {pack.error
          ? <ErrorBanner error={pack.error} sentence="The survey couldn't be read. Retrying…" />
          : <p className="note" role="status">Loading the feedback survey…</p>}
      </section>
    );
  }

  if (surveyItems(pack.data).length === 0) {
    return (
      <section className="panel">
        <h2>Feedback survey</h2>
        <p className="note">This game has no feedback survey.</p>
      </section>
    );
  }

  const count = surveyAnsweredCount(state.participants);
  const roster = surveyRoster(state.participants);

  return (
    <section className="panel">
      <h2>Feedback survey</h2>
      <p className="count" aria-live="polite">
        {surveyAnsweredSentence(count)}
      </p>
      {roster.length > 0
        ? (
            <ul className="roster" aria-label="Learners">
              {roster.map(entry => (
                <li
                  key={entry.participantId}
                  className={entry.left
                    ? "left"
                    : undefined}
                >
                  {entry.name}
                  {entry.answered && (
                    <>
                      <b className="survey-tick" aria-hidden="true">✓</b>
                      <span className="visually-hidden"> answered</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )
        : <p className="empty">{`No one has joined yet. Share room code ${state.roomCode}.`}</p>}
      <p className="note">Individual ratings and comments are never shown here.</p>
    </section>
  );
}
