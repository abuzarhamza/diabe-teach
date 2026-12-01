import type { PublicSessionState } from "../../../api/sessions-api.ts";
import { useState } from "react";
import { standingsTable, winnerLine } from "../../../domain/round-standings.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useRoundChains, useRoundStandings } from "../session-hooks.ts";
import { ChainBoard } from "./ChainBoard.tsx";
import { MyChains } from "./ChainMappingView.tsx";

interface RoundSummaryViewProps {
  state: PublicSessionState;
  roundNumber: number;
  // The learner's own participantId; null for the teacher.
  participantId: string | null;
}

const STANDINGS_ERROR_SENTENCE = "The standings couldn't be read just now. Trying again in a few seconds.";

// The round's standings for both roles: every learner in the session, ranked by the paper's rule, polled
// every 2 s so a late ruling still shows. The winner line heads the panel, so a screen reader reaches it
// before the table.
function StandingsPanel({ state, roundNumber, participantId }: RoundSummaryViewProps) {
  const query = useRoundStandings(state.sessionId, roundNumber);
  const rows = query.data
    ? standingsTable(query.data.standings, state.participants)
    : null;
  return (
    <>
      <ErrorBanner error={query.error} sentence={query.error && STANDINGS_ERROR_SENTENCE} />
      <section className="panel">
        {rows
          ? (
              <>
                <h2>{winnerLine(roundNumber, rows)}</h2>
                <table className="lb">
                  <caption>{`Round ${roundNumber} results`}</caption>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Learner</th>
                      <th scope="col">Longest chain</th>
                      <th scope="col">Approved chains</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const mine = row.participantId === participantId;
                      return (
                        <tr key={row.participantId} className={mine ? "me" : undefined} aria-current={mine ? "true" : undefined}>
                          <td>{row.rank ?? "—"}</td>
                          <td>
                            {mine
                              ? `${row.name} (you)`
                              : row.name}
                          </td>
                          <td>{row.longest}</td>
                          <td>{row.approved}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="note">Ranked by longest approved chain, then number of approved chains.</p>
              </>
            )
          : <p className="note" role="status">Working out the standings…</p>}
      </section>
    </>
  );
}

interface LearnerSummaryProps {
  state: PublicSessionState;
  roundNumber: number;
  participantId: string;
}

// The learner's summary: the standings, the round's board read-only, and their own chains for the round
// with the class tally, the vote comments and the teacher's feedback, each traceable on the board. Review is
// over, so there are no vote controls. The traced chain is a chain id, so a chain gone from the list traces
// nothing.
function LearnerSummary({ state, roundNumber, participantId }: LearnerSummaryProps) {
  const [tracedId, setTracedId] = useState<string | null>(null);
  const chains = useRoundChains(state.sessionId, roundNumber);
  const mine = chains.data?.chains.filter(c => c.participantId === participantId);
  const traced = mine?.find(c => c.chainId === tracedId) ?? null;
  const board = state.activeBoard;
  return (
    <div className="main">
      <div className="col">
        <StandingsPanel state={state} roundNumber={roundNumber} participantId={participantId} />
        {board && (
          <>
            <p className="note" aria-live="polite">
              {traced
                ? "Showing your chain"
                : "Pick one of your chains to see it on the board"}
            </p>
            <ChainBoard board={board} path={traced?.path ?? []} />
          </>
        )}
      </div>
      <aside className="col">
        {board && (
          <MyChains
            board={board}
            chains={mine}
            roundNumber={roundNumber}
            emptyText="You didn't submit a chain this round."
            reviewed
            tracedId={traced?.chainId ?? null}
            onTrace={id => setTracedId(id === traced?.chainId
              ? null
              : id)}
          />
        )}
      </aside>
    </div>
  );
}

// `round-N:round-summary` (look from claudPoc/concept-chain/participant.html "Round N results"): the
// standings for both roles; the learner also gets the board and their chains.
export function RoundSummaryView({ state, roundNumber, participantId }: RoundSummaryViewProps) {
  if (participantId !== null)
    return <LearnerSummary state={state} roundNumber={roundNumber} participantId={participantId} />;
  return (
    <div className="col">
      <StandingsPanel state={state} roundNumber={roundNumber} participantId={null} />
    </div>
  );
}
