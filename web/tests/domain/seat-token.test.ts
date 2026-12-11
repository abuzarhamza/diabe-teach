import type { SeatAction } from "../../src/domain/seat-token.ts";
import { describe, expect, it } from "vitest";
import { seatToken } from "../../src/domain/seat-token.ts";

const soloSeat = {
  role: "solo" as const,
  token: "cap.participant",
  participantToken: "cap.participant",
  instructorToken: "cap.instructor",
};

// docs/api/openapi.yaml: phase advance, extend, end and Instructor Final Rulings take the instructor
// Capability Token only; everything else the solo player does goes as the learner.
const INSTRUCTOR_ACTIONS: SeatAction[] = [
  "advance",
  "extend",
  "end",
  "instructor-ruling",
];
const LEARNER_ACTIONS: SeatAction[] = [
  "read",
  "submit-chain",
  "peer-vote",
  "leave",
  "survey",
];

describe("seat-token: which Capability Token a call sends (react-solo 02)", () => {
  it.each(INSTRUCTOR_ACTIONS)("sends a solo seat's instructor token to %s", (action) => {
    expect(seatToken(soloSeat, action)).toBe("cap.instructor");
  });

  it.each(LEARNER_ACTIONS)("sends a solo seat's participant token to %s", (action) => {
    expect(seatToken(soloSeat, action)).toBe("cap.participant");
  });

  it.each([
    ...INSTRUCTOR_ACTIONS,
    ...LEARNER_ACTIONS,
  ])("sends a classroom seat's one token to %s, whatever its role", (action) => {
    expect(seatToken({ role: "instructor", token: "cap.teacher" }, action)).toBe("cap.teacher");
    expect(seatToken({ role: "participant", token: "cap.asha" }, action)).toBe("cap.asha");
  });
});
