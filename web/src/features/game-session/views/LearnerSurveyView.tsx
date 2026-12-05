import type { FormEvent } from "react";
import type { PublicSessionState } from "../../../api/sessions-api.ts";
import type { LikertRating } from "../../../domain/feedback-survey.ts";
import { useRef, useState } from "react";
import { isSeatRefused } from "../../../domain/chain-path.ts";
import {
  allStatementsRated,
  commentsTooLong,
  commentWordCount,
  isCommentsTooLongError,
  isSurveyAlreadySubmitted,
  MAX_SURVEY_COMMENT_WORDS,
  remainingHint,
  remainingStatements,
  SURVEY_SCALE,
  surveyItems,
  surveyRefusalSentence,
  surveySubmission,
} from "../../../domain/feedback-survey.ts";
import { usePinnedPack } from "../../packs/pack-hooks.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useSubmitSurvey } from "../session-hooks.ts";

interface LearnerSurveyViewProps {
  state: PublicSessionState;
  participantId: string | null;
}

// feedback-survey for a learner seat: rates every statement of the pinned pack's perception survey on the
// paper's 1–5 scale, with optional comments counted against 1,000 words. After a 201, a reload with
// `surveySubmitted: true`, or a 409 SURVEY_ALREADY_SUBMITTED, shows the thanks card instead of the form.
export function LearnerSurveyView({ state, participantId }: LearnerSurveyViewProps) {
  const [ratings, setRatings] = useState<Record<string, LikertRating>>({});
  const [comments, setComments] = useState("");
  const commentsRef = useRef<HTMLTextAreaElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const pack = usePinnedPack(state.packId, state.packVersion);
  const submit = useSubmitSurvey(state.sessionId);

  const me = state.participants.find(p => p.participantId === participantId) ?? null;
  const alreadySubmitted = me?.surveySubmitted === true
    || submit.isSuccess
    || (submit.error !== null && isSurveyAlreadySubmitted(submit.error));

  if (alreadySubmitted) {
    return (
      <section className="panel">
        <h2>Feedback survey</h2>
        <p className="toast ok" role="status">Thanks, your answers are in.</p>
      </section>
    );
  }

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

  const items = surveyItems(pack.data);
  if (items.length === 0) {
    return (
      <section className="panel">
        <h2>Feedback survey</h2>
        <p className="note">This game has no feedback survey.</p>
      </section>
    );
  }

  const remaining = remainingStatements(items, ratings);
  const ready = allStatementsRated(items, ratings);
  const words = commentWordCount(comments);
  const overLimit = commentsTooLong(comments);
  const refusal = submit.error && !isSurveyAlreadySubmitted(submit.error)
    ? submit.error
    : null;

  function send(event: FormEvent) {
    event.preventDefault();
    if (!ready || submit.isPending)
      return;
    submit.mutate(surveySubmission(items, ratings, comments), {
      onError: (error) => {
        if (isSeatRefused(error) || isSurveyAlreadySubmitted(error))
          return;
        if (isCommentsTooLongError(error))
          commentsRef.current?.focus();
        else
          bannerRef.current?.focus();
      },
    });
  }

  return (
    <section className="panel">
      <h2>Feedback survey</h2>
      <p className="note">Your teacher sees only who has answered, not your answers.</p>
      <form className="survey-form" onSubmit={send}>
        {items.map(item => (
          <fieldset key={item.id} className="survey-item">
            <legend>{item.prompt}</legend>
            <div className="survey-scale">
              {SURVEY_SCALE.map(choice => (
                <label key={choice.value} className="survey-choice">
                  <input
                    type="radio"
                    name={`survey-${item.id}`}
                    value={choice.value}
                    checked={ratings[item.id] === choice.value}
                    onChange={() => {
                      if (!submit.isPending)
                        setRatings(prev => ({ ...prev, [item.id]: choice.value }));
                    }}
                  />
                  <span>{choice.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="field">
          <div className="row between">
            <label htmlFor="survey-comments">Comments (optional)</label>
            <span
              id="survey-comments-count"
              className={overLimit ? "err" : "note"}
              aria-live="polite"
            >
              {`${words.toLocaleString("en-US")} / ${MAX_SURVEY_COMMENT_WORDS.toLocaleString("en-US")} words`}
            </span>
          </div>
          <textarea
            id="survey-comments"
            ref={commentsRef}
            aria-describedby="survey-comments-count"
            value={comments}
            readOnly={submit.isPending}
            onChange={e => setComments(e.target.value)}
          />
        </div>
        <div className="row">
          <button type="submit" className="btn primary" disabled={!ready || submit.isPending}>
            Send my answers
          </button>
          <p className="note" aria-live="polite">
            {remainingHint(remaining)}
          </p>
        </div>
        <ErrorBanner
          alert
          ref={bannerRef}
          error={refusal}
          sentence={refusal && surveyRefusalSentence(refusal)}
        />
      </form>
    </section>
  );
}
