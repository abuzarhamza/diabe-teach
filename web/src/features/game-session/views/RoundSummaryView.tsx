import type { PublicSessionState, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import { useState } from "react";
import { isRuled } from "../../../domain/adjudication.ts";
import { standingsTable, toCheckCounts, winnerLine } from "../../../domain/round-standings.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useRoundChains, useRoundStandings } from "../session-hooks.ts";
import { ChainBoard } from "./ChainBoard.tsx";
import { ChainCard } from "./ChainCard.tsx";
import { MyChains } from "./ChainMappingView.tsx";
import { PeerVotes } from "./TeacherReviewPanel.tsx";

interface RoundSummaryViewProps {
  state: PublicSessionState;
  roundNumber: number;
  // The learner's own participantId; null for the teacher.
  participantId: string | null;
  // The Solo Practice player: their chains show their own ruling, not the class's votes.
  solo?: boolean;
}

interface StandingsPanelProps extends RoundSummaryViewProps {
  // The teacher's To check column: per learner, the chains still pending review and unlocked (absent = 0).
  toCheck?: ReadonlyMap<string, number>;
}

const STANDINGS_ERROR_SENTENCE = "The standings couldn't be read just now. Trying again in a few seconds.";

// The round's standings for both roles: every learner in the session, ranked by the paper's rule, polled
// every 2 s so a late ruling still shows. The winner line heads the panel, so a screen reader reaches it
// before the table.
function StandingsPanel({ state, roundNumber, participantId, toCheck }: StandingsPanelProps) {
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
                      {toCheck && <th scope="col">To check</th>}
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
                          {toCheck && <td>{toCheck.get(row.participantId) ?? 0}</td>}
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
  solo: boolean;
}

// The learner's summary: the standings, the round's board read-only, and their own chains for the round
// with the class tally, the vote comments and the teacher's feedback, each traceable on the board. Review is
// over, so there are no vote controls. The traced chain is a chain id, so a chain gone from the list traces
// nothing.
function LearnerSummary({ state, roundNumber, participantId, solo }: LearnerSummaryProps) {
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
            reviewed={solo
              ? "self"
              : "class"}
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

// "N chains were never checked, so they don't count." for the teacher, when any chain of the round was
// left pending review and unlocked; empty otherwise.
function uncheckedNote(count: number): string {
  if (count === 0)
    return "";
  return count === 1
    ? "1 chain was never checked, so it doesn't count."
    : `${count} chains were never checked, so they don't count.`;
}

interface TeacherSummaryProps {
  state: PublicSessionState;
  roundNumber: number;
}

// The teacher's ruling on a chain, read-only (review is over): "Your ruling: Approved — feedback", locked.
function SummaryRuling({ chain }: { chain: SubmittedChainListItem }) {
  const verdict = chain.verdict;
  if (!isRuled(chain) || !verdict)
    return null;
  return (
    <p className="ruling">
      <span role="img" aria-label="Locked">🔒</span>
      {" "}
      <span>
        {`Your ruling: ${verdict.isApproved ? "Approved" : "Not approved"}${verdict.feedback
          ? ` — ${verdict.feedback}`
          : ""}`}
      </span>
    </p>
  );
}

// The teacher's summary: the standings with a To check column, a polite note on the chains never checked
// (they don't count towards the standings), the round's board read-only, and "Chains this round": every
// chain in submission order with its peer votes and ruling, each traceable on the board. There is no ruling
// form or filter, so the result the teacher announces can't shift. The traced chain is a chain id, so a
// chain gone from the list traces nothing.
function TeacherSummary({ state, roundNumber }: TeacherSummaryProps) {
  const [tracedId, setTracedId] = useState<string | null>(null);
  const query = useRoundChains(state.sessionId, roundNumber);
  const chains = [
    ...(query.data?.chains ?? []),
  ].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const toCheck = toCheckCounts(chains);
  const unchecked = [
    ...toCheck.values(),
  ].reduce((sum, n) => sum + n, 0);
  const traced = chains.find(c => c.chainId === tracedId) ?? null;
  const board = state.activeBoard;
  return (
    <div className="main">
      <div className="col">
        <StandingsPanel state={state} roundNumber={roundNumber} participantId={null} toCheck={toCheck} />
        <p className="note" aria-live="polite">{uncheckedNote(unchecked)}</p>
        {board && (
          <>
            <p className="note" aria-live="polite">
              {traced
                ? `Showing ${traced.participantDisplayName}'s chain`
                : `Round ${roundNumber} · select a chain to trace it`}
            </p>
            <ChainBoard board={board} path={traced?.path ?? []} />
          </>
        )}
      </div>
      <aside className="col">
        {board && (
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
                      onTrace={() => setTracedId(chain.chainId === traced?.chainId
                        ? null
                        : chain.chainId)}
                    >
                      <PeerVotes chain={chain} />
                      <SummaryRuling chain={chain} />
                    </ChainCard>
                  ))
                : <p className="empty">No chains were submitted this round.</p>}
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}

// `round-N:round-summary` (look from claudPoc/concept-chain/participant.html "Round N results"): the
// standings for both roles; the learner also gets the board and their chains.
export function RoundSummaryView({ state, roundNumber, participantId, solo = false }: RoundSummaryViewProps) {
  if (participantId !== null)
    return <LearnerSummary state={state} roundNumber={roundNumber} participantId={participantId} solo={solo} />;
  return <TeacherSummary state={state} roundNumber={roundNumber} />;
}
