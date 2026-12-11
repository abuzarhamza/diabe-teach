import type { ApiHttpError } from "../../../api/http-client.ts";
import type { BoardGridView, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import type { RulingDecision, RulingRequest } from "../../../domain/adjudication.ts";
import { useCallback, useId, useRef, useState } from "react";
import { adjudicationRefusalSentence, isRuled, isToCheck, latestVotes, rulingRequest, shownRulingFeedback, voteTally } from "../../../domain/adjudication.ts";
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

// How a ruling form reads and what it sends: the teacher's (feedback required, Approve / Reject, the
// learner's name) or the Solo Practice player's on their own chain (feedback optional, Approve / Not
// approved, the chain's path).
export interface RulingWords {
  // The adjudicate body for a decision and the typed feedback.
  toRequest: (decision: RulingDecision, feedback: string) => RulingRequest;
  feedbackLabel: string;
  // Without it, Approve and Reject wait for non-blank feedback.
  feedbackOptional: boolean;
  rejectWord: string;
  approveLabel: string;
  rejectLabel: string;
  // The locked summary's opening: "Your ruling", "You ruled".
  rulingLead: string;
}

interface ChainRulingProps {
  sessionId: string;
  roundNumber: number;
  chain: SubmittedChainListItem;
  words: RulingWords;
  // Called as the ruling is sent, so the panel keeps this card on screen while the list refetches.
  onRuling: (chainId: string) => void;
  onRuled: (decision: RulingDecision) => void;
  onRefused: (error: ApiHttpError) => void;
}

// The ruling part of a chain under review: either the ruling (locked) or the ruling form. Approve and Reject
// send the Instructor Final Ruling with the instructor's token, and the whole form is disabled while it is
// in flight. On success the list is refetched (the mutation stays pending until it is in) and focus moves to
// the ruling summary; on a refusal the feedback is kept and the panel's alert says why (and takes focus).
export function ChainRuling({ sessionId, roundNumber, chain, words, onRuling, onRuled, onRefused }: ChainRulingProps) {
  const [feedback, setFeedback] = useState("");
  const rule = useAdjudicateChain(sessionId, roundNumber);
  const id = useId();
  const blocked = !words.feedbackOptional && feedback.trim() === "";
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
    if (blocked || rule.isPending)
      return;
    focusSummaryRef.current = true;
    onRuling(chain.chainId);
    rule.mutate({
      chainId: chain.chainId,
      request: words.toRequest(decision, feedback),
    }, {
      onSuccess: () => onRuled(decision),
      onError: (error) => {
        focusSummaryRef.current = false;
        onRefused(error);
      },
    });
  }

  if (isRuled(chain) && verdict) {
    const shown = shownRulingFeedback(verdict.feedback);
    return (
      <p ref={focusSummary} className="ruling" tabIndex={-1}>
        <span role="img" aria-label="Locked">🔒</span>
        {" "}
        <span>
          {`${words.rulingLead}: ${verdict.isApproved ? "Approved" : "Not approved"}${shown
            ? ` — ${shown}`
            : ""}`}
        </span>
      </p>
    );
  }
  return (
    <div className="rule">
      <label htmlFor={`${id}-feedback`}>{words.feedbackLabel}</label>
      <textarea
        id={`${id}-feedback`}
        required={!words.feedbackOptional}
        value={feedback}
        disabled={rule.isPending}
        aria-describedby={blocked
          ? `${id}-hint`
          : undefined}
        onChange={e => setFeedback(e.target.value)}
      />
      {blocked && <p id={`${id}-hint`} className="note">Write feedback to approve or reject this chain.</p>}
      <div className="row">
        <button
          type="button"
          className="btn sm good"
          aria-label={words.approveLabel}
          disabled={blocked || rule.isPending}
          onClick={() => send("approve")}
        >
          Approve
        </button>
        <button
          type="button"
          className="btn sm bad"
          aria-label={words.rejectLabel}
          disabled={blocked || rule.isPending}
          onClick={() => send("reject")}
        >
          {words.rejectWord}
        </button>
      </div>
    </div>
  );
}

// The teacher's words: feedback required, the chain named by its author.
function teacherWords(author: string): RulingWords {
  return {
    toRequest: rulingRequest,
    feedbackLabel: "Feedback for the learner",
    feedbackOptional: false,
    rejectWord: "Reject",
    approveLabel: `Approve ${author}'s chain`,
    rejectLabel: `Reject ${author}'s chain`,
    rulingLead: "Your ruling",
  };
}

interface ReviewCardProps {
  sessionId: string;
  roundNumber: number;
  board: BoardGridView;
  chain: SubmittedChainListItem;
  traced: boolean;
  onTrace: () => void;
  onRuling: (chainId: string) => void;
  onRuled: (decision: RulingDecision) => void;
  onRefused: (error: ApiHttpError) => void;
}

// One chain in "Chains to review": the chain card, the peer votes, and the teacher's ruling or ruling form.
function ReviewCard({ board, chain, traced, onTrace, ...ruling }: ReviewCardProps) {
  return (
    <ChainCard board={board} chain={chain} traced={traced} onTrace={onTrace}>
      <PeerVotes chain={chain} />
      <ChainRuling chain={chain} words={teacherWords(chain.participantDisplayName)} {...ruling} />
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
