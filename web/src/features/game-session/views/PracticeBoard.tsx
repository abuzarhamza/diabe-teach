import type { CurriculumPackDetail } from "../../../api/packs-api.ts";
import type { Cell } from "../../../domain/chain-path.ts";
import { useRef, useState } from "react";
import { clearPath, pressCell, undoPath } from "../../../domain/chain-path.ts";
import { calibrationBoard, NO_PRACTICE_BOARD_SENTENCE, practiceCheck, practiceDeal } from "../../../domain/orientation.ts";
import { ChainBoard } from "./ChainBoard.tsx";

interface PracticeBoardProps {
  pack: CurriculumPackDetail;
  // The practice deal's seed, so the dealt board is the same after a reload.
  sessionId: string;
}

// The practice board (Trial Orientation): the pack's calibration board, or a board dealt in the browser from
// the pack's cards. Picking works as in Round 1 (chain-path). It lives only in the browser: no story, no
// Submit, and no request to the server.
export function PracticeBoard({ pack, sessionId }: PracticeBoardProps) {
  const [path, setPath] = useState<Cell[]>([]);
  // The last "Check my chain" sentence; any change to the chain clears it, so it never describes an old chain.
  const [verdict, setVerdict] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);
  const board = calibrationBoard(pack) ?? practiceDeal(pack, sessionId);

  // Undo or Clear that empties the chain disables the button pressed: focus moves to the board instead.
  function change(next: Cell[], focusBoard = false) {
    setPath(next);
    setVerdict("");
    if (focusBoard && next.length === 0)
      boardRef.current?.focus();
  }
  return (
    <section className="panel" aria-labelledby="practice-board-heading">
      <h2 id="practice-board-heading">Practice board</h2>
      <p className="note">Try the moves here. Nothing is sent and nothing counts.</p>
      {!board && <p className="empty">{NO_PRACTICE_BOARD_SENTENCE}</p>}
      {board && (
        <>
          <ChainBoard
            board={board}
            path={path}
            label="Practice board"
            groupRef={boardRef}
            onPress={cell => change(pressCell(board, path, cell))}
          />
          <div className="row">
            <button type="button" className="btn primary" onClick={() => setVerdict(practiceCheck(board, path).sentence)}>Check my chain</button>
            <button type="button" className="btn sm" disabled={path.length === 0} onClick={() => change(undoPath(path), true)}>Undo</button>
            <button type="button" className="btn sm" disabled={path.length === 0} onClick={() => change(clearPath(), true)}>Clear</button>
          </div>
          <p className="note" role="status" aria-live="polite">{verdict}</p>
        </>
      )}
    </section>
  );
}
