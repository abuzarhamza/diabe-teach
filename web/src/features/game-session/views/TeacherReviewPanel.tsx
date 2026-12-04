import type { ApiHttpError } from "../../../api/http-client.ts";
import type { BoardGridView, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import type { RulingDecision } from "../../../domain/adjudication.ts";
import { useCallback, useId, useRef, useState } from "react";
import { adjudicationRefusalSentence, isRuled, isToCheck, latestVotes, rulingRequest, voteTally } from "../../../domain/adjudication.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useAdjudicateChain } from "../session-hooks.ts";
import { ChainCard } from "./ChainCard.tsx";

type ChainFilter = "to-check" | "all";

const FILTERS: readonly { value: ChainFilter; word: string }[] = [
  { value: "to-check", word: "To check" },
  { value: "all", word: "All" },
];

const RULED_MESSAGE: Record<RulingDecision, string> = {
  approve: "Chain approved and locked.",
  reject: "Chain rejected and locked.",
};

// The class's view of a chain: "Peer votes: 👍 n · ✋ m" from each voter's latest vote, then each of those
// votes with its voter, decision and comment. Votes are advisory. Also shown in the teacher's round summary.
export function PeerVotes({ chain }: { chain: SubmittedChainListItem }) {
  const tally = voteTally(chain);
  const votes = latestVotes(chain.peerVotes);
  return (
    <div className="votes">
      <p className="tally">{`Peer votes: 👍 ${tally.approve} · ✋ ${tally.challenge}`}</p>
      {votes.length > 0 && (
        <ul aria-label={`Peer votes on ${chain.participantDisplayName}'s chain`}>
          {votes.map((v) => {
            const comment = v.comment?.trim();
            const decision = v.decision === "approve"
              ? "👍 Approve"
              : "✋ Challenge";
            return (
              <li key={v.voterParticipantId}>
                {`${v.voterDisplayName}: ${decision}${comment
                  ? ` — ${comment}`
                  : ""}`}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface ReviewCardProps {
  sessionId: string;
  roundNumber: number;
  board: BoardGridView;
  chain: SubmittedChainListItem;
  traced: boolean;
  onTrace: () => void;
  // Called as the ruling is sent, so the panel keeps this card on screen while the list refetches.
  onRuling: (chainId: string) => void;
  onRuled: (decision: RulingDecision) => void;
  onRefused: (error: ApiHttpError) => void;
}

// One chain in "Chains to review": the chain card, the peer votes, and either the teacher's ruling (locked)
// or the ruling form. The form needs non-blank feedback; Approve and Reject send the Instructor Final Ruling
// with the instructor's seat, and the whole form is disabled while it is in flight. On success the list is
// refetched (the mutation stays pending until it is in) and focus moves to the ruling summary; on a refusal
// the feedback is kept and the panel's alert says why (and takes focus).
function ReviewCard({ sessionId, roundNumber, board, chain, traced, onTrace, onRuling, onRuled, onRefused }: ReviewCardProps) {
  const [feedback, setFeedback] = useState("");
  const rule = useAdjudicateChain(sessionId, roundNumber);
  const id = useId();
  const author = chain.participantDisplayName;
  const blank = feedback.trim() === "";
  const verdict = chain.verdict;

  // Set by a ruling, so the summary that ruling puts on the page takes focus as React attaches it (a ref
  // callback, no useEffect). A refusal clears it: a summary that the refetch shows then is not this ruling's.
  const focusSummaryRef = useRef(false);
  const focusSummary = useCallback((node: HTMLParagraphElement | null) => {
    if (node && focusSummaryRef.current) {
      focusSummaryRef.current = false;
      node.focus();
    }
  }, []);

  function send(decision: RulingDecision) {
    if (blank || rule.isPending)
      return;
    focusSummaryRef.current = true;
    onRuling(chain.chainId);
    rule.mutate({
      chainId: chain.chainId,
      request: rulingRequest(decision, feedback),
    }, {
      onSuccess: () => onRuled(decision),
      onError: (error) => {
        focusSummaryRef.current = false;
        onRefused(error);
      },
    });
  }

  return (
    <ChainCard board={board} chain={chain} traced={traced} onTrace={onTrace}>
      <PeerVotes chain={chain} />
      {isRuled(chain) && verdict
        ? (
            <p ref={focusSummary} className="ruling" tabIndex={-1}>
              <span role="img" aria-label="Locked">🔒</span>
              {" "}
              <span>
                {`Your ruling: ${verdict.isApproved ? "Approved" : "Not approved"}${verdict.feedback
                  ? ` — ${verdict.feedback}`
                  : ""}`}
              </span>
            </p>
          )
        : (
            <div className="rule">
              <label htmlFor={`${id}-feedback`}>Feedback for the learner</label>
              <textarea
                id={`${id}-feedback`}
                required
                value={feedback}
                disabled={rule.isPending}
                aria-describedby={blank
                  ? `${id}-hint`
                  : undefined}
                onChange={e => setFeedback(e.target.value)}
              />
              {blank && <p id={`${id}-hint`} className="note">Write feedback to approve or reject this chain.</p>}
              <div className="row">
                <button
                  type="button"
                  className="btn sm good"
                  aria-label={`Approve ${author}'s chain`}
                  disabled={blank || rule.isPending}
                  onClick={() => send("approve")}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="btn sm bad"
                  aria-label={`Reject ${author}'s chain`}
                  disabled={blank || rule.isPending}
                  onClick={() => send("reject")}
                >
                  Reject
                </button>
              </div>
            </div>
          )}
    </ChainCard>
  );
}

interface TeacherReviewPanelProps {
  sessionId: string;
  roundNumber: number;
  board: BoardGridView;
  // The round's chains, in submission order.
  chains: SubmittedChainListItem[];
  tracedId: string | null;
  onTrace: (chainId: string) => void;
}

// "Chains to review" in round-N:peer-adjudication for the instructor seat (look from
// claudPoc/concept-chain/teacher.html): a To check / All filter (To check by default), the note, and a
// ReviewCard per chain. A chain just ruled leaves To check, but its card stays until the teacher changes the
// filter, so the focused ruling summary and its confirmation do not vanish under them.
export function TeacherReviewPanel({ sessionId, roundNumber, board, chains, tracedId, onTrace }: TeacherReviewPanelProps) {
  const [filter, setFilter] = useState<ChainFilter>("to-check");
  const [keptId, setKeptId] = useState<string | null>(null);
  const [ruled, setRuled] = useState<RulingDecision | null>(null);
  const [refused, setRefused] = useState<ApiHttpError | null>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const shown = filter === "all"
    ? chains
    : chains.filter(c => isToCheck(c) || c.chainId === keptId);

  // A refused ruling shows its sentence in the panel's alert (the refetched list may lock or drop the card),
  // the confirmation goes, and focus moves to the alert.
  function refuse(error: ApiHttpError) {
    setRuled(null);
    setRefused(error);
    bannerRef.current?.focus();
  }

  function ruling(chainId: string) {
    setKeptId(chainId);
    setRefused(null);
  }

  function pick(next: ChainFilter) {
    setFilter(next);
    setKeptId(null);
  }

  return (
    <section className="panel">
      <div className="row between">
        <h2>Chains to review</h2>
        <span className="eyebrow">{`Round ${roundNumber}`}</span>
      </div>
      <div className="row" role="group" aria-label="Filter chains">
        {FILTERS.map(f => (
          <button
            key={f.value}
            type="button"
            className="btn sm"
            aria-pressed={filter === f.value}
            onClick={() => pick(f.value)}
          >
            {f.word}
          </button>
        ))}
      </div>
      <p className="note">Learners vote during peer review. Your ruling is final and locks the chain.</p>
      <div className="chains">
        {chains.length === 0 && <p className="empty">No chains submitted yet this round.</p>}
        {chains.length > 0 && shown.length === 0 && <p className="empty">Nothing waiting for review.</p>}
        {shown.map(chain => (
          <ReviewCard
            key={chain.chainId}
            sessionId={sessionId}
            roundNumber={roundNumber}
            board={board}
            chain={chain}
            traced={chain.chainId === tracedId}
            onTrace={() => onTrace(chain.chainId)}
            onRuling={ruling}
            onRuled={setRuled}
            onRefused={refuse}
          />
        ))}
      </div>
      <ErrorBanner
        alert
        ref={bannerRef}
        error={refused}
        sentence={refused && adjudicationRefusalSentence(refused)}
      />
      <p className="toast ok" role="status">
        {ruled && RULED_MESSAGE[ruled]}
      </p>
    </section>
  );
}
