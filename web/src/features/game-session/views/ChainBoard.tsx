import type { Ref } from "react";
import type { BoardGridView } from "../../../api/sessions-api.ts";
import type { Cell } from "../../../domain/chain-path.ts";
import { isNextStep, isPickable, stepIndex } from "../../../domain/chain-path.ts";

interface ChainBoardProps {
  board: BoardGridView;
  path: readonly Cell[];
  // Called with the pressed cell; without it the board is read-only (the teacher's, ticket 05).
  onPress?: (cell: Cell) => void;
  // The board group, focusable so focus can land on it when a builder button it replaces is disabled.
  groupRef?: Ref<HTMLDivElement>;
  // The board group's accessible name, when a screen shows more than one board (Trial Orientation).
  label?: string;
  // The index of a pair of the path whose cards don't touch (a Calibration Example's broken step): both
  // cards get `broken` and a dashed line joins them. The screen names the step in text too.
  brokenStep?: number | null;
}

// The dealt board (look from claudPoc/concept-chain/shared.js renderBoard): a `rows × cols` grid of buttons
// labelled by `card.displayLabel` and, once picked, their step. Only the pickable cards (chain-path.ts) are
// enabled; the ones touching the last pick get `near`. An SVG line joins the picked cards' centres, drawn in
// a viewBox of one unit per cell so it needs no layout measuring.
export function ChainBoard({ board, path, onPress, groupRef, label: groupLabel = "Board", brokenStep = null }: ChainBoardProps) {
  const readOnly = onPress === undefined;
  const broken = brokenStep === null
    ? []
    : path.slice(brokenStep, brokenStep + 2);
  return (
    <div className={readOnly
      ? "board-shell board-readonly"
      : "board-shell"}
    >
      <div
        ref={groupRef}
        className="board"
        role="group"
        aria-label={groupLabel}
        tabIndex={-1}
        style={{
          gridTemplateColumns: `repeat(${board.cols}, 1fr)`,
          gridTemplateRows: `repeat(${board.rows}, 1fr)`,
        }}
      >
        {board.cells.flat().map((cell) => {
          const at = { row: cell.row, col: cell.col };
          const step = stepIndex(path, at);
          const isBroken = broken.length === 2 && broken.some(b => b.row === cell.row && b.col === cell.col);
          const near = !readOnly && path.length > 0 && isNextStep(board, path, at);
          const label = cell.card.displayLabel;
          return (
            <button
              key={`${cell.row}:${cell.col}`}
              type="button"
              className={[
                "tile",
                step >= 0 && "in",
                near && "near",
                isBroken && "broken",
              ].filter(Boolean).join(" ")}
              aria-pressed={step >= 0}
              aria-label={step >= 0
                ? `${label}, step ${step + 1}`
                : label}
              disabled={readOnly || !isPickable(board, path, at)}
              onClick={() => onPress?.(at)}
            >
              {step >= 0 && <span className="ord" aria-hidden="true">{step + 1}</span>}
              {label}
            </button>
          );
        })}
      </div>
      <svg
        className="overlay"
        aria-hidden="true"
        viewBox={`0 0 ${board.cols} ${board.rows}`}
        preserveAspectRatio="none"
      >
        {path.length >= 2 && (
          <polyline
            points={path.map(c => `${c.col + 0.5},${c.row + 0.5}`).join(" ")}
            fill="none"
            stroke="var(--pick)"
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            opacity={0.55}
          />
        )}
        {broken.length === 2 && (
          <line
            className="broken-step"
            x1={broken[0]!.col + 0.5}
            y1={broken[0]!.row + 0.5}
            x2={broken[1]!.col + 0.5}
            y2={broken[1]!.row + 0.5}
            stroke="var(--bad)"
            strokeWidth={4}
            strokeDasharray="6 6"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
    </div>
  );
}
