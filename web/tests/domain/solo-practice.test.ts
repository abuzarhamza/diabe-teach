import { describe, expect, it } from "vitest";
import { soloPracticeRequest } from "../../src/domain/solo-practice.ts";

describe("solo-practice: the Solo Practice create body (react-solo 02)", () => {
  it("starts a self-paced Solo Practice game on the built-in pack, with no survey, named by the trimmed name", () => {
    expect(soloPracticeRequest("  Asha  ")).toStrictEqual({
      mode: "solo",
      packId: "diabe-teach",
      adjudicationMode: "peer-instructor",
      timerConfig: {
        pretestSec: null,
        trialOrientationSec: null,
        roundMappingSec: null,
        roundAdjudicationSec: null,
        posttestSec: null,
        feedbackSurveySec: null,
      },
      includeSurvey: false,
      creatorDisplayName: "Asha",
    });
  });
});

describe("solo-practice: a blank name", () => {
  it.each(["", "   "])("leaves creatorDisplayName out for %j, so the server calls the player \"Player\"", (name) => {
    expect(soloPracticeRequest(name)).not.toHaveProperty("creatorDisplayName");
  });
});
