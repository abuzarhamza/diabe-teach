import type { PublicSessionState } from "../../../api/sessions-api.ts";
import { standingsTable, winnerLine } from "../../../domain/round-standings.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useRoundStandings } from "../session-hooks.ts";

interface RoundSummaryViewProps {
  state: PublicSessionState;
  roundNumber: number;
  // The learner's own participantId; null for the teacher.
  participantId: string | null;
}

const STANDINGS_ERROR_SENTENCE = "The standings couldn't be read just now. Trying again in a few seconds.";

// `round-N:round-summary` for both roles (look from claudPoc/concept-chain/participant.html "Round N
// results"): every learner in the session, ranked by the paper's rule, polled every 2 s so a late ruling
// still shows. The winner line heads the panel, so a screen reader reaches it before the table.
export function RoundSummaryView({ state, roundNumber, participantId }: RoundSummaryViewProps) {
  const query = useRoundStandings(state.sessionId, roundNumber);
  const rows = query.data
    ? standingsTable(query.data.standings, state.participants)
    : null;
  return (
    <div className="col">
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
    </div>
  );
}
