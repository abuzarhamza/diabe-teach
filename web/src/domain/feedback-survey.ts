// Feedback survey rules for learners answering the pinned pack's perception survey: the paper's 1–5 Likert
// scale as named constants, completion checks, the submit body, comment word counting (matching the server's
// `word-count` package at 1,000 words) and the refusal sentences.

import type { ChainRefusal } from "./chain-path.ts";
import wordCount from "word-count";
import { CHAIN_NETWORK_ERROR_SENTENCE } from "./chain-path.ts";

// The five Likert ratings sent over the wire (papers/supplementary_material_1.docx, Appendix 2).
export const LIKERT_HIGHLY_DISAGREE = 1;
export const LIKERT_DISAGREE = 2;
export const LIKERT_NEUTRAL = 3;
export const LIKERT_AGREE = 4;
export const LIKERT_HIGHLY_AGREE = 5;

export type LikertRating
  = | typeof LIKERT_HIGHLY_DISAGREE
    | typeof LIKERT_DISAGREE
    | typeof LIKERT_NEUTRAL
    | typeof LIKERT_AGREE
    | typeof LIKERT_HIGHLY_AGREE;

export interface SurveyChoice {
  readonly value: LikertRating;
  readonly label: string;
}

export const SURVEY_SCALE: readonly SurveyChoice[] = [
  { value: LIKERT_HIGHLY_DISAGREE, label: "Highly disagree" },
  { value: LIKERT_DISAGREE, label: "Disagree" },
  { value: LIKERT_NEUTRAL, label: "Neutral" },
  { value: LIKERT_AGREE, label: "Agree" },
  { value: LIKERT_HIGHLY_AGREE, label: "Highly agree" },
];

export interface SurveyItemLike {
  id: string;
  prompt: string;
}

export type SurveyRatings = Readonly<Record<string, LikertRating>>;

// How many statements in `items` still have no rating.
export function remainingStatements(items: readonly SurveyItemLike[], ratings: SurveyRatings): number {
  return items.filter(item => ratings[item.id] === undefined).length;
}

// Ready to send only once the pack has at least one statement and every statement is rated.
export function allStatementsRated(items: readonly SurveyItemLike[], ratings: SurveyRatings): boolean {
  return items.length > 0 && remainingStatements(items, ratings) === 0;
}

// Polite progress hint beside "Send my answers": empty once every statement is rated.
export function remainingHint(remaining: number): string {
  if (remaining <= 0)
    return "";
  return `${remaining} ${remaining === 1
    ? "statement"
    : "statements"} left`;
}

// docs/api/openapi.yaml SubmitSurveyRequest. `comments` is trimmed and left out when blank.
export interface SurveySubmission {
  responses: Record<string, LikertRating>;
  comments?: string;
}

export function surveySubmission(
  items: readonly SurveyItemLike[],
  ratings: SurveyRatings,
  comments: string,
): SurveySubmission {
  const responses: Record<string, LikertRating> = {};
  for (const item of items) {
    const rating = ratings[item.id];
    if (rating !== undefined)
      responses[item.id] = rating;
  }
  const trimmed = comments.trim();
  return trimmed === ""
    ? { responses }
    : { responses, comments: trimmed };
}

// The server's comment limit (SubmitPerceptionSurveyUseCase), counted with the same `word-count` package.
export const MAX_SURVEY_COMMENT_WORDS = 1000;

export function commentWordCount(text: string): number {
  return wordCount(text);
}

export function commentsTooLong(text: string): boolean {
  return commentWordCount(text) > MAX_SURVEY_COMMENT_WORDS;
}

// The survey statements from a Curriculum Pack (or empty when the pack has no survey).
export function surveyItems(
  pack: { perceptionSurvey?: { items: readonly SurveyItemLike[] } | null } | null | undefined,
): readonly SurveyItemLike[] {
  return pack?.perceptionSurvey?.items ?? [];
}

export const SURVEY_BAD_REQUEST_SENTENCE = "We couldn't send that. Try again.";

const SURVEY_REFUSAL_SENTENCES: Record<string, string> = {
  PHASE_CLOSED_FOR_SUBMISSIONS: "The survey has closed.",
  PARTICIPANT_HAS_LEFT: "You've left this game.",
  SURVEY_COMMENTS_TOO_LONG: "Keep comments to 1,000 words or fewer.",
  CONCURRENT_UPDATE_CONFLICT: "Try again.",
  NETWORK_ERROR: CHAIN_NETWORK_ERROR_SENTENCE,
};

// A refused survey submit in learner words. A 409 SURVEY_ALREADY_SUBMITTED is treated as success (never
// shown as an error); a 403 FORBIDDEN_ROLE shows the Session Shell's no-seat screen (isSeatRefused).
export function surveyRefusalSentence(error: ChainRefusal): string {
  const known = SURVEY_REFUSAL_SENTENCES[error.code];
  if (known)
    return known;
  if (error.status === 400)
    return SURVEY_BAD_REQUEST_SENTENCE;
  return error.message;
}

export function isSurveyAlreadySubmitted(error: ChainRefusal): boolean {
  return error.status === 409 && error.code === "SURVEY_ALREADY_SUBMITTED";
}

export function isCommentsTooLongError(error: ChainRefusal): boolean {
  return error.status === 422 && error.code === "SURVEY_COMMENTS_TOO_LONG";
}

export interface SurveyRosterLearner {
  participantId: string;
  displayName: string;
  // null while the learner is still in the session.
  leftAt: string | null;
  surveySubmitted: boolean;
}

export interface SurveyAnsweredCount {
  answered: number;
  total: number;
}

export interface SurveyRosterEntry {
  participantId: string;
  // The display name, with " (left)" for a learner who left.
  name: string;
  left: boolean;
  answered: boolean;
}

// Counts learners still in the game (`leftAt === null`) and how many have submitted the feedback survey.
export function surveyAnsweredCount(participants: readonly SurveyRosterLearner[]): SurveyAnsweredCount {
  const active = participants.filter(p => p.leftAt === null);
  return {
    answered: active.filter(p => p.surveySubmitted).length,
    total: active.length,
  };
}

export function surveyAnsweredSentence({ answered, total }: SurveyAnsweredCount): string {
  return `${answered} of ${total} learners have answered.`;
}

// The teacher's roster during the feedback survey: every learner in state order, marked "(left)" if they
// left and ticked once `surveySubmitted` is true.
export function surveyRoster(participants: readonly SurveyRosterLearner[]): SurveyRosterEntry[] {
  return participants.map(p => ({
    participantId: p.participantId,
    name: p.leftAt === null
      ? p.displayName
      : `${p.displayName} (left)`,
    left: p.leftAt !== null,
    answered: p.surveySubmitted,
  }));
}
