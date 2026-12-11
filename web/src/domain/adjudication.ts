// Peer Adjudication rules on a round's chain list (look from claudPoc/concept-chain/participant.html and
// teacher.html): a learner's latest vote, the class tally, which chains are To check or ruled, the chains a
// learner reviews, and the peer-vote request body. Votes are advisory: only the Instructor Final Ruling
// (a locked verdict) settles a chain.

import type { ChainRefusal } from "./chain-path.ts";
import { CHAIN_NETWORK_ERROR_SENTENCE } from "./chain-path.ts";

export type VoteDecision = "approve" | "challenge";

export interface VoteLike {
  voterParticipantId: string;
  decision: VoteDecision;
  votedAt: string;
  comment?: string | null;
}

export interface AdjudicatedChainLike {
  participantId: string;
  status: "pending-review" | "approved" | "rejected";
  verdict: { isLocked: boolean } | null;
  peerVotes: readonly VoteLike[];
}

export interface VoteTally {
  approve: number;
  challenge: number;
}

// Each voter's latest vote, in the order voters first appear. The server keeps one vote per voter, but a
// chain stored before that rule may hold several: the latest `votedAt` wins, and a tie goes to the later one.
export function latestVotes<V extends VoteLike>(votes: readonly V[]): V[] {
  const byVoter = new Map<string, V>();
  for (const v of votes) {
    const seen = byVoter.get(v.voterParticipantId);
    if (!seen || v.votedAt >= seen.votedAt)
      byVoter.set(v.voterParticipantId, v);
  }
  return [
    ...byVoter.values(),
  ];
}

// The learner's current vote on `chain`, or null (also for a seat with no participantId).
export function myLatestVote<V extends VoteLike>(chain: { peerVotes: readonly V[] }, participantId: string | null): V | null {
  if (participantId === null)
    return null;
  return latestVotes(chain.peerVotes).find(v => v.voterParticipantId === participantId) ?? null;
}

// Approvals and challenges, counting each voter's latest vote only.
export function voteTally(chain: { peerVotes: readonly VoteLike[] }): VoteTally {
  const votes = latestVotes(chain.peerVotes);
  const approve = votes.filter(v => v.decision === "approve").length;
  return { approve, challenge: votes.length - approve };
}

// The teacher has ruled: an Instructor Final Ruling locks the verdict for good.
export function isRuled(chain: Pick<AdjudicatedChainLike, "verdict">): boolean {
  return chain.verdict?.isLocked === true;
}

// Still waiting for the teacher: pending review and not locked.
export function isToCheck(chain: Pick<AdjudicatedChainLike, "status" | "verdict">): boolean {
  return chain.status === "pending-review" && !isRuled(chain);
}

// The chains a learner reviews: every chain in the list not written by them.
export function classmatesChains<C extends { participantId: string }>(chains: readonly C[], participantId: string | null): C[] {
  return chains.filter(c => c.participantId !== participantId);
}

// The count of chains as words: "1 chain", otherwise "N chains" (the peer review heading).
export function chainCountLabel(count: number): string {
  return `${count} ${count === 1
    ? "chain"
    : "chains"}`;
}

// How many of the round's chains are still To check (the note beside Next phase).
export function uncheckedCount(chains: readonly Pick<AdjudicatedChainLike, "status" | "verdict">[]): number {
  return chains.filter(isToCheck).length;
}

export interface PeerVoteRequest {
  action: "peer-approve" | "peer-challenge";
  comment?: string;
}

// The adjudicate body for a peer vote: the trimmed comment, or no `comment` key when it is blank.
export function peerVoteRequest(decision: VoteDecision, comment: string): PeerVoteRequest {
  const action = decision === "approve"
    ? "peer-approve"
    : "peer-challenge";
  const trimmed = comment.trim();
  return trimmed === ""
    ? { action }
    : { action, comment: trimmed };
}

export type RulingDecision = "approve" | "reject";

export interface RulingRequest {
  action: "instructor-approve" | "instructor-reject";
  feedback: string;
}

// The adjudicate body for an Instructor Final Ruling: the trimmed feedback (the server does not trim it, and
// the form never sends a blank one). There is no quality score.
export function rulingRequest(decision: RulingDecision, feedback: string): RulingRequest {
  return {
    action: decision === "approve"
      ? "instructor-approve"
      : "instructor-reject",
    feedback: feedback.trim(),
  };
}

// The feedback a Solo Practice ruling sends when the player wrote none: feedback is optional for them, but
// the server needs a non-blank one (InstructorRulingActionRequest, minLength 1). Screens never show it.
const SOLO_NO_FEEDBACK = "No feedback written (Solo Practice).";

// The adjudicate body for the solo player's ruling on their own chain: rulingRequest, with the stand-in when
// the feedback is blank.
export function soloRulingRequest(decision: RulingDecision, feedback: string): RulingRequest {
  return rulingRequest(decision, feedback.trim() === ""
    ? SOLO_NO_FEEDBACK
    : feedback);
}

// A ruling's feedback as the screens show it, or null for none (blank, or the solo stand-in).
export function shownRulingFeedback(feedback: string | null | undefined): string | null {
  const trimmed = feedback?.trim() ?? "";
  return trimmed === "" || trimmed === SOLO_NO_FEEDBACK
    ? null
    : trimmed;
}

// A refused vote or ruling that reached the server with a 400 (a body it would not take): plain words, not
// the validator's message.
export const ADJUDICATION_BAD_REQUEST_SENTENCE = "We couldn't record that. Try again.";

const ADJUDICATION_REFUSAL_SENTENCES: Record<string, string> = {
  ADJUDICATION_LOCKED_BY_INSTRUCTOR: "Your teacher has already ruled on this chain.",
  CANNOT_VOTE_ON_OWN_CHAIN: "You can't vote on your own chain.",
  PARTICIPANT_HAS_LEFT: "You've left this game.",
  CHAIN_NOT_FOUND: "That chain is no longer available.",
  CONCURRENT_UPDATE_CONFLICT: "Try again.",
  NETWORK_ERROR: CHAIN_NETWORK_ERROR_SENTENCE,
};

// A refused peer vote or Instructor Final Ruling in plain words (the learner's and the teacher's screens
// use the same sentences). Any other refusal gives its own message. A 403 FORBIDDEN_ROLE never reaches a
// banner: the Session Shell shows its no-seat screen instead (isSeatRefused).
export function adjudicationRefusalSentence(error: ChainRefusal): string {
  const known = ADJUDICATION_REFUSAL_SENTENCES[error.code];
  if (known)
    return known;
  if (error.status === 400)
    return ADJUDICATION_BAD_REQUEST_SENTENCE;
  return error.message;
}
