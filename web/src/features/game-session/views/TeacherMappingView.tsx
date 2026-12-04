import type { BoardGridView, PublicSessionState } from "../../../api/sessions-api.ts";
import type { PhaseScreen } from "../../../domain/session-phase.ts";
import { useState } from "react";
import { roundRoster } from "../../../domain/round-roster.ts";
import { useRoundChains } from "../session-hooks.ts";
import { ChainBoard } from "./ChainBoard.tsx";
import { ChainCard } from "./ChainCard.tsx";
import { TeacherReviewPanel } from "./TeacherReviewPanel.tsx";

interface TeacherMappingViewProps {
  screen: PhaseScreen;
  state: PublicSessionState;
}

interface RoundFollowerProps {
  screen: PhaseScreen;
  state: PublicSessionState;
  board: BoardGridView;
  roundNumber: number;
}

// The teacher's live round: the board read-only (a selected chain traced on it), the roster with each
// learner's chain count, and every chain submitted this round, polled every 2 s with the instructor's seat.
// In peer adjudication (the phase decides, never the deadline) the chains become "Chains to review", with
// the votes and the ruling form. The selection is a chain id; a chain gone from the list simply traces
// nothing.
function RoundFollower({ screen, state, board, roundNumber }: RoundFollowerProps) {
  const [tracedId, setTracedId] = useState<string | null>(null);
  const query = useRoundChains(state.sessionId, roundNumber);
  const chains = [
    ...(query.data?.chains ?? []),
  ].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const traced = chains.find(c => c.chainId === tracedId) ?? null;
  const roster = roundRoster(state.participants, chains);
  const toggleTrace = (chainId: string) => setTracedId(chainId === traced?.chainId
    ? null
    : chainId);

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
        {screen.view === "adjudication"
          ? (
              <TeacherReviewPanel
                sessionId={state.sessionId}
                roundNumber={roundNumber}
                board={board}
                chains={chains}
                tracedId={traced?.chainId ?? null}
                onTrace={toggleTrace}
              />
            )
          : (
              <section className="panel">
                <div className="row between">
                  <h2>Chains this round</h2>
                  <span className="eyebrow">{`Round ${roundNumber}`}</span>
                </div>
                <div className="chains">
                  {chains.length > 0
                    ? chains.map(chain => (
                        <ChainCard
                          key={chain.chainId}
                          board={board}
                          chain={chain}
                          traced={chain.chainId === traced?.chainId}
                          onTrace={() => toggleTrace(chain.chainId)}
                        />
                      ))
                    : <p className="empty">No chains submitted yet this round.</p>}
                </div>
              </section>
            )}
      </aside>
    </div>
  );
}

// round-N:chain-mapping and round-N:peer-adjudication for the instructor seat (look from
// claudPoc/concept-chain/teacher.html). No submit controls: the server refuses an instructor's chain. A legacy round with no dealt board has nothing to show.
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
