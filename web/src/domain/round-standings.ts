// A round's standings as the summary shows them (look from claudPoc/concept-chain/participant.html and
// teacher.html, rules from the source paper): ranked by the longest approved chain, then the number of
// approved chains. Learners equal on both share the rank of the first of them (1, 1, 3); the server's own
// consecutive `rank` is never shown.

import type { AdjudicatedChainLike } from "./adjudication.ts";
import { isToCheck } from "./adjudication.ts";

export interface StandingLike {
  participantId: string;
  displayName?: string | null;
  longestValidChainLength: number;
  totalValidChainsCount: number;
}

export interface StandingLearner {
  participantId: string;
  displayName: string;
  // null while the learner is still in the session.
  leftAt: string | null;
}

export interface StandingRow {
  participantId: string;
  name: string;
  // The shared rank, or null for a learner with no approved chain.
  rank: number | null;
  longest: number;
  approved: number;
}

function sameResult(a: StandingLike, b: StandingLike): boolean {
  return a.longestValidChainLength === b.longestValidChainLength && a.totalValidChainsCount === b.totalValidChainsCount;
}

// The state's name, with " (left)" for a learner who left (as roundRoster names them).
function learnerName(p: StandingLearner): string {
  return p.leftAt === null
    ? p.displayName
    : `${p.displayName} (left)`;
}

function nameOf(s: StandingLike, p: StandingLearner | undefined): string {
  return p
    ? learnerName(p)
    : s.displayName ?? "Unknown";
}

// Every learner in the round's table: the API's standings in shared-rank order, then every other learner in
// the state, in join order, with no rank and 0 / 0. Names come from the state by `participantId`; the
// standing's own `displayName` is used only for a learner the state doesn't list.
export function standingsTable(standings: readonly StandingLike[], participants: readonly StandingLearner[]): StandingRow[] {
  const ordered = [...standings].sort((a, b) =>
    b.longestValidChainLength - a.longestValidChainLength || b.totalValidChainsCount - a.totalValidChainsCount);
  const byId = new Map(participants.map(p => [p.participantId, p]));
  const rows: StandingRow[] = [];
  ordered.forEach((s, i) => {
    const previous = ordered[i - 1];
    const rank = previous && sameResult(previous, s)
      ? rows[i - 1]!.rank
      : i + 1;
    rows.push({
      participantId: s.participantId,
      name: nameOf(s, byId.get(s.participantId)),
      rank,
      longest: s.longestValidChainLength,
      approved: s.totalValidChainsCount,
    });
  });
  const ranked = new Set(standings.map(s => s.participantId));
  for (const p of participants) {
    if (!ranked.has(p.participantId)) {
      rows.push({
        participantId: p.participantId,
        name: learnerName(p),
        rank: null,
        longest: 0,
        approved: 0,
      });
    }
  }
  return rows;
}

// "Asha", "Asha and Bilal", "Asha, Bilal and Chen".
function nameList(names: readonly string[]): string {
  const last = names.at(-1) ?? "";
  return names.length < 2
    ? last
    : `${names.slice(0, -1).join(", ")} and ${last}`;
}

// The line above the table, by the paper's rule: the learner at rank 1 wins; several learners sharing
// rank 1 tie; with no approved chain there is no winner.
export function winnerLine(roundNumber: number, rows: readonly StandingRow[]): string {
  const winners = rows.filter(r => r.rank === 1).map(r => r.name);
  if (winners.length === 0)
    return "No approved chains this round, so there's no winner";
  return winners.length > 1
    ? `Round ${roundNumber}: ${nameList(winners)} tie`
    : `Round ${roundNumber} winner: ${winners[0]}`;
}

// Each learner's chains still To check (pending review, no locked ruling), by `participantId`. Learners with
// none are absent: read a missing learner as 0.
export function toCheckCounts(chains: readonly Pick<AdjudicatedChainLike, "participantId" | "status" | "verdict">[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const c of chains.filter(isToCheck))
    counts.set(c.participantId, (counts.get(c.participantId) ?? 0) + 1);
  return counts;
}
