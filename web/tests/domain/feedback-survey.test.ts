import type { SurveyRatings } from "../../src/domain/feedback-survey.ts";
import { describe, expect, it } from "vitest";
import { CHAIN_NETWORK_ERROR_SENTENCE } from "../../src/domain/chain-path.ts";
import {
  allStatementsRated,
  commentsTooLong,
  commentWordCount,
  isCommentsTooLongError,
  isSurveyAlreadySubmitted,
  LIKERT_AGREE,
  LIKERT_DISAGREE,
  LIKERT_HIGHLY_AGREE,
  LIKERT_HIGHLY_DISAGREE,
  LIKERT_NEUTRAL,
  MAX_SURVEY_COMMENT_WORDS,
  remainingHint,
  remainingStatements,
  SURVEY_SCALE,
  surveyAnsweredCount,
  surveyAnsweredSentence,
  surveyItems,
  surveyRefusalSentence,
  surveyRoster,
  surveySubmission,
} from "../../src/domain/feedback-survey.ts";

const ITEMS = [
  { id: "s1", prompt: "First statement." },
  { id: "s2", prompt: "Second statement." },
  { id: "s3", prompt: "Third statement." },
];

describe("feedback survey scale and completion rules", () => {
  it("maps the five paper scale labels to named constants 1..5", () => {
    expect(SURVEY_SCALE).toEqual([
      { value: LIKERT_HIGHLY_DISAGREE, label: "Highly disagree" },
      { value: LIKERT_DISAGREE, label: "Disagree" },
      { value: LIKERT_NEUTRAL, label: "Neutral" },
      { value: LIKERT_AGREE, label: "Agree" },
      { value: LIKERT_HIGHLY_AGREE, label: "Highly agree" },
    ]);
    expect([
      LIKERT_HIGHLY_DISAGREE,
      LIKERT_DISAGREE,
      LIKERT_NEUTRAL,
      LIKERT_AGREE,
      LIKERT_HIGHLY_AGREE,
    ]).toEqual([1, 2, 3, 4, 5]);
  });

  it("counts unrated statements and reports all rated only once every statement has a rating", () => {
    expect(remainingStatements(ITEMS, {})).toBe(3);
    expect(allStatementsRated(ITEMS, {})).toBe(false);
    expect(remainingHint(3)).toBe("3 statements left");

    expect(remainingStatements(ITEMS, { s1: LIKERT_AGREE, s3: LIKERT_NEUTRAL })).toBe(1);
    expect(allStatementsRated(ITEMS, { s1: LIKERT_AGREE, s3: LIKERT_NEUTRAL })).toBe(false);
    expect(remainingHint(1)).toBe("1 statement left");

    const full: SurveyRatings = { s1: LIKERT_AGREE, s2: LIKERT_HIGHLY_AGREE, s3: LIKERT_NEUTRAL };
    expect(remainingStatements(ITEMS, full)).toBe(0);
    expect(allStatementsRated(ITEMS, full)).toBe(true);
    expect(remainingHint(0)).toBe("");
  });

  it("treats a survey with no statements as never ready to submit", () => {
    expect(remainingStatements([], {})).toBe(0);
    expect(allStatementsRated([], {})).toBe(false);
  });
});

describe("feedback survey request body and comment word count", () => {
  it("builds the body with every statement's rating and omits comments when blank", () => {
    const ratings: SurveyRatings = {
      s1: LIKERT_HIGHLY_DISAGREE,
      s2: LIKERT_NEUTRAL,
      s3: LIKERT_HIGHLY_AGREE,
      extra: LIKERT_AGREE,
    };

    expect(surveySubmission(ITEMS, ratings, "")).toEqual({
      responses: { s1: 1, s2: 3, s3: 5 },
    });
    expect(surveySubmission(ITEMS, ratings, "   \n\t  ")).toEqual({
      responses: { s1: 1, s2: 3, s3: 5 },
    });
  });

  it("trims non-blank comments into the request body", () => {
    const ratings: SurveyRatings = { s1: LIKERT_DISAGREE, s2: LIKERT_AGREE, s3: LIKERT_AGREE };

    expect(surveySubmission(ITEMS, ratings, "  Enjoyed working with classmates.  ")).toEqual({
      responses: { s1: 2, s2: 4, s3: 4 },
      comments: "Enjoyed working with classmates.",
    });
  });

  it("counts words with word-count at the 1,000-word limit", () => {
    expect(MAX_SURVEY_COMMENT_WORDS).toBe(1000);
    expect(commentWordCount("")).toBe(0);
    expect(commentWordCount("   ")).toBe(0);
    expect(commentWordCount("one two-three four's")).toBe(3);

    const exact = Array.from({ length: 1000 }).fill("word").join(" ");
    expect(commentWordCount(exact)).toBe(1000);
    expect(commentsTooLong(exact)).toBe(false);

    const over = `${exact} extra`;
    expect(commentWordCount(over)).toBe(1001);
    expect(commentsTooLong(over)).toBe(true);
  });

  it("extracts survey items or an empty list when perceptionSurvey is null or absent", () => {
    expect(surveyItems({
      perceptionSurvey: { items: ITEMS },
    })).toEqual(ITEMS);
    expect(surveyItems({
      perceptionSurvey: { items: [] },
    })).toEqual([]);
    expect(surveyItems({ perceptionSurvey: null })).toEqual([]);
    expect(surveyItems({})).toEqual([]);
  });
});

describe("feedback survey refusals", () => {
  it.each([
    [409, "PHASE_CLOSED_FOR_SUBMISSIONS", "The survey has closed."],
    [403, "PARTICIPANT_HAS_LEFT", "You've left this game."],
    [422, "SURVEY_COMMENTS_TOO_LONG", "Keep comments to 1,000 words or fewer."],
    [409, "CONCURRENT_UPDATE_CONFLICT", "Try again."],
    [400, "INVALID_REQUEST_BODY", "We couldn't send that. Try again."],
    [0, "NETWORK_ERROR", CHAIN_NETWORK_ERROR_SENTENCE],
  ])("maps %i %s to its learner sentence", (status, code, expected) => {
    expect(surveyRefusalSentence({
      status,
      code,
      message: "Server text.",
      details: null,
    })).toBe(expected);
  });

  it("falls back to the server message for an unlisted refusal", () => {
    expect(surveyRefusalSentence({
      status: 500,
      code: "INTERNAL_ERROR",
      message: "Unexpected failure.",
      details: null,
    }))
      .toBe("Unexpected failure.");
  });

  it("recognises 409 SURVEY_ALREADY_SUBMITTED and 422 SURVEY_COMMENTS_TOO_LONG", () => {
    expect(isSurveyAlreadySubmitted({
      status: 409,
      code: "SURVEY_ALREADY_SUBMITTED",
      message: "Already submitted.",
      details: null,
    })).toBe(true);
    expect(isSurveyAlreadySubmitted({
      status: 409,
      code: "CONCURRENT_UPDATE_CONFLICT",
      message: "Conflict.",
      details: null,
    })).toBe(false);

    expect(isCommentsTooLongError({
      status: 422,
      code: "SURVEY_COMMENTS_TOO_LONG",
      message: "Too long.",
      details: null,
    })).toBe(true);
    expect(isCommentsTooLongError({
      status: 400,
      code: "INVALID_REQUEST_BODY",
      message: "Bad.",
      details: null,
    })).toBe(false);
  });
});

describe("teacher survey progress and roster (react-survey 04)", () => {
  const asha = {
    participantId: "par_asha",
    displayName: "Asha",
    leftAt: null,
    surveySubmitted: true,
  };
  const bilal = {
    participantId: "par_bilal",
    displayName: "Bilal",
    leftAt: null,
    surveySubmitted: false,
  };
  const chenLeft = {
    participantId: "par_chen",
    displayName: "Chen",
    leftAt: "2026-12-05T10:05:00.000Z",
    surveySubmitted: false,
  };
  const daraAnsweredThenLeft = {
    participantId: "par_dara",
    displayName: "Dara",
    leftAt: "2026-12-05T10:06:00.000Z",
    surveySubmitted: true,
  };

  it("counts answered and total learners still in the game, excluding learners who left", () => {
    expect(surveyAnsweredCount([])).toEqual({ answered: 0, total: 0 });
    expect(surveyAnsweredCount([bilal])).toEqual({ answered: 0, total: 1 });
    expect(surveyAnsweredCount([asha, bilal])).toEqual({ answered: 1, total: 2 });
    expect(surveyAnsweredCount([
      asha,
      bilal,
      chenLeft,
      daraAnsweredThenLeft,
    ])).toEqual({
      answered: 1,
      total: 2,
    });
    expect(surveyAnsweredCount([chenLeft, daraAnsweredThenLeft])).toEqual({
      answered: 0,
      total: 0,
    });
  });

  it("formats the answered count sentence", () => {
    expect(surveyAnsweredSentence({ answered: 0, total: 2 })).toBe("0 of 2 learners have answered.");
    expect(surveyAnsweredSentence({ answered: 1, total: 2 })).toBe("1 of 2 learners have answered.");
    expect(surveyAnsweredSentence({ answered: 3, total: 5 })).toBe("3 of 5 learners have answered.");
    expect(surveyAnsweredSentence({ answered: 0, total: 0 })).toBe("0 of 0 learners have answered.");
  });

  it("builds the roster in state order with (left) for departed learners and answered flags", () => {
    expect(surveyRoster([
      asha,
      bilal,
      chenLeft,
      daraAnsweredThenLeft,
    ])).toEqual([
      {
        participantId: "par_asha",
        name: "Asha",
        left: false,
        answered: true,
      },
      {
        participantId: "par_bilal",
        name: "Bilal",
        left: false,
        answered: false,
      },
      {
        participantId: "par_chen",
        name: "Chen (left)",
        left: true,
        answered: false,
      },
      {
        participantId: "par_dara",
        name: "Dara (left)",
        left: true,
        answered: true,
      },
    ]);
    expect(surveyRoster([])).toEqual([]);
  });
});
