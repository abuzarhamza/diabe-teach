import { describe, expect, it } from "vitest";
import { ADJUDICATION_BAD_REQUEST_SENTENCE, adjudicationRefusalSentence, chainCountLabel, classmatesChains, isRuled, isToCheck, myLatestVote, peerVoteRequest, rulingRequest, shownRulingFeedback, soloRulingRequest, uncheckedCount, voteTally } from "../../src/domain/adjudication.ts";
import { CHAIN_NETWORK_ERROR_SENTENCE } from "../../src/domain/chain-path.ts";

function vote(voterParticipantId: string, decision: "approve" | "challenge", votedAt: string, comment?: string) {
  return {
    voterParticipantId,
    decision,
    votedAt,
    ...(comment === undefined
      ? {}
      : { comment }),
  };
}

function chain(participantId: string, overrides: Partial<{ status: "pending-review" | "approved" | "rejected"; verdict: { isLocked: boolean } | null; peerVotes: ReturnType<typeof vote>[] }> = {}) {
  return {
    participantId,
    status: "pending-review" as const,
    verdict: null,
    peerVotes: [],
    ...overrides,
  };
}

describe("myLatestVote", () => {
  it("is the given learner's latest vote, or null when they have not voted", () => {
    const c = chain("par_asha", {
      peerVotes: [
        vote("par_bilal", "approve", "2026-11-28T09:01:00.000Z"),
        vote("par_chen", "challenge", "2026-11-28T09:02:00.000Z"),
      ],
    });
    expect(myLatestVote(c, "par_bilal")?.decision).toBe("approve");
    expect(myLatestVote(c, "par_dana")).toBeNull();
    expect(myLatestVote(c, null)).toBeNull();
  });

  it("takes the latest of a stored chain's duplicate votes, by votedAt and then by position", () => {
    const c = chain("par_asha", {
      peerVotes: [
        vote("par_bilal", "challenge", "2026-11-28T09:05:00.000Z"),
        vote("par_bilal", "approve", "2026-11-28T09:01:00.000Z"),
        vote("par_chen", "approve", "2026-11-28T09:03:00.000Z"),
        vote("par_chen", "challenge", "2026-11-28T09:03:00.000Z"),
      ],
    });
    expect(myLatestVote(c, "par_bilal")?.decision).toBe("challenge");
    expect(myLatestVote(c, "par_chen")?.decision).toBe("challenge");
  });
});

describe("voteTally", () => {
  it("counts approvals and challenges", () => {
    expect(voteTally(chain("par_asha", {
      peerVotes: [
        vote("par_bilal", "approve", "2026-11-28T09:01:00.000Z"),
        vote("par_chen", "challenge", "2026-11-28T09:02:00.000Z"),
        vote("par_dana", "approve", "2026-11-28T09:03:00.000Z"),
      ],
    }))).toEqual({ approve: 2, challenge: 1 });
    expect(voteTally(chain("par_asha"))).toEqual({ approve: 0, challenge: 0 });
  });

  it("counts only each voter's latest vote when a stored chain holds duplicates from one voter", () => {
    expect(voteTally(chain("par_asha", {
      peerVotes: [
        vote("par_bilal", "approve", "2026-11-28T09:01:00.000Z"),
        vote("par_bilal", "approve", "2026-11-28T09:02:00.000Z"),
        vote("par_bilal", "challenge", "2026-11-28T09:03:00.000Z"),
        vote("par_chen", "approve", "2026-11-28T09:02:00.000Z"),
      ],
    }))).toEqual({ approve: 1, challenge: 1 });
  });
});

describe("isToCheck and isRuled", () => {
  it("a pending, unlocked chain is To check and not ruled", () => {
    expect(isToCheck(chain("par_asha"))).toBe(true);
    expect(isRuled(chain("par_asha"))).toBe(false);
    expect(isToCheck(chain("par_asha", {
      verdict: { isLocked: false },
    }))).toBe(true);
  });

  it("a locked chain is ruled and not To check", () => {
    const ruled = chain("par_asha", {
      status: "approved",
      verdict: { isLocked: true },
    });
    expect(isRuled(ruled)).toBe(true);
    expect(isToCheck(ruled)).toBe(false);
    expect(isToCheck(chain("par_asha", {
      verdict: { isLocked: true },
    }))).toBe(false);
  });

  it("an approved or rejected chain without a lock (an AI verdict) is not To check and not ruled", () => {
    const ai = chain("par_asha", {
      status: "approved",
      verdict: { isLocked: false },
    });
    expect(isToCheck(ai)).toBe(false);
    expect(isRuled(ai)).toBe(false);
    expect(isToCheck(chain("par_asha", { status: "rejected" }))).toBe(false);
  });
});

describe("classmatesChains", () => {
  it("keeps every chain whose author is not the seat, in order", () => {
    const chains = [
      chain("par_bilal"),
      chain("par_asha"),
      chain("par_chen"),
      chain("par_asha"),
    ];
    expect(classmatesChains(chains, "par_asha").map(c => c.participantId)).toEqual(["par_bilal", "par_chen"]);
    expect(classmatesChains([
      chain("par_asha"),
    ], "par_asha")).toEqual([]);
  });
});

describe("uncheckedCount", () => {
  it("counts the round's To check chains", () => {
    expect(uncheckedCount([
      chain("par_asha"),
      chain("par_bilal", {
        status: "approved",
        verdict: { isLocked: true },
      }),
      chain("par_chen"),
      chain("par_dana", {
        status: "rejected",
        verdict: { isLocked: true },
      }),
    ])).toBe(2);
    expect(uncheckedCount([])).toBe(0);
  });
});

describe("peerVoteRequest", () => {
  it("sends the trimmed comment, and leaves the key out when it is blank", () => {
    expect(peerVoteRequest("approve", "  the second link is weak  ")).toEqual({ action: "peer-approve", comment: "the second link is weak" });
    expect(peerVoteRequest("challenge", "   ")).toEqual({ action: "peer-challenge" });
    expect(peerVoteRequest("challenge", "")).toEqual({ action: "peer-challenge" });
  });
});

describe("rulingRequest", () => {
  it("is instructor-approve or instructor-reject with the trimmed feedback, never a quality score", () => {
    expect(rulingRequest("approve", "  every link holds  ")).toEqual({ action: "instructor-approve", feedback: "every link holds" });
    expect(rulingRequest("reject", "link 2 is weak")).toEqual({ action: "instructor-reject", feedback: "link 2 is weak" });
  });
});

describe("adjudicationRefusalSentence (react-adjudication 04)", () => {
  function refusal(status: number, code: string) {
    return {
      status,
      code,
      message: `server says ${code}`,
      details: null,
    };
  }

  it.each([
    [409, "ADJUDICATION_LOCKED_BY_INSTRUCTOR", "Your teacher has already ruled on this chain."],
    [403, "CANNOT_VOTE_ON_OWN_CHAIN", "You can't vote on your own chain."],
    [403, "PARTICIPANT_HAS_LEFT", "You've left this game."],
    [404, "CHAIN_NOT_FOUND", "That chain is no longer available."],
    [409, "CONCURRENT_UPDATE_CONFLICT", "Try again."],
    [400, "INVALID_REQUEST_BODY", ADJUDICATION_BAD_REQUEST_SENTENCE],
    [400, "HTTP_400", ADJUDICATION_BAD_REQUEST_SENTENCE],
    [0, "NETWORK_ERROR", CHAIN_NETWORK_ERROR_SENTENCE],
  ])("says %i %s as \"%s\"", (status, code, sentence) => {
    expect(adjudicationRefusalSentence(refusal(status, code))).toBe(sentence);
  });

  it("the 400 sentence is plain words, not the server's message", () => {
    expect(ADJUDICATION_BAD_REQUEST_SENTENCE).toBe("We couldn't record that. Try again.");
  });

  it("gives any other refusal's own message", () => {
    expect(adjudicationRefusalSentence(refusal(500, "INTERNAL_ERROR"))).toBe("server says INTERNAL_ERROR");
  });
});

describe("chainCountLabel", () => {
  it("is singular for one chain and plural otherwise", () => {
    expect(chainCountLabel(0)).toBe("0 chains");
    expect(chainCountLabel(1)).toBe("1 chain");
    expect(chainCountLabel(2)).toBe("2 chains");
  });
});

describe("the Solo Practice player's ruling on their own chain (react-solo 03)", () => {
  it("sends the trimmed feedback when there is some", () => {
    expect(soloRulingRequest("approve", "  every link holds  ")).toEqual({ action: "instructor-approve", feedback: "every link holds" });
  });

  it("sends a stand-in for blank feedback (the server needs some), which the screens never show", () => {
    const request = soloRulingRequest("reject", "   ");
    expect(request).toEqual({ action: "instructor-reject", feedback: "No feedback written (Solo Practice)." });
    expect(shownRulingFeedback(request.feedback)).toBeNull();
  });

  it("shows any feedback actually written", () => {
    expect(shownRulingFeedback("Link 2 does not follow.")).toBe("Link 2 does not follow.");
    expect(shownRulingFeedback("")).toBeNull();
  });
});
