import type { ApiHttpError } from "../../../api/http-client.ts";
import type { CurriculumPackDetail } from "../../../api/packs-api.ts";
import type { CohortAnalyticsReport, PublicSessionState, RoundNeglectHeatmap } from "../../../api/sessions-api.ts";
import { Fragment } from "react";
import {
  classTopicsSentence,
  HEATMAP_KEY,
  heatmapIntensity,
  heatmapShade,
  isEmptyRound,
  learnersCountedSentence,
  missingClassMeanSentence,
  neglectCountPhrase,
  wholePercent,
} from "../../../domain/results-report.ts";
import { usePinnedPack } from "../../packs/pack-hooks.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useSessionAnalytics } from "../session-hooks.ts";

interface ClassStageProps {
  title: "Pretest" | "Posttest";
  figures: readonly { term: string; mean: number | null }[];
}

// One test's class means, labelled for a screen reader; a blank mean says no learner took that test.
function ClassStage({ title, figures }: ClassStageProps) {
  const taken = figures.every(f => f.mean !== null);
  return (
    <section className="stage" aria-label={title}>
      <h3>{title}</h3>
      {taken
        ? (
            <dl className="figures">
              {figures.map(f => (
                <Fragment key={f.term}>
                  <dt>{f.term}</dt>
                  <dd><b>{wholePercent(f.mean!)}</b></dd>
                </Fragment>
              ))}
            </dl>
          )
        : <p className="empty">{missingClassMeanSentence(title)}</p>}
    </section>
  );
}

// The class before and after: Pretest and Posttest means (the API has no Pretest wrong-guess or
// "I don't know" means), and who the numbers cover.
function ClassTests({ cohort }: { cohort: CohortAnalyticsReport }) {
  return (
    <section className="panel">
      <h2>The class before and after</h2>
      <p className="note">{learnersCountedSentence(cohort.participantCount)}</p>
      <div className="grid2">
        <ClassStage
          title="Pretest"
          figures={[
            { term: "Mean correct", mean: cohort.pretestCohortMeanPercentage },
          ]}
        />
        <ClassStage
          title="Posttest"
          figures={[
            { term: "Mean correct", mean: cohort.posttestCohortMeanPercentage },
            { term: "Mean wrong guesses", mean: cohort.posttestWrongGuessMeanPercentage },
            { term: "Mean \"I don't know\" answers", mean: cohort.posttestIDontKnowMeanPercentage },
          ]}
        />
      </div>
    </section>
  );
}

interface HeatmapTableProps {
  heatmap: RoundNeglectHeatmap;
  participantCount: number;
}

// One round's board as a table (row and column headers, so a screen reader reads it cell by cell), in
// ChainBoard's grid look. Each cell is shaded by the share of the class that never used its card.
function HeatmapTable({ heatmap, participantCount }: HeatmapTableProps) {
  const columns = Array.from({ length: heatmap.cols }, (_, c) => c + 1);
  return (
    <div className="heatmap-shell">
      <table className="heatmap">
        <caption>{`Round ${heatmap.roundNumber}`}</caption>
        <thead>
          <tr>
            <th scope="col" />
            {columns.map(c => <th key={c} scope="col">{`Column ${c}`}</th>)}
          </tr>
        </thead>
        <tbody>
          {heatmap.cells.map((row, r) => (
            // eslint-disable-next-line react/no-array-index-key -- a board row has no id but its position.
            <tr key={r}>
              <th scope="row">{`Row ${r + 1}`}</th>
              {row.map(cell => (
                <td
                  key={`${cell.row}:${cell.col}`}
                  className="tile"
                  data-shade={heatmapShade(heatmapIntensity(cell.neglectCount, participantCount))}
                >
                  <span className="heat-label">{cell.displayLabel}</span>
                  <span className="heat-count">{neglectCountPhrase(cell.neglectCount, participantCount)}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The Board Neglect Heatmap, one table per round with a board, and a key for the shading. A round no
// learner made a chain in says so instead of showing a fully shaded table (react-bug-batch 05).
function Heatmaps({ cohort }: { cohort: CohortAnalyticsReport }) {
  const heatmaps = cohort.roundNeglectHeatmaps;
  const anyPlayed = heatmaps.some(h => !isEmptyRound(h, cohort.participantCount));
  return (
    <section className="panel">
      <h2>Board Neglect Heatmap</h2>
      {heatmaps.length === 0
        ? <p className="empty">No board was dealt in this game.</p>
        : (
            <>
              {anyPlayed && (
                <>
                  <p className="note">
                    Each cell shows the keyword dealt there and how many learners never used it in a chain that
                    round. The darker the cell, the more of the class left it out.
                  </p>
                  <ul className="heat-key" aria-label="Key">
                    {HEATMAP_KEY.map(entry => (
                      <li key={entry.shade}>
                        <span className="heat-swatch tile" data-shade={entry.shade} aria-hidden="true" />
                        {entry.label}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {heatmaps.map(h => isEmptyRound(h, cohort.participantCount)
                ? <p key={h.roundNumber} className="empty">{`No learner made a chain in Round ${h.roundNumber}.`}</p>
                : <HeatmapTable key={h.roundNumber} heatmap={h} participantCount={cohort.participantCount} />)}
            </>
          )}
    </section>
  );
}

interface ClassReportProps {
  cohort: CohortAnalyticsReport;
  pack: CurriculumPackDetail | null;
}

function ClassReport({ cohort, pack }: ClassReportProps) {
  return (
    <>
      <ClassTests cohort={cohort} />
      <section className="panel">
        <h2>Chain Diversity Index</h2>
        <p>{classTopicsSentence(cohort.meanChainDiversityIndex, pack?.domains.length ?? null)}</p>
        <p className="note">The topics the class's approved chains crossed, on average. Only approved chains count.</p>
      </section>
      <Heatmaps cohort={cohort} />
    </>
  );
}

const RESULTS_ERROR_SENTENCE = "The class results couldn't be read just now. Trying again in a few seconds.";
const PACK_ERROR_SENTENCE = "The pack's topics couldn't be read, so topics are shown as a share.";

function resultsError(error: ApiHttpError | null): string | null {
  return error && RESULTS_ERROR_SENTENCE;
}

// `completed` for the instructor: the class Results (react-results 04), polled every 5 s like the learner's,
// since a late ruling or a learner leaving can still change them. No learner's own report is shown.
// "Start a new game" stays in the Shell, where the control bar was.
export function TeacherResultsView({ state }: { state: PublicSessionState }) {
  const analytics = useSessionAnalytics(state.sessionId);
  const pinned = usePinnedPack(state.packId, state.packVersion);
  const data = analytics.data;
  const ready = data?.role === "instructor" && !pinned.isPending;
  return (
    <div className="col results">
      <ErrorBanner error={analytics.error} sentence={resultsError(analytics.error)} />
      {pinned.error && <ErrorBanner error={pinned.error} sentence={PACK_ERROR_SENTENCE} />}
      {ready
        ? <ClassReport cohort={data.cohortSummary} pack={pinned.data ?? null} />
        : <p className="note" role="status">Working out the class results…</p>}
    </div>
  );
}
