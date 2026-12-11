import type { ApiHttpError } from "../../../api/http-client.ts";
import type { CurriculumPackDetail } from "../../../api/packs-api.ts";
import type { AssessmentStageSummary, CohortAnalyticsReport, LearnerMetacognitiveReport, PublicSessionState } from "../../../api/sessions-api.ts";
import {
  calibrationRatio,
  calibrationSentence,
  classAveragePercent,
  classTopicsSentence,
  neglectedByDomain,
  signedPoints,
  testState,
  testStateSentence,
  topicsSentence,
  wholePercent,
} from "../../../domain/results-report.ts";
import { usePinnedPack } from "../../packs/pack-hooks.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useSessionAnalytics } from "../session-hooks.ts";

interface LearnerResultsViewProps {
  state: PublicSessionState;
  participantId: string | null;
}

interface StageCardProps {
  title: string;
  stage: AssessmentStageSummary | null;
  // The class mean correct %, and for the Posttest its wrong-guess and "I don't know" means (the API
  // has no Pretest means for those). Not given in Solo Practice, which has no class.
  classCorrect?: number | null;
  classWrong?: number | null;
  classIDontKnow?: number | null;
}

function countOf(count: number, total: number, percentage: number): string {
  return `${count} of ${total} (${wholePercent(percentage)})`;
}

// One test, its numbers labelled for a screen reader (a description list), class averages beside them
// (when given).
function StageCard({ title, stage, classCorrect, classWrong, classIDontKnow }: StageCardProps) {
  return (
    <section className="stage" aria-label={title}>
      <h3>{title}</h3>
      {stage
        ? (
            <>
              <dl className="figures">
                <dt>Correct</dt>
                <dd>
                  <b>{wholePercent(stage.correctPercentage)}</b>
                  {classCorrect !== undefined && <span className="note">{classAveragePercent(classCorrect)}</span>}
                </dd>
                <dt>Wrong guesses</dt>
                <dd>
                  <b>{countOf(stage.wrongGuessCount, stage.totalQuestions, stage.wrongGuessPercentage)}</b>
                  {classWrong !== undefined && <span className="note">{classAveragePercent(classWrong)}</span>}
                </dd>
                <dt>"I don't know" answers</dt>
                <dd>
                  <b>{countOf(stage.iDontKnowCount, stage.totalQuestions, stage.iDontKnowPercentage)}</b>
                  {classIDontKnow !== undefined && <span className="note">{classAveragePercent(classIDontKnow)}</span>}
                </dd>
                <dt>Uncertainty Calibration</dt>
                <dd><b>{calibrationRatio(stage.uncertaintyCalibrationRatio)}</b></dd>
              </dl>
              <p className="note">{calibrationSentence(stage)}</p>
            </>
          )
        : <p className="empty">Not taken.</p>}
    </section>
  );
}

interface TestsPanelProps {
  report: LearnerMetacognitiveReport;
  cohort: CohortAnalyticsReport;
  pack: CurriculumPackDetail | null;
  // Solo Practice: a cohort of one, so no class averages (they would repeat the player's own numbers).
  solo: boolean;
}

// Pretest and Posttest side by side, then the change between them. Each missing-test state says so in a
// sentence; a pack with no assessment shows only that sentence.
function TestsPanel({ report, cohort, pack, solo }: TestsPanelProps) {
  const questionCount = pack
    ? pack.assessmentInstrument?.questions.length ?? 0
    : null;
  const tests = testState(report, questionCount);
  const showStages = tests === "both" || tests === "pretest-only";
  return (
    <section className="panel">
      <h2>Pretest and Posttest</h2>
      <p className="note">{testStateSentence(tests)}</p>
      {showStages && (
        <div className="grid2">
          {solo
            ? (
                <>
                  <StageCard title="Pretest" stage={report.pretest} />
                  <StageCard title="Posttest" stage={report.posttest} />
                </>
              )
            : (
                <>
                  <StageCard title="Pretest" stage={report.pretest} classCorrect={cohort.pretestCohortMeanPercentage} />
                  <StageCard
                    title="Posttest"
                    stage={report.posttest}
                    classCorrect={cohort.posttestCohortMeanPercentage}
                    classWrong={cohort.posttestWrongGuessMeanPercentage}
                    classIDontKnow={cohort.posttestIDontKnowMeanPercentage}
                  />
                </>
              )}
        </div>
      )}
      {report.knowledgeGainDelta !== null && report.guessingReductionDelta !== null && (
        <section className="stage" aria-label="The change">
          <h3>The change</h3>
          <dl className="figures">
            <dt>Knowledge gain</dt>
            <dd>
              <b>{signedPoints(report.knowledgeGainDelta)}</b>
              <span className="note">Posttest correct minus Pretest correct</span>
            </dd>
            <dt>Guessing reduction</dt>
            <dd>
              <b>{signedPoints(report.guessingReductionDelta)}</b>
              <span className="note">Pretest wrong guesses minus Posttest wrong guesses</span>
            </dd>
          </dl>
        </section>
      )}
    </section>
  );
}

interface ReportProps {
  report: LearnerMetacognitiveReport;
  cohort: CohortAnalyticsReport;
  pack: CurriculumPackDetail | null;
  solo: boolean;
}

// The learner's own report: tests, topics crossed, keywords never used. No heatmap, no classmate's data, and
// in Solo Practice no class averages.
function Report({ report, cohort, pack, solo }: ReportProps) {
  const domainCount = pack?.domains.length ?? null;
  const groups = neglectedByDomain(report.neglectedKeywordIds, pack);
  return (
    <>
      <TestsPanel report={report} cohort={cohort} pack={pack} solo={solo} />
      <section className="panel">
        <h2>Chain Diversity Index</h2>
        <p>{topicsSentence(report.chainDiversityIndex, domainCount)}</p>
        {!solo && <p className="note">{classTopicsSentence(cohort.meanChainDiversityIndex, domainCount)}</p>}
      </section>
      <section className="panel">
        <h2>Keywords you never used</h2>
        {groups.length > 0
          ? (
              <>
                <p className="note">No chain of yours used these keywords. They are worth revising.</p>
                {groups.map(group => (
                  <section key={group.domainId ?? ""} className="card-group" aria-label={group.label}>
                    <h3>{group.label}</h3>
                    <ul className="roster">
                      {group.keywords.map(k => <li key={k.id}>{k.label}</li>)}
                    </ul>
                  </section>
                ))}
              </>
            )
          : (
              <p className="empty">
                {cohort.roundNeglectHeatmaps.length === 0
                  ? "No board was dealt in this game, so there are no keywords to list."
                  : "You used every keyword on the board in a chain. Well done!"}
              </p>
            )}
      </section>
    </>
  );
}

const RESULTS_ERROR_SENTENCE = "Your results couldn't be read just now. Trying again in a few seconds.";
const PACK_ERROR_SENTENCE = "The pack's keyword names couldn't be read, so keywords are shown by their ids.";

function resultsError(error: ApiHttpError | null): string | null {
  return error && RESULTS_ERROR_SENTENCE;
}

// `completed` for a learner: their own Results (react-results 03), polled every 5 s, since a late ruling or
// a learner leaving can still change the numbers. Names come from the Pack Version the game was played
// with. A learner who left still sees their report; it is no longer in the class averages. The Solo Practice
// player sees the same report without class averages (react-solo 04).
export function LearnerResultsView({ state, participantId }: LearnerResultsViewProps) {
  const analytics = useSessionAnalytics(state.sessionId);
  const pinned = usePinnedPack(state.packId, state.packVersion);
  const data = analytics.data;
  const left = state.participants.some(p => p.participantId === participantId && p.leftAt !== null);
  const ready = data?.role === "participant" && !pinned.isPending;
  return (
    <div className="col results">
      <ErrorBanner error={analytics.error} sentence={resultsError(analytics.error)} />
      {pinned.error && <ErrorBanner error={pinned.error} sentence={PACK_ERROR_SENTENCE} />}
      {left && <p className="note">You left the game, so your numbers are not in the class averages.</p>}
      {ready
        ? <Report report={data.participantReport} cohort={data.cohortSummary} pack={pinned.data ?? null} solo={state.mode === "solo"} />
        : <p className="note" role="status">Working out your results…</p>}
    </div>
  );
}
