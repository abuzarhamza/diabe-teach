// Solo Practice from /login (react-solo spec): one learner plays a whole game alone, anonymously
// (ADR-0007). Pure rules: no React, no fetch, no storage.

import type { ApiRefusal } from "./login-errors.ts";
import { NETWORK_ERROR_SENTENCE } from "./login-errors.ts";

// The built-in pack every Solo Practice game plays (src/domain/curriculum-pack/diabe-teach-pack.ts).
export const SOLO_PRACTICE_PACK_ID = "diabe-teach";

// docs/api/openapi.yaml CreateSessionRequest for Solo Practice: the built-in pack, every phase self-paced
// (an explicit null: a field left out would get the server's 15–20 minute default), and no feedback survey.
// `adjudicationMode` is required but never read by the server. The name is trimmed, and left out when
// blank, so the server calls the player "Player".
export function soloPracticeRequest(displayName: string) {
  const name = displayName.trim();
  return {
    mode: "solo" as const,
    packId: SOLO_PRACTICE_PACK_ID,
    adjudicationMode: "peer-instructor" as const,
    timerConfig: {
      pretestSec: null,
      trialOrientationSec: null,
      roundMappingSec: null,
      roundAdjudicationSec: null,
      posttestSec: null,
      feedbackSurveySec: null,
    },
    includeSurvey: false,
    ...(name && { creatorDisplayName: name }),
  };
}

export const COULD_NOT_START_SOLO = "Couldn't start Solo Practice. Try again.";

// The sentence for a refused Start Solo Practice: no network, or anything else the server refused (the
// learner chose nothing that could be wrong, so the sentence only asks them to try again).
export function soloRefusalSentence(refusal: ApiRefusal): string {
  return refusal.code === "NETWORK_ERROR"
    ? NETWORK_ERROR_SENTENCE
    : COULD_NOT_START_SOLO;
}
