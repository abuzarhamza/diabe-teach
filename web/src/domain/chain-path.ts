// The Concept Chain rules on a dealt board, as the server checks them (ChainTopology): steps touch in any of
// the 8 directions (Chebyshev-8, whatever the pack's adjacencyRule says) and no cell repeats. Pure functions
// of the board size, the current path and a cell.

export interface Cell {
  row: number;
  col: number;
}

export interface BoardSize {
  rows: number;
  cols: number;
}

// The part of a dealt board (api BoardGridView) the labels need.
export interface LabelledBoard {
  cells: { card: { displayLabel: string } }[][];
}

function sameCell(a: Cell, b: Cell): boolean {
  return a.row === b.row && a.col === b.col;
}

function inBounds(board: BoardSize, c: Cell): boolean {
  return c.row >= 0 && c.col >= 0 && c.row < board.rows && c.col < board.cols;
}

// Two different cells touch when they are one step apart in any of the 8 directions.
export function touches(a: Cell, b: Cell): boolean {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col)) === 1;
}

export function inPath(path: readonly Cell[], c: Cell): boolean {
  return path.some(p => sameCell(p, c));
}

// The index of `c` in the path, or -1.
export function stepIndex(path: readonly Cell[], c: Cell): number {
  return path.findIndex(p => sameCell(p, c));
}

export function isLastPick(path: readonly Cell[], c: Cell): boolean {
  const last = path.at(-1);
  return last !== undefined && sameCell(last, c);
}

// A cell the learner can extend the path with: any cell while the path is empty, then an unused cell
// touching the last pick. Highlighted on the board.
export function isNextStep(board: BoardSize, path: readonly Cell[], c: Cell): boolean {
  if (!inBounds(board, c))
    return false;
  const last = path.at(-1);
  if (last === undefined)
    return true;
  return touches(last, c) && !inPath(path, c);
}

// A cell that can be pressed: a next step, or the last pick (pressing it takes it back).
export function isPickable(board: BoardSize, path: readonly Cell[], c: Cell): boolean {
  return isNextStep(board, path, c) || isLastPick(path, c);
}

export function pickableCells(board: BoardSize, path: readonly Cell[]): Cell[] {
  const cells: Cell[] = [];
  for (let row = 0; row < board.rows; row++) {
    for (let col = 0; col < board.cols; col++) {
      if (isPickable(board, path, { row, col }))
        cells.push({ row, col });
    }
  }
  return cells;
}

// Pressing a cell: the last pick pops, a next step pushes, anything else leaves the path as it is.
export function pressCell(board: BoardSize, path: readonly Cell[], c: Cell): Cell[] {
  if (isLastPick(path, c))
    return path.slice(0, -1);
  if (isNextStep(board, path, c)) {
    return [
      ...path,
      { row: c.row, col: c.col },
    ];
  }
  return [...path];
}

export function undoPath(path: readonly Cell[]): Cell[] {
  return path.slice(0, -1);
}

export function clearPath(): Cell[] {
  return [];
}

export function isLongEnough(path: readonly Cell[], minChainLength: number): boolean {
  return path.length >= minChainLength;
}

// The server's duplicate rule: the same cells in the same or the reversed order.
export function isSameChain(a: readonly Cell[], b: readonly Cell[]): boolean {
  if (a.length !== b.length)
    return false;
  const forward = a.every((c, i) => sameCell(c, b[i]!));
  return forward || a.every((c, i) => sameCell(c, b[b.length - 1 - i]!));
}

// The display labels of a path's cards, in path order.
export function pathLabels(board: LabelledBoard, path: readonly Cell[]): string[] {
  return path.map(c => board.cells[c.row]?.[c.col]?.card.displayLabel ?? "?");
}

// The body of a chain submit (docs/api/openapi.yaml SubmitChainRequest), from the draft: the picked cells,
// the trimmed story, and `stepRationales` only once a link box has text: then one trimmed string per link
// (`path.length - 1`), "" for a blank box. The deprecated `keywordIds` is never sent.
export interface ChainSubmission {
  path: Cell[];
  narrativeExplanation: string;
  stepRationales?: string[];
}

export function chainSubmission(path: readonly Cell[], story: string, links: readonly string[]): ChainSubmission {
  const body: ChainSubmission = {
    path: path.map(c => ({ row: c.row, col: c.col })),
    narrativeExplanation: story.trim(),
  };
  const rationales = path.slice(1).map((_c, i) => (links[i] ?? "").trim());
  if (rationales.some(r => r !== ""))
    body.stepRationales = rationales;
  return body;
}

// What a draft still needs before Submit: enough keywords, then a non-blank story, then not to repeat one
// of the learner's chains this round (forward or reversed, as the server's CHAIN_ALREADY_SUBMITTED). null
// when it is ready.
export type SubmitBlocker = "length" | "story" | "duplicate";

export function missingForSubmit(
  path: readonly Cell[],
  story: string,
  minChainLength: number,
  myChains: readonly (readonly Cell[])[],
): SubmitBlocker | null {
  if (!isLongEnough(path, minChainLength))
    return "length";
  if (story.trim() === "")
    return "story";
  if (myChains.some(chain => isSameChain(path, chain)))
    return "duplicate";
  return null;
}

// A refused submit, shaped as the API layer's ApiHttpError (kept structural: this layer never imports it).
export interface ChainRefusal {
  status: number;
  code: string;
  message: string;
  details: Record<string, unknown> | null;
}

// The sentence for a submit that never reached the API: plain words for a learner, not the dev hint.
export const CHAIN_NETWORK_ERROR_SENTENCE = "Can't reach the game. Check your connection, then try again.";

const CHAIN_REFUSAL_SENTENCES: Record<string, string> = {
  PHASE_CLOSED_FOR_SUBMISSIONS: "The round has closed.",
  CHAIN_ALREADY_SUBMITTED: "You've already submitted this chain.",
  PARTICIPANT_HAS_LEFT: "You've left this game.",
  CONCURRENT_UPDATE_CONFLICT: "Try again.",
  NETWORK_ERROR: CHAIN_NETWORK_ERROR_SENTENCE,
};

// A refused submit in learner words. An invalid chain gives the server's details.reason; any code not
// listed gives the refusal's own message.
export function chainRefusalSentence(error: ChainRefusal): string {
  const known = CHAIN_REFUSAL_SENTENCES[error.code];
  if (known)
    return known;
  const reason = error.details?.reason;
  if (error.code === "CHAIN_TOPOLOGY_INVALID" && typeof reason === "string" && reason.trim() !== "")
    return reason;
  return error.message;
}

// A 403 FORBIDDEN_ROLE: the server no longer takes this tab's seat, so the Session Shell's no-seat screen
// shows. (A 403 PARTICIPANT_HAS_LEFT keeps the seat and says so.)
export function isSeatRefused(error: ChainRefusal): boolean {
  return error.status === 403 && error.code === "FORBIDDEN_ROLE";
}
