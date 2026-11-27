import type { BoardGridView, PublicSessionState, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import type { PhaseScreen } from "../../../domain/session-phase.ts";
import { useState } from "react";
import { pathLabels } from "../../../domain/chain-path.ts";
import { roundRoster } from "../../../domain/round-roster.ts";
import { useRoundChains } from "../session-hooks.ts";
import { CHAIN_STATUS } from "./chain-status.ts";
import { ChainBoard } from "./ChainBoard.tsx";

interface TeacherMappingViewProps {
  screen: PhaseScreen;
  state: PublicSessionState;
}

interface RoundChainCardProps {
  board: BoardGridView;
  chain: SubmittedChainListItem;
  traced: boolean;
  onTrace: () => void;
}

// One submitted chain (look from claudPoc/concept-chain/teacher.html chainCard, without the ruling form:
// Approve and Reject are ticket 09).
function RoundChainCard({ board, chain, traced, onTrace }: RoundChainCardProps) {
  const status = CHAIN_STATUS[chain.status];
  const labels = pathLabels(board, chain.path);
  const rationales = chain.stepRationales ?? [];
  return (
    <article className={["chain", status.className, traced && "sel"].filter(Boolean).join(" ")}>
      <div className="row between">
        <span className="by">{`${chain.participantDisplayName} · ${chain.path.length} keywords`}</span>
        <span className={`status ${status.className}`}>{status.text}</span>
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
            : "Trace on board"}
        </button>
      </div>
    </article>
  );
}

interface RoundFollowerProps {
  screen: PhaseScreen;
  state: PublicSessionState;
  board: BoardGridView;
  roundNumber: number;
}

// The teacher's live round: the board read-only (a selected chain traced on it), the roster with each
// learner's chain count, and every chain submitted this round, polled every 2 s with the instructor's seat.
// The selection is a chain id; a chain gone from the list (never, today) simply traces nothing.
function RoundFollower({ screen, state, board, roundNumber }: RoundFollowerProps) {
  const [tracedId, setTracedId] = useState<string | null>(null);
  const query = useRoundChains(state.sessionId, roundNumber);
  const chains = [
    ...(query.data?.chains ?? []),
  ].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const traced = chains.find(c => c.chainId === tracedId) ?? null;
  const roster = roundRoster(state.participants, chains);

  return (
    <div className="main">
      <div className="col">
        <div className="row between">
          <h2>{screen.title}</h2>
          <span className="note" aria-live="polite">
            {traced
              ? `Showing ${traced.participantDisplayName}'s chain`
              : `Round ${roundNumber} · select a chain to trace it`}
          </span>
        </div>
        <ChainBoard board={board} path={traced?.path ?? []} />
        <section className="panel">
          <div className="row between">
            <h2>Learners</h2>
            <span className="eyebrow">chains this round</span>
          </div>
          {roster.length > 0
            ? (
                <ul className="roster" aria-label="Learners">
                  {roster.map(entry => (
                    <li key={entry.participantId}>
                      {entry.name}
                      <b>{entry.chainCount}</b>
                    </li>
                  ))}
                </ul>
              )
            : <p className="empty">{`No one has joined yet. Share room code ${state.roomCode}.`}</p>}
        </section>
      </div>
      <aside className="col">
        <section className="panel">
          <div className="row between">
            <h2>Chains this round</h2>
            <span className="eyebrow">{`Round ${roundNumber}`}</span>
          </div>
          <div className="chains">
            {chains.length > 0
              ? chains.map(chain => (
                  <RoundChainCard
                    key={chain.chainId}
                    board={board}
                    chain={chain}
                    traced={chain.chainId === traced?.chainId}
                    onTrace={() => setTracedId(chain.chainId === traced?.chainId
                      ? null
                      : chain.chainId)}
                  />
                ))
              : <p className="empty">No chains submitted yet this round.</p>}
          </div>
        </section>
      </aside>
    </div>
  );
}

// round-N:chain-mapping for the instructor seat (look from claudPoc/concept-chain/teacher.html). No submit
// controls: the server refuses an instructor's chain. A legacy round with no dealt board has nothing to show.
export function TeacherMappingView({ screen, state }: TeacherMappingViewProps) {
  if (!state.activeBoard || !state.activeRoundNumber) {
    return (
      <section className="panel">
        <h2>{screen.title}</h2>
        <p className="note">This round has no board. Move on to the next phase when you're ready.</p>
      </section>
    );
  }
  return (
    <RoundFollower
      screen={screen}
      state={state}
      board={state.activeBoard}
      roundNumber={state.activeRoundNumber}
    />
  );
}
