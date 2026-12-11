// The learner's Quick Join form (react-web-ui 02): what is refused before anything is sent.
// Pure rules: no React, no fetch, no storage.

// docs: the server deals 6-character room codes (src/domain/game-session/room-code.ts).
export const ROOM_CODE_LENGTH = 6;
// The prototype's learner name limit (claudPoc/concept-chain/participant.html).
export const MAX_DISPLAY_NAME_LENGTH = 40;

export const MISSING_ROOM_CODE_SENTENCE = "Enter the room code from your teacher.";
export const MISSING_DISPLAY_NAME_SENTENCE = "Enter your name, as your class will see it.";
export const SOLO_SESSION_NOT_JOINABLE_SENTENCE
  = "That code belongs to someone's Solo Practice game. Check the code with your teacher.";

export type JoinField = "roomCode" | "displayName";

export interface JoinProblem {
  sentence: string;
  field: JoinField;
}

// Both fields must hold more than spaces; the room code is checked first. Anything else (a code no game
// uses) is the server's 404 ROOM_CODE_NOT_FOUND to report.
export function joinProblem(roomCode: string, displayName: string): JoinProblem | null {
  if (!roomCode.trim())
    return { sentence: MISSING_ROOM_CODE_SENTENCE, field: "roomCode" };
  if (!displayName.trim())
    return { sentence: MISSING_DISPLAY_NAME_SENTENCE, field: "displayName" };
  return null;
}

const JOIN_REFUSAL_SENTENCES: Record<string, string> = {
  SOLO_SESSION_NOT_JOINABLE: SOLO_SESSION_NOT_JOINABLE_SENTENCE,
};

// A server refusal of the join in plain words: a Solo Practice game's code (409 SOLO_SESSION_NOT_JOINABLE,
// react-solo 01) gets its own sentence; any other refusal keeps the server's message.
export function joinRefusalSentence(error: { code: string; message: string }): string {
  return JOIN_REFUSAL_SENTENCES[error.code] ?? error.message;
}
