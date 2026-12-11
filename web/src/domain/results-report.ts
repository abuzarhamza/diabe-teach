// Results wording and arithmetic (react-results 03 and 04), from getSessionAnalytics: whole percentages
// and signed point changes, the sentence for each test state, the Uncertainty Calibration sentence, the
// topics a learner's approved chains crossed (the Chain Diversity Index), the neglected keywords grouped
// by Semantic Domain, and the Board Neglect Heatmap's shading. The words follow GLOSSARY.md and avoid its
// _Avoid_ terms ("test score", "guessing rate", "confidence score", "unused card list").

// docs/api/openapi.yaml AssessmentStageSummary, as far as Results reads it.
export interface StageSummaryLike {
  totalQuestions: number;
  correctCount: number;
  wrongGuessCount: number;
  iDontKnowCount: number;
  correctPercentage: number;
  wrongGuessPercentage: number;
  iDontKnowPercentage: number;
  uncertaintyCalibrationRatio: number;
}

export interface TestStagesLike {
  pretest: StageSummaryLike | null;
  posttest: StageSummaryLike | null;
}

// A percentage (0–100) rounded to a whole number: "67%".
export function wholePercent(percentage: number): string {
  return `${roundWhole(percentage)}%`;
}

// A change in percentage points, rounded and signed: "+20 points", "−5 points", "+1 point", "0 points".
export function signedPoints(delta: number): string {
  const points = roundWhole(delta);
  const unit = Math.abs(points) === 1
    ? "point"
    : "points";
  if (points > 0)
    return `+${points} ${unit}`;
  if (points < 0)
    return `−${-points} ${unit}`;
  return `0 ${unit}`;
}

// A class average percentage, or the words for none ("No class average yet").
export function classAveragePercent(mean: number | null): string {
  return mean === null
    ? "No class average yet"
    : `Class average ${wholePercent(mean)}`;
}

// The Uncertainty Calibration ratio (0..1) with two decimals: "0.67".
export function calibrationRatio(ratio: number): string {
  return ratio.toFixed(2);
}

// One sentence explaining a stage's Uncertainty Calibration ratio.
export function calibrationSentence(stage: StageSummaryLike): string {
  const missed = stage.iDontKnowCount + stage.wrongGuessCount;
  if (missed === 0)
    return "You made no wrong guesses, so your Uncertainty Calibration is the full 1.00.";
  return `Of the ${missed} ${missed === 1
    ? "answer"
    : "answers"} you didn't get right, you said "I don't know" for ${stage.iDontKnowCount} instead of guessing: the closer to 1.00, the better you spot what you don't know yet.`;
}

export type TestState = "no-assessment" | "no-pretest" | "pretest-only" | "both";

// Which tests the learner took. A pack with no questions (`totalQuestions === 0`, or no question in the
// pinned pack when no stage was taken) has no tests at all. A Posttest without a Pretest cannot exist (the
// server refuses it), so a missing Pretest means no test was taken.
export function testState(report: TestStagesLike, packQuestionCount: number | null): TestState {
  const taken = [report.pretest, report.posttest].filter(s => s !== null);
  if (taken.some(s => s.totalQuestions === 0) || (taken.length === 0 && packQuestionCount === 0))
    return "no-assessment";
  if (!report.pretest)
    return "no-pretest";
  if (!report.posttest)
    return "pretest-only";
  return "both";
}

const TEST_STATE_SENTENCES: Record<TestState, string> = {
  "no-assessment": "This pack has no Pretest or Posttest, so there are no test results to show.",
  "no-pretest": "You didn't take the Pretest, so there are no test results to show.",
  "pretest-only": "Only the Pretest was taken, so there's no change to show yet.",
  "both": "Here is how your Posttest compares with your Pretest.",
};

export function testStateSentence(state: TestState): string {
  return TEST_STATE_SENTENCES[state];
}

export interface TopicsCrossed {
  crossed: number;
  total: number;
}

// The Chain Diversity Index (0..1, distinct Semantic Domains crossed ÷ the pack's domain count) back as
// "N of M topics", with M the pinned pack's domain count.
export function topicsCrossed(index: number, domainCount: number): TopicsCrossed {
  return {
    crossed: Math.min(domainCount, Math.max(0, roundWhole(index * domainCount))),
    total: domainCount,
  };
}

// "Your approved chains crossed 3 of 7 topics." With an index of 0, it says only approved chains count.
// Without the pack (it could not be read) the index is given as a share of the topics.
export function topicsSentence(index: number, domainCount: number | null): string {
  const share = domainCount === null
    ? `${wholePercent(index * 100)} of the pack's topics`
    : topicsPhrase(topicsCrossed(index, domainCount));
  const sentence = `Your approved chains crossed ${share}.`;
  return index > 0
    ? sentence
    : `${sentence} Only approved chains count: a chain still to check or not approved crosses none.`;
}

// The class mean Chain Diversity Index the same way: "Class average 2 of 7 topics".
export function classTopicsSentence(meanIndex: number, domainCount: number | null): string {
  return domainCount === null
    ? `Class average ${wholePercent(meanIndex * 100)} of the pack's topics`
    : `Class average ${topicsPhrase(topicsCrossed(meanIndex, domainCount))}`;
}

function topicsPhrase({ crossed, total }: TopicsCrossed): string {
  return `${crossed} of ${total} ${total === 1
    ? "topic"
    : "topics"}`;
}

export interface PackNamesLike {
  domains: readonly { id: string; label: string }[];
  cards: readonly { id: string; displayLabel: string; domainId: string }[];
}

export interface NeglectedKeyword {
  id: string;
  label: string;
}

export interface NeglectedDomainGroup {
  // The Semantic Domain's id, or null for keywords the pack doesn't know.
  domainId: string | null;
  label: string;
  keywords: NeglectedKeyword[];
}

export const UNKNOWN_DOMAIN_LABEL = "Other keywords";

// The neglected Keyword Card ids grouped by Semantic Domain, with labels from the pinned Pack Version:
// groups in the pack's domain order, keywords in the report's order. An id the pack doesn't know (or
// every id, without the pack) is shown as the id itself in a last "Other keywords" group, so nothing is
// dropped.
export function neglectedByDomain(ids: readonly string[], pack: PackNamesLike | null): NeglectedDomainGroup[] {
  const cards = new Map((pack?.cards ?? []).map(card => [card.id, card]));
  const domains = pack?.domains ?? [];
  const byDomain = new Map<string | null, NeglectedKeyword[]>();
  for (const id of ids) {
    const card = cards.get(id);
    const domainId = card && domains.some(d => d.id === card.domainId)
      ? card.domainId
      : null;
    const keywords = byDomain.get(domainId) ?? [];
    keywords.push({ id, label: card?.displayLabel ?? id });
    byDomain.set(domainId, keywords);
  }
  const groups: NeglectedDomainGroup[] = domains
    .filter(d => byDomain.has(d.id))
    .map(d => ({
      domainId: d.id,
      label: d.label,
      keywords: byDomain.get(d.id)!,
    }));
  const unknown = byDomain.get(null);
  if (unknown)
    groups.push({ domainId: null, label: UNKNOWN_DOMAIN_LABEL, keywords: unknown });
  return groups;
}

// The share of the class (0..1) that never used a heatmap cell's card: neglectCount ÷ participantCount,
// clamped, and 0 when no learner is counted.
export function heatmapIntensity(neglectCount: number, participantCount: number): number {
  if (participantCount <= 0)
    return 0;
  return Math.min(1, Math.max(0, neglectCount / participantCount));
}

export const HEATMAP_SHADE_STEPS = 4;

// The shading step of an intensity: 0 for none, then 1..4 by quarters (4 = the whole class).
export function heatmapShade(intensity: number): number {
  return Math.min(HEATMAP_SHADE_STEPS, Math.max(0, Math.ceil(intensity * HEATMAP_SHADE_STEPS)));
}

// A round no counted learner made a chain in: every cell's card went unused by the whole cohort
// (react-bug-batch 05). With no learner counted, nobody made a chain either.
export function isEmptyRound(heatmap: { cells: readonly (readonly { neglectCount: number }[])[] }, participantCount: number): boolean {
  return heatmap.cells.every(row => row.every(cell => cell.neglectCount === participantCount));
}

// The words for each shading step, for the heatmap's key (step 0 = no learner neglected the card).
export const HEATMAP_KEY: readonly { shade: number; label: string }[] = [
  { shade: 0, label: "Every learner used it" },
  { shade: 1, label: "Up to a quarter never used it" },
  { shade: 2, label: "Up to half never used it" },
  { shade: 3, label: "Up to three quarters never used it" },
  { shade: 4, label: "More than three quarters never used it" },
];

// A heatmap cell's count: "4 of 6" learners never used the card.
export function neglectCountPhrase(neglectCount: number, participantCount: number): string {
  return `${neglectCount} of ${participantCount}`;
}

// Who the class numbers cover: the cohort is the learners still in the game.
export function learnersCountedSentence(participantCount: number): string {
  const who = participantCount === 0
    ? "no learners yet"
    : `${participantCount} ${participantCount === 1
      ? "learner"
      : "learners"}`;
  return `Covers ${who}. Learners who left the game aren't counted.`;
}

// Why a class mean is blank: no counted learner took that test.
export function missingClassMeanSentence(test: "Pretest" | "Posttest"): string {
  return `No learner took the ${test}.`;
}

// Math.round, without a "-0".
function roundWhole(value: number): number {
  return Math.round(value) || 0;
}
