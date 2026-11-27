import type { FormEvent } from "react";
import type { CurriculumPackListItem } from "../../api/packs-api.ts";
import type { RoundTimers, RoundTimerSec } from "../../domain/game-setup.ts";
import { useId, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  DEFAULT_ROUND_TIMERS,
  NO_TIMER_LABEL,
  packSetupFacts,
  playablePacks,
  preselectedPackId,
  ROUND_TIMER_MINUTES,
  roundTimerLabel,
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
  const create = useCreateClassroomGame({
    onSuccess: ({ seat }) => navigate(`/sessions/${encodeURIComponent(seat.sessionId)}`),
  });

  const playable = playablePacks(packs.data ?? []);
  const selectedPackId = chosenPackId ?? preselectedPackId(playable, searchParams.get("packId"));
  const selectedPack = playable.find(pack => pack.id === selectedPackId) ?? null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPack || create.isPending)
      return;
    create.mutate({ packId: selectedPack.id, timers });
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
            {packs.data && (
              <div className="packs" role="radiogroup" aria-labelledby="setup-pack-heading">
                {playable.map(pack => (
                  <PackChoice key={pack.id} pack={pack} checked={pack.id === selectedPackId} onChoose={setChosenPackId} />
                ))}
              </div>
            )}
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
            <p className="sum">{setupSummary(selectedPack, timers)}</p>
            <button className="btn primary start" type="submit" disabled={!selectedPack || create.isPending}>Start game</button>
            <ErrorBanner error={create.error} />
            <p className="note">You'll get a room code to share with your class.</p>
          </section>
        </aside>
      </form>
    </div>
  );
}
