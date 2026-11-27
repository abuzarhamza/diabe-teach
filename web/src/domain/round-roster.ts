// The teacher's roster during chain mapping (look from claudPoc/concept-chain/teacher.html): every learner in
// the state, with how many chains they submitted this round. The state has no chain count, so the counts come
// from the round's chain list, matched by `participantId`.

export interface RosterLearner {
  participantId: string;
  displayName: string;
  // null while the learner is still in the session.
  leftAt: string | null;
}

export interface RosterEntry {
  participantId: string;
  // The display name, with " (left)" for a learner who left.
  name: string;
  chainCount: number;
}

export function roundRoster(
  participants: readonly RosterLearner[],
  chains: readonly { participantId: string }[],
): RosterEntry[] {
  return participants.map(p => ({
    participantId: p.participantId,
    name: p.leftAt === null
      ? p.displayName
      : `${p.displayName} (left)`,
    chainCount: chains.filter(c => c.participantId === p.participantId).length,
  }));
}
