import type { ApiHttpError } from "../../../api/http-client.ts";
import type { BoardGridView, PublicSessionState, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import type { VoteDecision } from "../../../domain/adjudication.ts";
import type { PhaseScreen } from "../../../domain/session-phase.ts";
import { useRef, useState } from "react";
import { adjudicationRefusalSentence, chainCountLabel, classmatesChains, isRuled, myLatestVote, peerVoteRequest } from "../../../domain/adjudication.ts";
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

interface ClassmateCardProps {
  sessionId: string;
  roundNumber: number;
  board: BoardGridView;
  chain: SubmittedChainListItem;
  participantId: string | null;
  traced: boolean;
  onTrace: () => void;
  // Called as a vote is sent (to clear the last refusal), then with its outcome.
  onSending: () => void;
  onVoted: (decision: VoteDecision) => void;
  onRefused: (error: ApiHttpError) => void;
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

// A classmate's chain in peer review. Ruled (a locked verdict): "Teacher ruled: Approved / Not approved —
// feedback" and no vote controls. Otherwise its vote: an optional comment, then 👍 Approve and ✋ Challenge,
// the learner's latest vote pressed. Voting again sends the other action (the server keeps one vote per
// learner). While the vote is sending, both buttons are aria-disabled rather than disabled, so the pressed
// button keeps focus. The comment stays after a vote or a refusal. The card owns the mutation, so a vote
// refused because the teacher ruled still reports its refusal once the refetched list locks the card.
function ClassmateCard({ sessionId, roundNumber, board, chain, participantId, traced, onTrace, onSending, onVoted, onRefused }: ClassmateCardProps) {
  const [comment, setComment] = useState("");
  const vote = useAdjudicateChain(sessionId, roundNumber);
  const mine = myLatestVote(chain, participantId)?.decision ?? null;
  const author = chain.participantDisplayName;
  const verdict = isRuled(chain)
    ? chain.verdict
    : null;

  function send(decision: VoteDecision) {
    if (vote.isPending)
      return;
    onSending();
    vote.mutate({
      chainId: chain.chainId,
      request: peerVoteRequest(decision, comment),
    }, {
      onSuccess: () => onVoted(decision),
      onError: onRefused,
    });
  }

  return (
    <ChainCard board={board} chain={chain} traced={traced} traceLabel="Show on board" onTrace={onTrace}>
      {verdict
        ? (
            <p className="ruling">
              {`Teacher ruled: ${verdict.isApproved
                ? "Approved"
                : "Not approved"}${verdict.feedback
                ? ` — ${verdict.feedback}`
                : ""}`}
            </p>
          )
        : (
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
            </div>
          )}
    </ChainCard>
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
// classmate's chain with its vote controls or the teacher's ruling, one alert for a refused vote, and My
// chains with the class tally, the vote comments and the teacher's feedback. The list is polled every 2 s; the traced chain is
// a chain id, so a chain gone from the list traces nothing.
function ReviewRound({ screen, sessionId, board, roundNumber, participantId }: ReviewRoundProps) {
  const [tracedId, setTracedId] = useState<string | null>(null);
  // The last vote recorded, with the chain it was on: a vote on another chain replaces it.
  const [recorded, setRecorded] = useState<{ chainId: string; decision: VoteDecision } | null>(null);
  const [refused, setRefused] = useState<ApiHttpError | null>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const query = useRoundChains(sessionId, roundNumber);
  const chains = query.data?.chains ?? [];
  const others = classmatesChains(chains, participantId);
  const mine = chains.filter(c => c.participantId === participantId);
  const traced = chains.find(c => c.chainId === tracedId) ?? null;
  // The confirmation shows while its chain is in the list unruled; once ruled, the locked ruling says it.
  const recordedChain = chains.find(c => c.chainId === recorded?.chainId);
  const confirmation = recorded && recordedChain && !isRuled(recordedChain)
    ? `Vote recorded: ${recorded.decision}.`
    : null;

  // A refused vote shows its sentence in the panel's alert (not the card's: the refetched list may lock or
  // drop the card), the confirmation goes, and focus moves to the alert.
  function refuse(error: ApiHttpError) {
    setRecorded(null);
    setRefused(error);
    bannerRef.current?.focus();
  }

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
            <span className="eyebrow">{chainCountLabel(others.length)}</span>
          </div>
          <p className="note">Approve chains whose story holds up at every link. Challenge any weak step and say why.</p>
          <div className="chains">
            {others.length > 0
              ? others.map(chain => (
                  <ClassmateCard
                    key={chain.chainId}
                    sessionId={sessionId}
                    roundNumber={roundNumber}
                    board={board}
                    chain={chain}
                    participantId={participantId}
                    traced={chain.chainId === traced?.chainId}
                    onTrace={() => setTracedId(chain.chainId === traced?.chainId
                      ? null
                      : chain.chainId)}
                    onSending={() => setRefused(null)}
                    onVoted={decision => setRecorded({ chainId: chain.chainId, decision })}
                    onRefused={refuse}
                  />
                ))
              : <p className="empty">No classmate chains this round.</p>}
          </div>
          <ErrorBanner
            alert
            ref={bannerRef}
            error={refused}
            sentence={refused && adjudicationRefusalSentence(refused)}
          />
          <p className="toast ok" role="status">
            {confirmation}
          </p>
        </section>
        <MyChains board={board} chains={mine} roundNumber={roundNumber} emptyText="You didn't submit a chain this round." reviewed="class" />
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
