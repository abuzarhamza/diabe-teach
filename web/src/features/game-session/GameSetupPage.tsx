import type { FormEvent } from "react";
import type { CurriculumPackListItem } from "../../api/packs-api.ts";
import type { RoundTimers, RoundTimerSec } from "../../domain/game-setup.ts";
import { useId, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  DEFAULT_ROUND_TIMERS,
  includesSurvey,
  NEW_PACK_HINT,
  NEW_PACK_LINK,
  NO_PACKS_SENTENCE,
  NO_SURVEY_SENTENCE,
  NO_TIMER_LABEL,
  packSetupFacts,
  playablePacks,
  preselectedPackId,
  REQUESTED_PACK_UNUSABLE,
  requestedPackUnusable,
  ROUND_TIMER_MINUTES,
  roundTimerLabel,
  setupRefusalSentence,
  setupSummary,
} from "../../domain/game-setup.ts";
import { usePackList } from "../packs/pack-hooks.ts";
import { ErrorBanner } from "../shared/ErrorBanner.tsx";
import { useCreateClassroomGame } from "./session-hooks.ts";

// The select value for "No timer – I'll move them on" (timerConfig null).
const NO_TIMER = "none";

function timerValue(sec: RoundTimerSec): string {
  return sec === null
    ? NO_TIMER
    : String(sec);
}

function timerFromValue(value: string): RoundTimerSec {
  return value === NO_TIMER
    ? null
    : Number(value);
}

interface PackChoiceProps {
  pack: CurriculumPackListItem;
  checked: boolean;
  onChoose: (packId: string) => void;
}

// One topic to pick: its title names the radio; its board facts describe it.
function PackChoice({ pack, checked, onChoose }: PackChoiceProps) {
  const titleId = useId();
  const factsId = useId();
  return (
    <label className="pack choice">
      <input
        type="radio"
        name="packId"
        value={pack.id}
        checked={checked}
        aria-labelledby={titleId}
        aria-describedby={factsId}
        onChange={() => onChoose(pack.id)}
      />
      <span>
        <span className="nm">
          <span id={titleId}>{pack.title}</span>
          {pack.isSystemPack && <span className="tag">System Pack</span>}
        </span>
        <span className="by" id={factsId}>{packSetupFacts(pack)}</span>
      </span>
    </label>
  );
}

// The way to a new topic, shaped like a topic: a dashed tile after the list (or alone when there is none).
function NewPackTile() {
  return (
    <div className="packs newpack-row">
      <Link className="pack newpack" to="/packs/new">
        <span>
          <span className="nm">
            <span aria-hidden="true">+ </span>
            {NEW_PACK_LINK}
          </span>
          <span className="by">{NEW_PACK_HINT}</span>
        </span>
      </Link>
    </div>
  );
}

interface TimerFieldProps {
  label: string;
  value: RoundTimerSec;
  onChange: (sec: RoundTimerSec) => void;
}

function TimerField({ label, value, onChange }: TimerFieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={timerValue(value)} onChange={event => onChange(timerFromValue(event.target.value))}>
        {ROUND_TIMER_MINUTES.map(minutes => (
          <option key={minutes} value={String(minutes * 60)}>{roundTimerLabel(minutes * 60)}</option>
        ))}
        <option value={NO_TIMER}>{NO_TIMER_LABEL}</option>
      </select>
    </div>
  );
}

interface SurveyFieldProps {
  checked: boolean;
  // The chosen pack has no perception survey: the box is off and says why.
  disabled: boolean;
  onChange: (checked: boolean) => void;
}

// "Include a feedback survey": whether the game ends with the feedback survey after Round 2, or goes
// straight to Results.
function SurveyField({ checked, disabled, onChange }: SurveyFieldProps) {
  const noteId = useId();
  return (
    <div className="field">
      <label className="check">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-describedby={disabled
            ? noteId
            : undefined}
          onChange={event => onChange(event.target.checked)}
        />
        {" "}
        Include a feedback survey
      </label>
      {disabled && <p className="note" id={noteId}>{NO_SURVEY_SENTENCE}</p>}
    </div>
  );
}

// Game Setup (/setup; look from claudPoc/concept-chain/setup.html): pick a topic, set the two round timers,
// and start a Classroom Game. The other phases are always teacher-paced. On success the teacher lands on the
// game screen, where the Lobby shows the Room Code.
export function GameSetupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const packs = usePackList(false);
  // The pack the teacher picked; until they pick, the preselected one (?packId, or the only pack).
  const [chosenPackId, setChosenPackId] = useState<string | null>(null);
  const [timers, setTimers] = useState<RoundTimers>(DEFAULT_ROUND_TIMERS);
  // "Include a feedback survey" as the teacher left it; a pack without a survey overrides it (includesSurvey).
  const [wantsSurvey, setWantsSurvey] = useState(true);
  const create = useCreateClassroomGame({
    onSuccess: ({ seat }) => navigate(`/sessions/${encodeURIComponent(seat.sessionId)}`),
  });

  const refusalRef = useRef<HTMLDivElement>(null);
  // The pack the refused attempt asked for, so a 422 can name it even after the list changes.
  const [attemptedPack, setAttemptedPack] = useState<CurriculumPackListItem | null>(null);

  const requestedPackId = searchParams.get("packId");
  const playable = playablePacks(packs.data ?? []);
  const selectedPackId = chosenPackId ?? preselectedPackId(playable, requestedPackId);
  const selectedPack = playable.find(pack => pack.id === selectedPackId) ?? null;
  const packHasNoSurvey = selectedPack !== null && !selectedPack.hasPerceptionSurvey;
  const includeSurvey = selectedPack
    ? includesSurvey(selectedPack, wantsSurvey)
    : wantsSurvey;
  const noPacks = Boolean(packs.data) && playable.length === 0;
  // Until the teacher picks a topic, say why the link's pack is not chosen.
  const showRequestedRefusal = Boolean(packs.data) && !noPacks && chosenPackId === null
    && requestedPackUnusable(packs.data ?? [], requestedPackId);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPack || create.isPending)
      return;
    setAttemptedPack(selectedPack);
    create.mutate({ packId: selectedPack.id, timers, includeSurvey }, {
      // Every refusal takes focus, so a keyboard or screen-reader user lands on it (the banner is always
      // rendered). A missing pack also refetches the list, so it is no longer offered.
      onError: (error) => {
        refusalRef.current?.focus();
        if (error.code === "PACK_NOT_FOUND")
          void packs.refetch();
      },
    });
  }

  return (
    <div className="wrap">
      <header className="setup-head">
        <h2>Game setup</h2>
        <p className="note">Three steps and your class is playing.</p>
      </header>
      <form className="main" aria-label="Game setup" noValidate onSubmit={handleSubmit}>
        <div className="col">
          <section className="panel" aria-labelledby="setup-pack-heading">
            <h2 id="setup-pack-heading">
              <span className="step" aria-hidden="true">1</span>
              Pick a topic
            </h2>
            {packs.isPending && <p className="note">Loading the pack library…</p>}
            {showRequestedRefusal && <ErrorBanner sentence={REQUESTED_PACK_UNUSABLE} />}
            {noPacks && <p className="note">{NO_PACKS_SENTENCE}</p>}
            {packs.data && !noPacks && (
              <div className="packs" role="radiogroup" aria-labelledby="setup-pack-heading">
                {playable.map(pack => (
                  <PackChoice key={pack.id} pack={pack} checked={pack.id === selectedPackId} onChoose={setChosenPackId} />
                ))}
              </div>
            )}
            {/* Always in sight, next to the topics: a teacher who wants their own topic sees where to make it. */}
            {packs.data && <NewPackTile />}
            <ErrorBanner error={packs.error} />
          </section>
        </div>
        <aside className="col side">
          <section className="panel" aria-labelledby="setup-time-heading">
            <h2 id="setup-time-heading">
              <span className="step" aria-hidden="true">2</span>
              How long?
            </h2>
            <TimerField
              label="Building chains"
              value={timers.roundMappingSec}
              onChange={roundMappingSec => setTimers({ ...timers, roundMappingSec })}
            />
            <TimerField
              label="Reviewing chains"
              value={timers.roundAdjudicationSec}
              onChange={roundAdjudicationSec => setTimers({ ...timers, roundAdjudicationSec })}
            />
            <p className="note">Same times for both rounds.</p>
          </section>
          <section className="panel startp" aria-labelledby="setup-start-heading">
            <h2 id="setup-start-heading">
              <span className="step" aria-hidden="true">3</span>
              Start
            </h2>
            <SurveyField
              checked={includeSurvey}
              disabled={packHasNoSurvey}
              onChange={setWantsSurvey}
            />
            <p className="sum">{setupSummary(selectedPack, timers, includeSurvey)}</p>
            <button className="btn primary start" type="submit" disabled={!selectedPack || create.isPending}>Start game</button>
            <ErrorBanner
              ref={refusalRef}
              alert
              sentence={create.error
                ? setupRefusalSentence(create.error, attemptedPack)
                : null}
              error={create.error}
            />
            <p className="note">You'll get a room code to share with your class.</p>
          </section>
        </aside>
      </form>
    </div>
  );
}
