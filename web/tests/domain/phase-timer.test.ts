import type { PhaseTiming } from "../../src/domain/phase-timer.ts";
import { describe, expect, it } from "vitest";
import {
  formatMinutesSeconds,
  hasCountdown,
  isExpired,
  isInGraceWindow,
  isInstructorDriven,
  isLow,
  LOW_TIME_SEC,
  phaseTimerBadge,
  secondsLeft,
  SUBMISSION_GRACE_PERIOD_SEC,
  submissionsOpen,
} from "../../src/domain/phase-timer.ts";

const STARTED = "2026-11-27T09:00:00.000Z";
const ENDS = "2026-11-27T09:05:00.000Z";
const ENDS_MS = Date.parse(ENDS);

const timed: PhaseTiming = { phaseStartedAt: STARTED, phaseEndsAt: ENDS };
const teacherPaced: PhaseTiming = { phaseStartedAt: STARTED, phaseEndsAt: null };
// Round summaries and `completed`: the server reports phaseEndsAt == phaseStartedAt.
const noCountdown: PhaseTiming = { phaseStartedAt: STARTED, phaseEndsAt: STARTED };

describe("phase-timer: the phase countdown from phaseStartedAt, phaseEndsAt and now", () => {
  describe("a null deadline (teacher-paced)", () => {
    it("is instructor-driven and has no countdown, never expires, is never low", () => {
      expect(isInstructorDriven(teacherPaced)).toBe(true);
      expect(hasCountdown(teacherPaced)).toBe(false);
      expect(secondsLeft(teacherPaced, ENDS_MS)).toBeNull();
      expect(isExpired(teacherPaced, ENDS_MS + 60_000)).toBe(false);
      expect(isInGraceWindow(teacherPaced, ENDS_MS + 1_000)).toBe(false);
      expect(isLow(teacherPaced, ENDS_MS)).toBe(false);
    });

    it("shows \"Teacher-paced\"", () => {
      expect(phaseTimerBadge(teacherPaced, ENDS_MS)).toEqual({ text: "Teacher-paced", tone: "paced" });
    });
  });

  describe("phaseEndsAt == phaseStartedAt (no countdown)", () => {
    it("is not instructor-driven and has no countdown", () => {
      expect(isInstructorDriven(noCountdown)).toBe(false);
      expect(hasCountdown(noCountdown)).toBe(false);
    });

    it("counts the same instant written differently as no countdown", () => {
      expect(hasCountdown({ phaseStartedAt: STARTED, phaseEndsAt: "2026-11-27T09:00:00Z" })).toBe(false);
    });

    it("shows no badge at all, even long after", () => {
      expect(phaseTimerBadge(noCountdown, ENDS_MS + 3_600_000)).toBeNull();
      expect(isExpired(noCountdown, ENDS_MS)).toBe(false);
      expect(isLow(noCountdown, Date.parse(STARTED))).toBe(false);
    });
  });

  describe("a deadline", () => {
    it("has a countdown and is not instructor-driven", () => {
      expect(hasCountdown(timed)).toBe(true);
      expect(isInstructorDriven(timed)).toBe(false);
    });

    it("rounds the seconds left up", () => {
      expect(secondsLeft(timed, ENDS_MS - 300_000)).toBe(300);
      expect(secondsLeft(timed, ENDS_MS - 299_001)).toBe(300);
      expect(secondsLeft(timed, ENDS_MS - 299_000)).toBe(299);
      expect(secondsLeft(timed, ENDS_MS - 1)).toBe(1);
      expect(secondsLeft(timed, ENDS_MS)).toBe(0);
    });

    it("never gives negative seconds", () => {
      expect(secondsLeft(timed, ENDS_MS + 10_000)).toBe(0);
    });

    it("expires only once now is past the deadline", () => {
      expect(isExpired(timed, ENDS_MS - 1)).toBe(false);
      expect(isExpired(timed, ENDS_MS)).toBe(false);
      expect(isExpired(timed, ENDS_MS + 1)).toBe(true);
    });

    it("uses the server's 5 s submission grace window", () => {
      expect(SUBMISSION_GRACE_PERIOD_SEC).toBe(5);
    });

    it("is inside the grace window from just past the deadline to exactly 5 s past it", () => {
      expect(isInGraceWindow(timed, ENDS_MS)).toBe(false);
      expect(isInGraceWindow(timed, ENDS_MS + 1)).toBe(true);
      expect(isInGraceWindow(timed, ENDS_MS + 5_000)).toBe(true);
      expect(isInGraceWindow(timed, ENDS_MS + 5_001)).toBe(false);
    });

    it("is low under 30 s left, and not once expired", () => {
      expect(LOW_TIME_SEC).toBe(30);
      expect(isLow(timed, ENDS_MS - 30_000)).toBe(false);
      expect(isLow(timed, ENDS_MS - 29_999)).toBe(true);
      expect(isLow(timed, ENDS_MS)).toBe(true);
      expect(isLow(timed, ENDS_MS + 1)).toBe(false);
    });

    it("shows MM:SS, turns low, then shows \"Time's up\"", () => {
      expect(phaseTimerBadge(timed, ENDS_MS - 300_000)).toEqual({ text: "05:00", tone: "normal" });
      expect(phaseTimerBadge(timed, ENDS_MS - 29_500)).toEqual({ text: "00:30", tone: "low" });
      expect(phaseTimerBadge(timed, ENDS_MS)).toEqual({ text: "00:00", tone: "low" });
      expect(phaseTimerBadge(timed, ENDS_MS + 1)).toEqual({ text: "Time's up", tone: "over" });
    });
  });

  describe("mM:SS", () => {
    it("pads minutes and seconds to two digits", () => {
      expect(formatMinutesSeconds(0)).toBe("00:00");
      expect(formatMinutesSeconds(9)).toBe("00:09");
      expect(formatMinutesSeconds(65)).toBe("01:05");
      expect(formatMinutesSeconds(599)).toBe("09:59");
    });

    it("does not cap minutes at 59", () => {
      expect(formatMinutesSeconds(3_600)).toBe("60:00");
      expect(formatMinutesSeconds(5_400)).toBe("90:00");
      expect(phaseTimerBadge({ phaseStartedAt: STARTED, phaseEndsAt: "2026-11-27T10:30:00.000Z" }, Date.parse(STARTED)))
        .toEqual({ text: "90:00", tone: "normal" });
    });
  });

  describe("submissions open (react-chain-mapping 04)", () => {
    it("holds before the deadline, at the deadline and up to exactly 5 s past it", () => {
      expect(submissionsOpen(timed, ENDS_MS - 60_000)).toBe(true);
      expect(submissionsOpen(timed, ENDS_MS)).toBe(true);
      expect(submissionsOpen(timed, ENDS_MS + 5_000)).toBe(true);
    });

    it("does not hold past the grace window", () => {
      expect(submissionsOpen(timed, ENDS_MS + 5_001)).toBe(false);
      expect(submissionsOpen(timed, ENDS_MS + 60_000)).toBe(false);
    });

    it("always holds while the round is teacher-paced", () => {
      expect(submissionsOpen(teacherPaced, ENDS_MS + 3_600_000)).toBe(true);
    });
  });
});
