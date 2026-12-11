import type { PublicSessionState } from "../../../api/sessions-api.ts";
import { PACK_READ_ERROR_SENTENCE } from "../../../domain/orientation.ts";
import { usePinnedPack } from "../../packs/pack-hooks.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { HowToPlayPanel } from "./HowToPlayPanel.tsx";
import { PracticeBoard } from "./PracticeBoard.tsx";
import { WorkedExamples } from "./WorkedExamples.tsx";

interface OrientationViewProps {
  state: PublicSessionState;
}

// Trial Orientation (`trial-orientation`): the same screen for the learner and the teacher, who projects
// it. It reads the exact Pack Version the game uses (usePinnedPack) for the rules.
export function OrientationView({ state }: OrientationViewProps) {
  const pinned = usePinnedPack(state.packId, state.packVersion);
  return (
    <>
      {pinned.error && <ErrorBanner error={pinned.error} sentence={PACK_READ_ERROR_SENTENCE} />}
      <HowToPlayPanel boardConfig={pinned.data?.boardConfig ?? null} tag="Trial round" solo={state.mode === "solo"} />
      {pinned.data && <WorkedExamples pack={pinned.data} />}
      {pinned.data && <PracticeBoard pack={pinned.data} sessionId={state.sessionId} />}
    </>
  );
}
