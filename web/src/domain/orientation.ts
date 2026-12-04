// Trial Orientation (`trial-orientation`) and the Lobby's How to play: the game's rules in learner words,
// filled from the pack's boardConfig so nothing names one board size or one subject. Pure functions.

// The part of a pack's boardConfig (api BoardConfig) the rules need.
export interface RulesBoardConfig {
  rows: number;
  cols: number;
  minChainLength: number;
}

// The How to play lines, in the order a round goes: the board, picking, explaining, submitting,
// peer review and ranking. With no boardConfig (the pack is not read yet, or could not be read), the
// two lines that need the pack's numbers are left out.
export function howToPlayRules(boardConfig: RulesBoardConfig | null): string[] {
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
    "In peer review, approve or challenge classmates' chains. Your teacher has the final say.",
    "Your longest approved chain ranks you, then how many chains were approved.",
  ];
}

// Shown when the pinned Pack Version can't be read: the rules then leave out the pack's numbers.
export const PACK_READ_ERROR_SENTENCE = "The pack couldn't be read, so its board size and minimum chain length are missing.";
