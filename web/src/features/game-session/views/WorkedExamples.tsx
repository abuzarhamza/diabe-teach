import type { CurriculumPackDetail } from "../../../api/packs-api.ts";
import { useState } from "react";
import { brokenStep, calibrationBoard, NO_EXAMPLES_SENTENCE } from "../../../domain/orientation.ts";
import { ChainBoard } from "./ChainBoard.tsx";

interface WorkedExamplesProps {
  // The pinned pack: its Calibration Examples, its cards (for the labels) and its calibration board.
  pack: CurriculumPackDetail;
}

// Worked examples (Trial Orientation): the pack's Calibration Examples, each a card with its title, "Valid"
// or "Not valid", the chain as "A → B → C" and its story. "Show on board" traces one on the pack's fixed
// calibration board, shown read-only. A pack with no examples, or no calibration board to trace them on,
// gets a note instead. An invalid example also shows its reason, and its first step whose
// cards don't touch is named in text and marked on the board, so colour is never the only cue.
export function WorkedExamples({ pack }: WorkedExamplesProps) {
  const [tracedId, setTracedId] = useState<string | null>(null);
  const board = calibrationBoard(pack);
  const examples = pack.adjudicationRubric.calibrationExamples;
  const traced = examples.find(example => example.id === tracedId) ?? null;
  const tracedBreak = traced
    ? brokenStep(traced.path)
    : null;
  const labels = new Map(pack.cards.map(card => [card.id, card.displayLabel]));
  if (!board || examples.length === 0) {
    return (
      <section className="panel" aria-labelledby="worked-examples-heading">
        <h2 id="worked-examples-heading">Worked examples</h2>
        <p className="empty">{NO_EXAMPLES_SENTENCE}</p>
      </section>
    );
  }
  return (
    <section className="panel" aria-labelledby="worked-examples-heading">
      <h2 id="worked-examples-heading">Worked examples</h2>
      <div className="main">
        <div className="col">
          <p className="note" role="status">
            {traceNote(traced?.title ?? null, tracedBreak)}
          </p>
          <ChainBoard board={board} path={traced?.path ?? []} label="Calibration board" brokenStep={tracedBreak} />
        </div>
        <div className="col">
          {examples.map(example => (
            <article
              key={example.id}
              className={[
                "chain",
                example.isValid
                  ? "valid"
                  : "invalid",
                example.id === tracedId && "sel",
              ].filter(Boolean).join(" ")}
            >
              <h3>{example.title}</h3>
              <span className={example.isValid
                ? "tag good"
                : "tag bad"}
              >
                {example.isValid
                  ? "Valid"
                  : "Not valid"}
              </span>
              <p className="text">{example.keywordIds.map(id => labels.get(id) ?? id).join(" → ")}</p>
              <p className="story">{example.narrativeExplanation}</p>
              {!example.isValid && <ExampleBreak reason={example.invalidReason} step={brokenStep(example.path)} />}
              <div className="row">
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setTracedId(example.id === tracedId
                    ? null
                    : example.id)}
                >
                  {example.id === tracedId
                    ? "Hide on board"
                    : "Show on board"}
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// "Step 2 → 3 doesn't touch" for pair 1 of a path.
function brokenStepWords(index: number): string {
  return `Step ${index + 1} → ${index + 2} doesn't touch`;
}

// The polite note above the board: what it shows and, for an invalid example, its broken step.
function traceNote(title: string | null, step: number | null): string {
  if (title === null)
    return "Pick an example to see it on the board";
  if (step === null)
    return `Showing "${title}"`;
  return `Showing "${title}": ${brokenStepWords(step).toLowerCase()}`;
}

// Why an invalid example is invalid: the pack's reason, and the step that breaks the touching rule.
function ExampleBreak({ reason, step }: { reason: string | null; step: number | null }) {
  return (
    <>
      {reason && <p className="feedback">{reason}</p>}
      {step !== null && <p className="status invalid">{brokenStepWords(step)}</p>}
    </>
  );
}
