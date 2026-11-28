import type { BoardGridView, PublicSessionState, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import type { VoteDecision } from "../../../domain/adjudication.ts";
import type { PhaseScreen } from "../../../domain/session-phase.ts";
import { useState } from "react";
import { classmatesChains, isRuled, myLatestVote, peerVoteRequest } from "../../../domain/adjudication.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useAdjudicateChain, useRoundChains } from "../session-hooks.ts";
import { ChainBoard } from "./ChainBoard.tsx";
import { ChainCard } from "./ChainCard.tsx";
import { MyChains } from "./ChainMappingView.tsx";

interface PeerReviewViewProps {
  screen: PhaseScreen;
  state: PublicSessionState;
  participantId: string | null;
}

interface VoteControlsProps {
  sessionId: string;
  roundNumber: number;
  chain: SubmittedChainListItem;
  participantId: string | null;
  onVoted: (decision: VoteDecision) => void;
}

const VOTES: readonly { decision: VoteDecision; emoji: string; word: string; className: string }[] = [
  {
    decision: "approve",
    emoji: "👍",
    word: "Approve",
    className: "good",
  },
  {
    decision: "challenge",
    emoji: "✋",
    word: "Challenge",
    className: "bad",
  },
];

// An unlocked classmate chain's vote: an optional comment, then 👍 Approve and ✋ Challenge, the learner's
// latest vote pressed. Voting again sends the other action (the server keeps one vote per learner). While
// the vote is sending, both buttons are aria-disabled rather than disabled, so the pressed button keeps focus.
// The comment stays after a vote.
function VoteControls({ sessionId, roundNumber, chain, participantId, onVoted }: VoteControlsProps) {
  const [comment, setComment] = useState("");
  const vote = useAdjudicateChain(sessionId, roundNumber);
  const mine = myLatestVote(chain, participantId)?.decision ?? null;
  const author = chain.participantDisplayName;

  function send(decision: VoteDecision) {
    if (vote.isPending)
      return;
    vote.mutate({
      chainId: chain.chainId,
      request: peerVoteRequest(decision, comment),
    }, {
      onSuccess: () => onVoted(decision),
    });
  }

  return (
    <div className="vote">
      <input
        type="text"
        aria-label={`Comment on ${author}'s chain (optional)`}
        placeholder="Say which link is weak"
        value={comment}
        onChange={e => setComment(e.target.value)}
      />
      <div className="row">
        {VOTES.map(v => (
          <button
            key={v.decision}
            type="button"
            className={`btn sm ${v.className}`}
            aria-label={`${v.word} ${author}'s chain`}
            aria-pressed={mine === v.decision}
            aria-disabled={vote.isPending}
            onClick={() => send(v.decision)}
          >
            {`${v.emoji} ${v.word}`}
          </button>
        ))}
      </div>
      <ErrorBanner error={vote.error} />
    </div>
  );
}

interface ReviewRoundProps {
  screen: PhaseScreen;
  sessionId: string;
  board: BoardGridView;
  roundNumber: number;
  participantId: string | null;
}

// The learner's peer review for one round: the board read-only (a selected chain traced on it), every
// classmate's chain with its vote controls, and My chains. The list is polled every 2 s; the traced chain is
// a chain id, so a chain gone from the list traces nothing.
function ReviewRound({ screen, sessionId, board, roundNumber, participantId }: ReviewRoundProps) {
  const [tracedId, setTracedId] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<VoteDecision | null>(null);
  const query = useRoundChains(sessionId, roundNumber);
  const chains = query.data?.chains ?? [];
  const others = classmatesChains(chains, participantId);
  const mine = chains.filter(c => c.participantId === participantId);
  const traced = chains.find(c => c.chainId === tracedId) ?? null;

  return (
    <div className="main">
      <div className="col">
        <div className="row between">
          <h2>{screen.title}</h2>
          <span className="note" aria-live="polite">
            {traced
              ? `Showing ${traced.participantId === participantId
                ? "your"
                : `${traced.participantDisplayName}'s`} chain`
              : "Pick a chain to see it on the board"}
          </span>
        </div>
        <ChainBoard board={board} path={traced?.path ?? []} />
      </div>
      <aside className="col">
        <section className="panel">
          <div className="row between">
            <h2>Review classmates</h2>
            <span className="eyebrow">{`${others.length} chains`}</span>
          </div>
          <p className="note">Approve chains whose story holds up at every link. Challenge any weak step and say why.</p>
          <div className="chains">
            {others.length > 0
              ? others.map(chain => (
                  <ChainCard
                    key={chain.chainId}
                    board={board}
                    chain={chain}
                    traced={chain.chainId === traced?.chainId}
                    traceLabel="Show on board"
                    onTrace={() => setTracedId(chain.chainId === traced?.chainId
                      ? null
                      : chain.chainId)}
                  >
                    {!isRuled(chain) && (
                      <VoteControls
                        sessionId={sessionId}
                        roundNumber={roundNumber}
                        chain={chain}
                        participantId={participantId}
                        onVoted={setRecorded}
                      />
                    )}
                  </ChainCard>
                ))
              : <p className="empty">No classmate chains this round.</p>}
          </div>
          <p className="toast ok" role="status">
            {recorded && `Vote recorded: ${recorded}.`}
          </p>
        </section>
        <MyChains board={board} chains={mine} roundNumber={roundNumber} emptyText="You didn't submit a chain this round." />
      </aside>
    </div>
  );
}

// round-N:peer-adjudication for a learner (look from claudPoc/concept-chain/participant.html): review and
// vote on classmates' chains. Votes are advisory; the teacher's ruling settles a chain. A legacy round with
// no dealt board has nothing to review on.
export function PeerReviewView({ screen, state, participantId }: PeerReviewViewProps) {
  if (!state.activeBoard || !state.activeRoundNumber) {
    return (
      <section className="panel">
        <h2>{screen.title}</h2>
        <p className="note">This round has no board to review. Wait for your teacher to move on.</p>
      </section>
    );
  }
  return (
    <ReviewRound
      screen={screen}
      sessionId={state.sessionId}
      board={state.activeBoard}
      roundNumber={state.activeRoundNumber}
      participantId={participantId}
    />
  );
}
