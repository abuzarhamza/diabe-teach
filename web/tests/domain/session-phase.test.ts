import type { PhaseIdentifier, PhaseScreen, SessionRole } from "../../src/domain/session-phase.ts";
import { describe, expect, it } from "vitest";
import { isPhaseIdentifier, nextPhase, nextPhaseLabel, PHASE_IDENTIFIERS, phaseScreen, roundViewKey } from "../../src/domain/session-phase.ts";

type Row = [PhaseIdentifier, string, PhaseScreen["view"]];

// Every PhaseIdentifier in docs/api/openapi.yaml, in the order a Game Session moves through them.
const PHASES: Row[] = [
  ["pretest", "Pre-test", "lobby"],
  ["trial-orientation", "Trial round", "orientation"],
  ["round-1:chain-mapping", "Round 1: build chains", "chain-mapping"],
  ["round-1:peer-adjudication", "Round 1: peer review", "adjudication"],
  ["round-1:round-summary", "Round 1: results", "round-summary"],
  ["round-2:chain-mapping", "Round 2: build chains", "chain-mapping"],
  ["round-2:peer-adjudication", "Round 2: peer review", "adjudication"],
  ["round-2:round-summary", "Round 2: results", "round-summary"],
  ["posttest", "Post-test", "assessment"],
  ["feedback-survey", "Feedback survey", "survey"],
  ["completed", "Results", "results"],
];

// Phases that have a timer setting (SessionTimerConfig): the only ones an instructor can extend.
const TIMED: PhaseIdentifier[] = [
  "pretest",
  "trial-orientation",
  "round-1:chain-mapping",
  "round-1:peer-adjudication",
  "round-2:chain-mapping",
  "round-2:peer-adjudication",
  "posttest",
  "feedback-survey",
];

describe("session-phase: currentPhase to screen and controls", () => {
  it("lists all 11 PhaseIdentifier values in session order", () => {
    expect(PHASE_IDENTIFIERS).toEqual(PHASES.map(([phase]) => phase));
  });

  describe.each(PHASES.map((row, index) => [...row, index + 1] as const))("%s", (phase, title, view, step) => {
    it.each<SessionRole>(["instructor", "participant"])("gives the %s the same title, step and view", (role) => {
      expect(phaseScreen(phase, role)).toMatchObject({ title, step, view });
    });

    it("gives the instructor Advance and End until completed, and Extend only on a timed phase, never Leave", () => {
      expect(phaseScreen(phase, "instructor")).toMatchObject({
        canAdvance: phase !== "completed",
        canExtend: TIMED.includes(phase),
        canEnd: phase !== "completed",
        canLeave: false,
        canStartNewGame: phase === "completed",
      });
    });

    it("gives the participant only Leave, until completed", () => {
      expect(phaseScreen(phase, "participant")).toMatchObject({
        canAdvance: false,
        canExtend: false,
        canEnd: false,
        canLeave: phase !== "completed",
        canStartNewGame: false,
      });
    });
  });

  it("recognises a PhaseIdentifier and refuses anything else", () => {
    expect(isPhaseIdentifier("round-2:round-summary")).toBe(true);
    expect(isPhaseIdentifier("lobby")).toBe(false);
    expect(isPhaseIdentifier(undefined)).toBe(false);
  });

  it("keys a view by phase and round, so a view spanning rounds starts fresh each round", () => {
    expect(roundViewKey("round-1:chain-mapping", 1)).toBe("round-1:chain-mapping:1");
    expect(roundViewKey("pretest", null)).toBe("pretest:-");
  });

  it("names the phase after each one, and none after completed", () => {
    expect(PHASE_IDENTIFIERS.map(nextPhase)).toEqual([
      ...PHASE_IDENTIFIERS.slice(1),
      null,
    ]);
  });

  it("labels the instructor's next-phase button with where it leads, in a game with the feedback survey", () => {
    expect(PHASE_IDENTIFIERS.map(phase => nextPhaseLabel(phase, true))).toEqual([
      "Start the trial round →",
      "Start Round 1 →",
      "Start Round 1 peer review →",
      "Show Round 1 results →",
      "Start Round 2 · new board →",
      "Start Round 2 peer review →",
      "Show Round 2 results →",
      "Start the feedback survey →",
      "Start the feedback survey →",
      "Finish the game →",
      null,
    ]);
  });

  it("leads from Round 2's results and from Post-test straight to Results when the game has no survey", () => {
    expect(nextPhaseLabel("round-2:round-summary", false)).toBe("Show results →");
    expect(nextPhaseLabel("posttest", false)).toBe("Show results →");
    expect(nextPhaseLabel("round-2:peer-adjudication", false)).toBe("Show Round 2 results →");
  });
});

describe("session-phase: the Solo Practice seat (react-solo 02)", () => {
  it("shows the solo player a short start screen in Pre-test, with Next and End game but no timer, +1 min or Leave", () => {
    expect(phaseScreen("pretest", "solo")).toStrictEqual({
      title: "Solo Practice · Getting started",
      step: 1,
      view: "solo-start",
      canAdvance: true,
      canExtend: false,
      canEnd: true,
      canLeave: false,
      canStartNewGame: false,
      showsTimer: false,
    });
  });

  it("shows the solo player the trial round's orientation, with Next and End game but no timer, +1 min or Leave", () => {
    expect(phaseScreen("trial-orientation", "solo")).toStrictEqual({
      title: "Solo Practice · Trial round",
      step: 2,
      view: "orientation",
      canAdvance: true,
      canExtend: false,
      canEnd: true,
      canLeave: false,
      canStartNewGame: false,
      showsTimer: false,
    });
  });

  it.each<SessionRole>(["instructor", "participant"])("still shows the %s's timer", (role) => {
    expect(phaseScreen("trial-orientation", role).showsTimer).toBe(true);
  });
});

describe("session-phase: the solo player's rounds (react-solo 03)", () => {
  it("builds chains on the learner's board in each round", () => {
    expect(phaseScreen("round-1:chain-mapping", "solo")).toMatchObject({
      title: "Solo Practice · Round 1: build chains",
      view: "chain-mapping",
    });
  });

  it("reviews their own chains in a solo review, not peer review", () => {
    expect(phaseScreen("round-1:peer-adjudication", "solo")).toMatchObject({
      title: "Solo Practice · Round 1: review",
      view: "solo-review",
    });
    expect(phaseScreen("round-2:peer-adjudication", "solo")).toMatchObject({
      title: "Solo Practice · Round 2: review",
      view: "solo-review",
    });
  });

  it("names Next into the review \"Start Round N review →\"; every other label is the teacher's", () => {
    expect(nextPhaseLabel("round-1:chain-mapping", false, "solo")).toBe("Start Round 1 review →");
    expect(nextPhaseLabel("round-2:chain-mapping", false, "solo")).toBe("Start Round 2 review →");
    expect(nextPhaseLabel("round-1:peer-adjudication", false, "solo")).toBe("Show Round 1 results →");
    expect(nextPhaseLabel("round-1:round-summary", false, "solo")).toBe("Start Round 2 · new board →");
    expect(nextPhaseLabel("round-1:chain-mapping", true, "instructor")).toBe("Start Round 1 peer review →");
  });
});

describe("session-phase: the end of a solo game (react-solo 04)", () => {
  it("names Next from Round 2's results \"Show results →\", since a solo game never has the survey", () => {
    expect(nextPhaseLabel("round-2:round-summary", true, "solo")).toBe("Show results →");
    expect(nextPhaseLabel("posttest", true, "solo")).toBe("Show results →");
    expect(nextPhaseLabel("feedback-survey", true, "solo")).toBe("Finish the game →");
  });

  it("shows the solo player their Results at the end, with a way to play again but no Next or End game", () => {
    expect(phaseScreen("completed", "solo")).toStrictEqual({
      title: "Solo Practice · Results",
      step: 11,
      view: "results",
      canAdvance: false,
      canExtend: false,
      canEnd: false,
      canLeave: false,
      canStartNewGame: true,
      showsTimer: false,
    });
  });
});
