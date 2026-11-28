import type { ReactNode } from "react";
import type { BoardGridView, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import { isRuled } from "../../../domain/adjudication.ts";
import { pathLabels } from "../../../domain/chain-path.ts";
import { CHAIN_STATUS } from "./chain-status.ts";

interface ChainCardProps {
  board: BoardGridView;
  chain: SubmittedChainListItem;
  traced: boolean;
  onTrace: () => void;
  // The trace toggle's word while the chain is not traced: the teacher's "Trace on board", the learner's
  // "Show on board". Traced, it reads "Hide on board".
  traceLabel?: string;
  // What the phase adds under the chain: the learner's vote controls, the teacher's ruling form.
  children?: ReactNode;
}

// A chain's status words ("To check", "Approved", "Not approved"), with "· teacher ruling" and a lock once
// the teacher has ruled (a locked verdict), for both roles. The status word keeps its own span.
export function ChainStatus({ chain }: { chain: Pick<SubmittedChainListItem, "status" | "verdict"> }) {
  const status = CHAIN_STATUS[chain.status];
  return (
    <span className={`status ${status.className}`}>
      <span>{status.text}</span>
      {isRuled(chain) && (
        <>
          {" · teacher ruling "}
          <span role="img" aria-label="Locked">🔒</span>
        </>
      )}
    </span>
  );
}

// One submitted chain for review (look from claudPoc/concept-chain/teacher.html chainCard and
// participant.html reviewCard): the author and length, the status, the labels, the story, the non-blank link
// reasons, and a toggle that traces it on the board. Shared by the teacher's views and the learner's peer
// review.
export function ChainCard({ board, chain, traced, onTrace, traceLabel = "Trace on board", children }: ChainCardProps) {
  const status = CHAIN_STATUS[chain.status];
  const labels = pathLabels(board, chain.path);
  const rationales = chain.stepRationales ?? [];
  return (
    <article className={["chain", status.className, traced && "sel"].filter(Boolean).join(" ")}>
      <div className="row between">
        <span className="by">{`${chain.participantDisplayName} · ${chain.path.length} keywords`}</span>
        <ChainStatus chain={chain} />
      </div>
      <div className="text">{labels.join(" → ")}</div>
      <p className="story">{chain.narrativeExplanation}</p>
      {rationales.some(r => r.trim() !== "") && (
        <ol className="steps-r">
          {rationales.map((r, i) => (
            // eslint-disable-next-line react/no-array-index-key -- a rationale is its step's position
            <li key={i}>{`${labels[i]} → ${labels[i + 1]}: ${r.trim() || "—"}`}</li>
          ))}
        </ol>
      )}
      <div className="row">
        <button type="button" className="btn sm" onClick={onTrace}>
          {traced
            ? "Hide on board"
            : traceLabel}
        </button>
      </div>
      {children}
    </article>
  );
}
