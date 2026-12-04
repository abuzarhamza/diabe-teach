import { describe, expect, it } from "vitest";
import { brokenStep, calibrationBoard, howToPlayRules } from "../../src/domain/orientation.ts";
import { calibrationPackDetail } from "../support/pack-fixtures.ts";

describe("orientation: the Trial Orientation rules, from the pack's boardConfig", () => {
  it("states a 7 × 7 board and a minimum of 4 keywords, in the game's order", () => {
    expect(howToPlayRules({ rows: 7, cols: 7, minChainLength: 4 })).toEqual([
      "Each round you get a 7×7 board of keywords, shuffled fresh.",
      "Pick keywords that touch: sideways, up or down, or diagonally.",
      "You can't use a keyword twice.",
      "A chain needs at least 4 keywords.",
      "Explain each link in your own words, then tell the story of the whole chain.",
      "Submit as many chains as you like before time runs out.",
      "In peer review, approve or challenge classmates' chains. Your teacher has the final say.",
      "Your longest approved chain ranks you, then how many chains were approved.",
    ]);
  });

  it("states a 5 × 6 board (rows × cols) and a minimum of 3 keywords", () => {
    const rules = howToPlayRules({ rows: 5, cols: 6, minChainLength: 3 });

    expect(rules[0]).toBe("Each round you get a 5×6 board of keywords, shuffled fresh.");
    expect(rules[3]).toBe("A chain needs at least 3 keywords.");
    expect(rules.join(" ")).not.toContain("7×7");
  });

  it("leaves out the board size and minimum lines when the pack is unknown (null)", () => {
    expect(howToPlayRules(null)).toEqual([
      "Pick keywords that touch: sideways, up or down, or diagonally.",
      "You can't use a keyword twice.",
      "Explain each link in your own words, then tell the story of the whole chain.",
      "Submit as many chains as you like before time runs out.",
      "In peer review, approve or challenge classmates' chains. Your teacher has the final say.",
      "Your longest approved chain ranks you, then how many chains were approved.",
    ]);
  });
});

describe("orientation: the calibration board, from the pack's fixed grid and cards", () => {
  it("turns the 3 × 3 grid into a board with the cards' labels, the pack's minimum and a calibration seed", () => {
    const board = calibrationBoard(calibrationPackDetail());

    expect(board).not.toBeNull();
    expect(board!.seed).toBe("calibration");
    expect(board!.rows).toBe(3);
    expect(board!.cols).toBe(3);
    expect(board!.minChainLength).toBe(3);
    expect(board!.cells.map(row => row.map(cell => cell.card.displayLabel))).toEqual([
      ["Insulin", "GLUT4", "Glucose"],
      ["Liver", "Glycogen", "Glucagon"],
      ["Pancreas", "Beta cell", "HbA1c"],
    ]);
    expect(board!.cells[2]![1]).toMatchObject({
      row: 2,
      col: 1,
      card: { id: "beta-cell" },
    });
  });

  it("gives nothing for a pack without a calibration board", () => {
    const pack = calibrationPackDetail();
    const rubric = { ...pack.adjudicationRubric };
    delete rubric.calibrationBoardCardIds;

    expect(calibrationBoard({ ...pack, adjudicationRubric: rubric })).toBeNull();
  });

  it("gives nothing when the grid names a card the pack doesn't have", () => {
    const pack = calibrationPackDetail();
    const grid = [
      ["insulin", "glut4", "glucose"],
      ["liver", "ketones", "glucagon"],
      ["pancreas", "beta-cell", "hba1c"],
    ];

    expect(calibrationBoard({
      ...pack,
      adjudicationRubric: { ...pack.adjudicationRubric, calibrationBoardCardIds: grid },
    })).toBeNull();
  });
});

describe("orientation: the broken step of a Calibration Example's path", () => {
  it("finds the first pair that doesn't touch: Beta cell (2,1) → Insulin (0,0) is pair 1, step 2 → 3", () => {
    expect(brokenStep([
      { row: 2, col: 0 },
      { row: 2, col: 1 },
      { row: 0, col: 0 },
    ])).toBe(1);
  });

  it("finds Islet Cells (2,0) → Pancreas (0,1) in the built-in Figure 2 Chain C, pair 1", () => {
    expect(brokenStep([
      { row: 1, col: 0 },
      { row: 2, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 0 },
    ])).toBe(1);
  });

  it("gives the first of several breaks: (0,0) → (2,0) is pair 0, before (2,1) → (0,1) at pair 2", () => {
    expect(brokenStep([
      { row: 0, col: 0 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
      { row: 0, col: 1 },
    ])).toBe(0);
  });

  it("gives null when every step touches, diagonals and verticals included", () => {
    expect(brokenStep([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 1 },
      { row: 2, col: 1 },
    ])).toBeNull();
  });
});
