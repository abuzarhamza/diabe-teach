// Trial Orientation (`trial-orientation`) and the Lobby's How to play: the game's rules in learner words,
// filled from the pack's boardConfig so nothing names one board size or one subject. Pure functions.

import type { Cell, LabelledBoard } from "./chain-path.ts";
import seedrandom from "seedrandom";
import { inPath, isLongEnough, pathLabels, touches } from "./chain-path.ts";

// The part of a pack's boardConfig (api BoardConfig) the rules need.
export interface RulesBoardConfig {
  rows: number;
  cols: number;
  minChainLength: number;
}

// The How to play lines, in the order a round goes: the board, picking, explaining, submitting,
// peer review and ranking. With no boardConfig (the pack is not read yet, or could not be read), the
// two lines that need the pack's numbers are left out. In Solo Practice (`solo`) there are no classmates and
// no teacher: the player rules on their own chains in review.
export function howToPlayRules(boardConfig: RulesBoardConfig | null, solo = false): string[] {
  const boardLine = boardConfig
    ? [`Each round you get a ${boardConfig.rows}×${boardConfig.cols} board of keywords, shuffled fresh.`]
    : [];
  const minimumLine = boardConfig
    ? [`A chain needs at least ${boardConfig.minChainLength} keywords.`]
    : [];
  return [
    ...boardLine,
    "Pick keywords that touch: sideways, up or down, or diagonally.",
    "You can't use a keyword twice.",
    ...minimumLine,
    "Explain each link in your own words, then tell the story of the whole chain.",
    "Submit as many chains as you like before time runs out.",
    solo
      ? "In review, you rule on your own chains: approve them or not. Only chains you approve score."
      : "In peer review, approve or challenge classmates' chains. Your teacher has the final say.",
    "Your longest approved chain ranks you, then how many chains were approved.",
  ];
}

// Shown when the pinned Pack Version can't be read: the rules then leave out the pack's numbers.
export const PACK_READ_ERROR_SENTENCE = "The pack couldn't be read, so its board size and minimum chain length are missing.";

// The seed of the calibration board: it is the pack's fixed grid, not a deal, so it has no real seed.
export const CALIBRATION_SEED = "calibration";

// The part of a Keyword Card (api KeywordCard) the board needs.
export interface BoardCard {
  id: string;
  displayLabel: string;
}

// The part of a pack (api CurriculumPackDetail) the calibration board needs.
export interface CalibrationPack<C extends BoardCard> {
  boardConfig: RulesBoardConfig;
  cards: readonly C[];
  adjudicationRubric: { calibrationBoardCardIds?: readonly (readonly string[])[] };
}

// The calibration board in the shape of a dealt board (api BoardGridView), so ChainBoard and chain-path work
// on it.
export interface CalibrationBoard<C extends BoardCard> {
  seed: string;
  rows: number;
  cols: number;
  minChainLength: number;
  cells: { row: number; col: number; card: C }[][];
}

// The pack's fixed calibration board (adjudicationRubric.calibrationBoardCardIds, the board its Calibration
// Examples are drawn on): rows and cols from the grid, the minimum from boardConfig. null when the pack has
// no grid, or the grid names a card the pack doesn't have.
export function calibrationBoard<C extends BoardCard>(pack: CalibrationPack<C>): CalibrationBoard<C> | null {
  const grid = pack.adjudicationRubric.calibrationBoardCardIds;
  if (!grid || grid.length === 0)
    return null;
  const byId = new Map(pack.cards.map(card => [card.id, card]));
  const cells: CalibrationBoard<C>["cells"] = [];
  for (const [row, ids] of grid.entries()) {
    const cellRow: CalibrationBoard<C>["cells"][number] = [];
    for (const [col, id] of ids.entries()) {
      const card = byId.get(id);
      if (!card)
        return null;
      cellRow.push({ row, col, card });
    }
    cells.push(cellRow);
  }
  return {
    seed: CALIBRATION_SEED,
    rows: grid.length,
    cols: Math.max(...grid.map(ids => ids.length)),
    minChainLength: pack.boardConfig.minChainLength,
    cells,
  };
}

// The index of the first pair of a Calibration Example's path whose cells don't touch (pair i is step i + 1
// → i + 2), or null when every step touches. Same touch rule as the game (chain-path's touches).
export function brokenStep(path: readonly Cell[]): number | null {
  const index = path.slice(1).findIndex((cell, i) => !touches(path[i]!, cell));
  return index === -1
    ? null
    : index;
}

// The Worked examples note for a pack with no Calibration Examples, or no calibration board to trace them on.
export const NO_EXAMPLES_SENTENCE = "This pack has no worked examples. Try the practice board below.";

// The part of a pack (api CurriculumPackDetail) the practice deal needs.
export interface PracticePack<C extends BoardCard> {
  boardConfig: RulesBoardConfig;
  cards: readonly C[];
}

// The practice board for a pack with no calibration board: the pack's cards shuffled (Fisher–Yates driven by
// seedrandom, as the server's BoardDealer) with the given seed, the session id, so the board is the same after
// a reload. The first `rows × cols` cards fill the grid row by row. It never calls the server. null when the
// pack has fewer cards than the board needs (the server refuses to deal that pack too).
export function practiceDeal<C extends BoardCard>(pack: PracticePack<C>, seed: string): CalibrationBoard<C> | null {
  const { rows, cols, minChainLength } = pack.boardConfig;
  if (pack.cards.length < rows * cols)
    return null;
  const random = seedrandom(seed);
  const shuffled = [...pack.cards];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const cells: CalibrationBoard<C>["cells"] = [];
  for (let row = 0; row < rows; row++)
    cells.push(shuffled.slice(row * cols, (row + 1) * cols).map((card, col) => ({ row, col, card })));
  return {
    seed,
    rows,
    cols,
    minChainLength,
    cells,
  };
}

// The practice board's "Check my chain": whether the chain would pass the game's rules, or the first rule it
// fails, in learner words.
export interface PracticeVerdict {
  passes: boolean;
  sentence: string;
}

export function practiceCheck(board: LabelledBoard & { minChainLength: number }, path: readonly Cell[]): PracticeVerdict {
  if (!isLongEnough(path, board.minChainLength))
    return { passes: false, sentence: `Too short: a chain needs at least ${board.minChainLength} keywords.` };
  const labels = pathLabels(board, path);
  const broken = brokenStep(path);
  if (broken !== null) {
    return {
      passes: false,
      sentence: `Step ${broken + 1} → ${broken + 2} doesn't touch: ${labels[broken]} and ${labels[broken + 1]} aren't next to each other.`,
    };
  }
  const repeat = path.findIndex((cell, i) => inPath(path.slice(0, i), cell));
  if (repeat !== -1)
    return { passes: false, sentence: `${labels[repeat]} is used twice: you can't use a keyword twice.` };
  return { passes: true, sentence: `This chain would pass: ${path.length} keywords, every step touches, no repeats.` };
}

// The practice board's note for a pack with no calibration board and fewer cards than its board needs.
export const NO_PRACTICE_BOARD_SENTENCE = "This pack has too few keywords to deal a practice board.";
