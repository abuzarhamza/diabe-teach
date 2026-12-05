import { describe, expect, it } from "vitest";
import {
  includesSurvey,
  NO_SURVEY_SENTENCE,
  REQUESTED_PACK_UNUSABLE,
  requestedPackUnusable,
  setupRefusalSentence,
} from "../../src/domain/game-setup.ts";
import { NETWORK_ERROR_SENTENCE } from "../../src/domain/login-errors.ts";

const pack = {
  id: "thyroid-basics",
  title: "Thyroid basics",
  version: "1.1.0",
  cardCount: 30,
  isArchived: false,
  isSystemPack: false,
  hasPerceptionSurvey: true,
  boardConfig: { rows: 7, cols: 7, minChainLength: 4 },
};

function refusal(code: string, details: Record<string, unknown> | null = null) {
  return { code, message: "server words", details };
}

describe("setupRefusalSentence", () => {
  it("names both card counts for a 422", () => {
    expect(setupRefusalSentence(refusal("PACK_VALIDATION_FAILED", {
      cardCount: 30,
      rows: 7,
      cols: 7,
      requiredCardCount: 49,
    }), pack))
      .toBe("Thyroid basics has 30 cards, but its 7 × 7 board needs 49. Pick another topic, or add cards to the pack.");
  });

  it("falls back to a general sentence when a 422 carries no counts", () => {
    expect(setupRefusalSentence(refusal("PACK_VALIDATION_FAILED"), null))
      .toBe("That pack doesn't have enough cards for its board. Pick another topic, or add cards to the pack.");
  });

  it("says a missing pack is no longer available", () => {
    expect(setupRefusalSentence(refusal("PACK_NOT_FOUND"), pack)).toBe("That pack is no longer available. Pick another topic.");
  });

  it("gives the network sentence for a network failure", () => {
    expect(setupRefusalSentence(refusal("NETWORK_ERROR"), pack)).toBe(NETWORK_ERROR_SENTENCE);
  });

  it("says the game couldn't start for a 400 or anything else", () => {
    expect(setupRefusalSentence(refusal("INVALID_REQUEST_BODY"), pack)).toBe("Couldn't start the game. Try again.");
    expect(setupRefusalSentence(refusal("HTTP_500"), pack)).toBe("Couldn't start the game. Try again.");
  });
});

describe("requestedPackUnusable", () => {
  it("is true only when ?packId names no playable pack", () => {
    const archived = { ...pack, id: "old", isArchived: true };
    expect(requestedPackUnusable([pack, archived], "old")).toBe(true);
    expect(requestedPackUnusable([pack], "nope")).toBe(true);
    expect(requestedPackUnusable([pack], "thyroid-basics")).toBe(false);
    expect(requestedPackUnusable([pack], null)).toBe(false);
    expect(REQUESTED_PACK_UNUSABLE).toMatch(/can't be used/);
  });
});

describe("the feedback survey choice", () => {
  it("includes the survey when the teacher wants it and the pack has one", () => {
    expect(includesSurvey(pack, true)).toBe(true);
    expect(includesSurvey(pack, false)).toBe(false);
  });

  it("never includes it for a pack without a survey, and says why", () => {
    expect(includesSurvey({ ...pack, hasPerceptionSurvey: false }, true)).toBe(false);
    expect(NO_SURVEY_SENTENCE).toBe("This pack has no survey.");
  });
});
