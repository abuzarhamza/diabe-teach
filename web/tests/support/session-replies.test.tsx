import type { PhaseIdentifier, SessionRole } from "../../src/domain/session-phase.ts";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "./fake-fetch.ts";
import { renderApp } from "./render-app.tsx";
import { asha, seatIn } from "./session-fixtures.ts";
import { sessionScreenReplies } from "./session-replies.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

// Opens /sessions/ses_1 in `phase` with a `role` seat over the helper's replies, and returns the
// distinct "METHOD /path" routes the screen has requested so far.
function openScreen(phase: PhaseIdentifier, role: SessionRole): () => string[] {
  seatIn("ses_1", role, role === "participant"
    ? asha
    : null);
  const requests = installFakeFetch(sessionScreenReplies(phase, role));
  renderApp("/sessions/ses_1");
  return () => [
    ...new Set(requests.map(r => `${r.method} ${r.path}`)),
  ].sort();
}

const STATE = "GET /api/v1/sessions/ses_1";
const PINNED_PACK = "GET /api/v1/packs/diabe-teach/versions/1.0.0";

describe("sessionScreenReplies: exactly the replies a session screen requests", () => {
  it.each<[PhaseIdentifier, SessionRole, string[]]>([
    [
      "pretest",
      "participant",
      [STATE, PINNED_PACK],
    ],
    [
      "pretest",
      "instructor",
      [STATE, PINNED_PACK],
    ],
    [
      "trial-orientation",
      "participant",
      [STATE, PINNED_PACK],
    ],
    [
      "trial-orientation",
      "instructor",
      [STATE, PINNED_PACK],
    ],
    [
      "pretest",
      "solo",
      [STATE],
    ],
    [
      "trial-orientation",
      "solo",
      [STATE, PINNED_PACK],
    ],
    [
      "round-1:chain-mapping",
      "participant",
      [STATE, `${STATE}/rounds/1/chains`],
    ],
    [
      "round-1:chain-mapping",
      "instructor",
      [STATE, `${STATE}/rounds/1/chains`],
    ],
    [
      "round-1:peer-adjudication",
      "participant",
      [STATE, `${STATE}/rounds/1/chains`],
    ],
    [
      "round-1:peer-adjudication",
      "instructor",
      [STATE, `${STATE}/rounds/1/chains`],
    ],
    [
      "round-1:round-summary",
      "instructor",
      [STATE, `${STATE}/rounds/1/chains`, `${STATE}/rounds/1/standings`],
    ],
    [
      "round-2:chain-mapping",
      "participant",
      [STATE, `${STATE}/rounds/2/chains`],
    ],
    [
      "round-2:peer-adjudication",
      "instructor",
      [STATE, `${STATE}/rounds/2/chains`],
    ],
    [
      "round-2:round-summary",
      "participant",
      [STATE, `${STATE}/rounds/2/chains`, `${STATE}/rounds/2/standings`],
    ],
    [
      "posttest",
      "participant",
      [STATE],
    ],
    [
      "feedback-survey",
      "participant",
      [STATE, PINNED_PACK],
    ],
    [
      "feedback-survey",
      "instructor",
      [STATE, PINNED_PACK],
    ],
    [
      "completed",
      "participant",
      [STATE, `${STATE}/analytics`, PINNED_PACK],
    ],
    [
      "completed",
      "instructor",
      [STATE, `${STATE}/analytics`, PINNED_PACK],
    ],
    [
      "completed",
      "solo",
      [STATE, `${STATE}/analytics`, PINNED_PACK],
    ],
  ])("in %s for a %s seat", async (phase, role, routes) => {
    const requested = openScreen(phase, role);

    await screen.findByTitle(/^Step /);
    await waitFor(() => expect(requested()).toEqual([...routes].sort()));
    expect(Object.keys(sessionScreenReplies(phase, role)).sort()).toEqual([...routes].sort());
  });
});
