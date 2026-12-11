import { describe, expect, it } from "vitest";
import {
  calibrationSentence,
  classAveragePercent,
  classTopicsSentence,
  HEATMAP_KEY,
  heatmapIntensity,
  heatmapShade,
  isEmptyRound,
  learnersCountedSentence,
  missingClassMeanSentence,
  neglectCountPhrase,
  neglectedByDomain,
  signedPoints,
  testState,
  testStateSentence,
  topicsCrossed,
  topicsSentence,
  wholePercent,
} from "../../src/domain/results-report.ts";

function stage(overrides: Partial<Parameters<typeof calibrationSentence>[0]> = {}) {
  return {
    totalQuestions: 10,
    correctCount: 6,
    wrongGuessCount: 1,
    iDontKnowCount: 3,
    correctPercentage: 60,
    wrongGuessPercentage: 10,
    iDontKnowPercentage: 30,
    uncertaintyCalibrationRatio: 0.75,
    ...overrides,
  };
}

const pack = {
  domains: [
    { id: "physiology", label: "Physiology" },
    { id: "disorders", label: "Disorders" },
  ],
  cards: [
    { id: "tsh", displayLabel: "TSH", domainId: "physiology" },
    { id: "t4", displayLabel: "T4", domainId: "physiology" },
    { id: "graves", displayLabel: "Graves disease", domainId: "disorders" },
  ],
};

describe("rounding and signed deltas", () => {
  it("rounds percentages to whole numbers", () => {
    expect(wholePercent(66.666)).toBe("67%");
    expect(wholePercent(0)).toBe("0%");
    expect(wholePercent(100)).toBe("100%");
  });

  it("signs changes in whole points, with a true minus and no -0", () => {
    expect(signedPoints(20)).toBe("+20 points");
    expect(signedPoints(-5.2)).toBe("−5 points");
    expect(signedPoints(1)).toBe("+1 point");
    expect(signedPoints(-0.4)).toBe("0 points");
    expect(signedPoints(0)).toBe("0 points");
  });

  it("gives a class average, or says there is none", () => {
    expect(classAveragePercent(55.5)).toBe("Class average 56%");
    expect(classAveragePercent(null)).toBe("No class average yet");
  });
});

describe("the test states", () => {
  it("tells each state apart", () => {
    expect(testState({
      pretest: stage(),
      posttest: stage(),
    }, 10)).toBe("both");
    expect(testState({
      pretest: stage(),
      posttest: null,
    }, 10)).toBe("pretest-only");
    expect(testState({ pretest: null, posttest: null }, 10)).toBe("no-pretest");
    expect(testState({ pretest: null, posttest: null }, null)).toBe("no-pretest");
  });

  it("is no-assessment for a pack with no questions, taken or not", () => {
    expect(testState({
      pretest: stage({ totalQuestions: 0 }),
      posttest: null,
    }, null)).toBe("no-assessment");
    expect(testState({ pretest: null, posttest: null }, 0)).toBe("no-assessment");
  });

  it("has one plain sentence per state", () => {
    expect(testStateSentence("no-pretest")).toBe("You didn't take the Pretest, so there are no test results to show.");
    expect(testStateSentence("pretest-only")).toBe("Only the Pretest was taken, so there's no change to show yet.");
    expect(testStateSentence("no-assessment")).toBe("This pack has no Pretest or Posttest, so there are no test results to show.");
    expect(testStateSentence("both")).toBe("Here is how your Posttest compares with your Pretest.");
  });

  it("explains the Uncertainty Calibration ratio in one sentence", () => {
    expect(calibrationSentence(stage())).toBe("Of the 4 answers you didn't get right, you said \"I don't know\" for 3 instead of guessing: the closer to 1.00, the better you spot what you don't know yet.");
    expect(calibrationSentence(stage({ wrongGuessCount: 0, iDontKnowCount: 0, uncertaintyCalibrationRatio: 1 }))).toBe("You made no wrong guesses, so your Uncertainty Calibration is the full 1.00.");
  });
});

describe("topics crossed", () => {
  it("turns the index back into N of M topics", () => {
    expect(topicsCrossed(3 / 7, 7)).toEqual({ crossed: 3, total: 7 });
    expect(topicsCrossed(0, 7)).toEqual({ crossed: 0, total: 7 });
    expect(topicsCrossed(1, 7)).toEqual({ crossed: 7, total: 7 });
    expect(topicsSentence(3 / 7, 7)).toBe("Your approved chains crossed 3 of 7 topics.");
    expect(classTopicsSentence(0.3, 7)).toBe("Class average 2 of 7 topics");
  });

  it("says only approved chains count when the index is 0", () => {
    expect(topicsSentence(0, 7)).toBe("Your approved chains crossed 0 of 7 topics. Only approved chains count: a chain still to check or not approved crosses none.");
  });

  it("gives a share without the pack", () => {
    expect(topicsSentence(0.5, null)).toBe("Your approved chains crossed 50% of the pack's topics.");
    expect(classTopicsSentence(0.25, null)).toBe("Class average 25% of the pack's topics");
  });
});

describe("neglected keywords by Semantic Domain", () => {
  it("groups in the pack's domain order with display labels, keeping the report's order", () => {
    expect(neglectedByDomain(["graves", "t4", "tsh"], pack)).toEqual([
      {
        domainId: "physiology",
        label: "Physiology",
        keywords: [
          { id: "t4", label: "T4" },
          { id: "tsh", label: "TSH" },
        ],
      },
      {
        domainId: "disorders",
        label: "Disorders",
        keywords: [
          { id: "graves", label: "Graves disease" },
        ],
      },
    ]);
  });

  it("shows an id the pack doesn't know as the id, last", () => {
    expect(neglectedByDomain(["mystery", "tsh"], pack)).toEqual([
      {
        domainId: "physiology",
        label: "Physiology",
        keywords: [
          { id: "tsh", label: "TSH" },
        ],
      },
      {
        domainId: null,
        label: "Other keywords",
        keywords: [
          { id: "mystery", label: "mystery" },
        ],
      },
    ]);
    expect(neglectedByDomain(["tsh"], null)).toEqual([
      {
        domainId: null,
        label: "Other keywords",
        keywords: [
          { id: "tsh", label: "tsh" },
        ],
      },
    ]);
  });

  it("is empty when every keyword was used", () => {
    expect(neglectedByDomain([], pack)).toEqual([]);
  });
});

describe("heatmap intensity", () => {
  it("is the share of the class, 0 with no learner and 1 with full neglect", () => {
    expect(heatmapIntensity(2, 4)).toBe(0.5);
    expect(heatmapIntensity(3, 0)).toBe(0);
    expect(heatmapIntensity(0, 0)).toBe(0);
    expect(heatmapIntensity(6, 6)).toBe(1);
    expect(heatmapIntensity(7, 6)).toBe(1);
  });

  it("maps to shading steps 0..4", () => {
    expect(heatmapShade(0)).toBe(0);
    expect(heatmapShade(0.1)).toBe(1);
    expect(heatmapShade(0.5)).toBe(2);
    expect(heatmapShade(0.51)).toBe(3);
    expect(heatmapShade(1)).toBe(4);
  });
});

describe("an empty round (react-bug-batch 05)", () => {
  // A round's cells as neglect counts only; the rule ignores labels and positions.
  function round(counts: number[][]) {
    return {
      cells: counts.map(row => row.map(neglectCount => ({ neglectCount }))),
    };
  }

  it("is empty when no counted learner used any card that round", () => {
    expect(isEmptyRound(round([
      [3, 3],
      [3, 3],
    ]), 3)).toBe(true);
  });

  it("is played when one learner used one card", () => {
    expect(isEmptyRound(round([
      [3, 2],
      [3, 3],
    ]), 3)).toBe(false);
  });

  it("is played when every learner used every card", () => {
    expect(isEmptyRound(round([
      [0, 0],
      [0, 0],
    ]), 3)).toBe(false);
  });

  it("is empty when no learner is counted", () => {
    expect(isEmptyRound(round([
      [0, 0],
      [0, 0],
    ]), 0)).toBe(true);
  });
});

describe("the teacher's class Results (react-results 04)", () => {
  it("says how many learners the numbers cover, and that learners who left aren't counted", () => {
    expect(learnersCountedSentence(6)).toBe("Covers 6 learners. Learners who left the game aren't counted.");
    expect(learnersCountedSentence(1)).toBe("Covers 1 learner. Learners who left the game aren't counted.");
    expect(learnersCountedSentence(0)).toBe("Covers no learners yet. Learners who left the game aren't counted.");
  });

  it("explains a blank class mean for each test", () => {
    expect(missingClassMeanSentence("Pretest")).toBe("No learner took the Pretest.");
    expect(missingClassMeanSentence("Posttest")).toBe("No learner took the Posttest.");
  });

  it("gives a cell's count as \"n of N\"", () => {
    expect(neglectCountPhrase(4, 6)).toBe("4 of 6");
    expect(neglectCountPhrase(0, 0)).toBe("0 of 0");
  });

  it("has one key entry per shading step, in order", () => {
    expect(HEATMAP_KEY.map(entry => entry.shade)).toEqual([0, 1, 2, 3, 4]);
    expect(HEATMAP_KEY.map(entry => entry.label)).toEqual([
      "Every learner used it",
      "Up to a quarter never used it",
      "Up to half never used it",
      "Up to three quarters never used it",
      "More than three quarters never used it",
    ]);
  });
});
