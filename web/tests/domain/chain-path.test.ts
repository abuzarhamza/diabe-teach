import type { BoardSize, Cell } from "../../src/domain/chain-path.ts";
import { describe, expect, it } from "vitest";
import {
  clearPath,
  isLongEnough,
  isPickable,
  isSameChain,
  pathLabels,
  pickableCells,
  pressCell,
  touches,
  undoPath,
} from "../../src/domain/chain-path.ts";

const board3: BoardSize = { rows: 3, cols: 3 };

function cell(row: number, col: number): Cell {
  return { row, col };
}

function sorted(cells: Cell[]): string[] {
  return cells.map(c => `${c.row},${c.col}`).sort();
}

describe("chain-path: the Concept Chain rules on a rows × cols board (Chebyshev-8)", () => {
  describe("touching", () => {
    it("counts the 8 neighbours of a middle cell, diagonals included", () => {
      const middle = cell(1, 1);
      for (const [row, col] of [
        [0, 0],
        [0, 1],
        [0, 2],
        [1, 0],
        [1, 2],
        [2, 0],
        [2, 1],
        [2, 2],
      ])
        expect(touches(middle, cell(row!, col!))).toBe(true);
    });

    it("does not count a cell as touching itself, or a cell two steps away", () => {
      expect(touches(cell(1, 1), cell(1, 1))).toBe(false);
      expect(touches(cell(0, 0), cell(0, 2))).toBe(false);
      expect(touches(cell(0, 0), cell(2, 2))).toBe(false);
      expect(touches(cell(0, 0), cell(2, 1))).toBe(false);
    });

    it("touches across a corner and along an edge", () => {
      expect(touches(cell(0, 0), cell(1, 1))).toBe(true);
      expect(touches(cell(0, 1), cell(0, 2))).toBe(true);
      expect(touches(cell(2, 2), cell(1, 2))).toBe(true);
    });
  });

  describe("the pickable cells", () => {
    it("is every cell when the path is empty", () => {
      expect(pickableCells(board3, [])).toHaveLength(9);
    });

    it("from a corner, is the 3 in-bounds neighbours plus the last pick", () => {
      expect(sorted(pickableCells(board3, [
        cell(0, 0),
      ]))).toEqual(["0,0", "0,1", "1,0", "1,1"]);
    });

    it("leaves out cells already in the path", () => {
      expect(sorted(pickableCells(board3, [
        cell(0, 1),
        cell(0, 0),
      ]))).toEqual(["0,0", "1,0", "1,1"]);
    });

    it("is only the last pick when every neighbour is used", () => {
      const path = [
        cell(0, 1),
        cell(1, 1),
        cell(1, 0),
        cell(0, 0),
      ];
      expect(sorted(pickableCells(board3, path))).toEqual(["0,0"]);
      expect(isPickable(board3, path, cell(2, 2))).toBe(false);
      expect(isPickable(board3, path, cell(0, 0))).toBe(true);
    });
  });

  describe("press, Undo and Clear", () => {
    it("pushes any first pick, then a touching cell", () => {
      const one = pressCell(board3, [], cell(2, 2));
      expect(one).toEqual([
        cell(2, 2),
      ]);
      expect(pressCell(board3, one, cell(1, 1))).toEqual([
        cell(2, 2),
        cell(1, 1),
      ]);
    });

    it("pops when the last pick is pressed", () => {
      expect(pressCell(board3, [
        cell(0, 0),
        cell(0, 1),
      ], cell(0, 1))).toEqual([
        cell(0, 0),
      ]);
    });

    it("changes nothing for a cell that is not touching or already in the path", () => {
      const path = [
        cell(0, 0),
        cell(0, 1),
      ];
      expect(pressCell(board3, path, cell(2, 0))).toEqual(path);
      expect(pressCell(board3, path, cell(0, 0))).toEqual(path);
      expect(pressCell(board3, path, cell(5, 5))).toEqual(path);
    });

    it("undoes the last pick and clears the whole path", () => {
      const path = [
        cell(0, 0),
        cell(0, 1),
        cell(1, 2),
      ];
      expect(undoPath(path)).toEqual([
        cell(0, 0),
        cell(0, 1),
      ]);
      expect(undoPath([])).toEqual([]);
      expect(clearPath()).toEqual([]);
    });
  });

  it("is long enough at the board's minimum, not one below", () => {
    expect(isLongEnough([
      cell(0, 0),
      cell(0, 1),
      cell(0, 2),
    ], 4)).toBe(false);
    expect(isLongEnough([
      cell(0, 0),
      cell(0, 1),
      cell(0, 2),
      cell(1, 2),
    ], 4)).toBe(true);
  });

  it("is the same chain forward or reversed, and not for another order", () => {
    const abc = [
      cell(0, 0),
      cell(0, 1),
      cell(0, 2),
    ];
    expect(isSameChain(abc, [
      cell(0, 0),
      cell(0, 1),
      cell(0, 2),
    ])).toBe(true);
    expect(isSameChain(abc, [
      cell(0, 2),
      cell(0, 1),
      cell(0, 0),
    ])).toBe(true);
    expect(isSameChain(abc, [
      cell(0, 1),
      cell(0, 0),
      cell(1, 0),
    ])).toBe(false);
    expect(isSameChain(abc, [
      cell(0, 0),
      cell(0, 1),
    ])).toBe(false);
  });

  it("labels a path from the board's display labels", () => {
    const board = {
      cells: [
        [
          {
            card: { displayLabel: "Insulin" },
          },
          {
            card: { displayLabel: "GLUT4" },
          },
        ],
        [
          {
            card: { displayLabel: "Glucose" },
          },
          {
            card: { displayLabel: "Liver" },
          },
        ],
      ],
    };
    expect(pathLabels(board, [
      cell(1, 0),
      cell(0, 1),
      cell(1, 1),
    ])).toEqual(["Glucose", "GLUT4", "Liver"]);
  });
});
