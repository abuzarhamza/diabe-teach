import type { BoardGridView, PublicSessionState } from "../../../api/sessions-api.ts";
import type { Cell } from "../../../domain/chain-path.ts";
import type { PhaseScreen } from "../../../domain/session-phase.ts";
import { useRef, useState } from "react";
import { clearPath, isLongEnough, pathLabels, pressCell, undoPath } from "../../../domain/chain-path.ts";
import { ChainBoard } from "./ChainBoard.tsx";

interface ChainMappingViewProps {
  screen: PhaseScreen;
  state: PublicSessionState;
}

function minimumHint(minChainLength: number): string {
  return `Pick at least ${minChainLength === 2
    ? "two"
    : minChainLength} touching keywords.`;
}

interface ChainBuilderProps {
  screen: PhaseScreen;
  board: BoardGridView;
}

// The learner's board and builder for one round. The Session Shell keys this view by phase and round, so
// the draft chain starts empty on every new round (no useEffect).
function ChainBuilder({ screen, board }: ChainBuilderProps) {
  const [path, setPath] = useState<Cell[]>([]);
  const boardRef = useRef<HTMLDivElement>(null);
  const labels = pathLabels(board, path);

  // Undo or Clear that empties the chain disables the button pressed: focus moves to the board instead.
  function change(next: Cell[]) {
    setPath(next);
    if (next.length === 0)
      boardRef.current?.focus();
  }

  return (
    <div className="main">
      <div className="col">
        <div className="row between">
          <h2>{screen.title}</h2>
          <span className="note" aria-live="polite">
            {path.length > 0 && "Pick a keyword touching your last one (highlighted)."}
          </span>
        </div>
        <ChainBoard board={board} path={path} onPress={cell => setPath(pressCell(board, path, cell))} groupRef={boardRef} />
      </div>
      <aside className="col">
        <section className="panel">
          <div className="row between">
            <h2>Build a chain</h2>
            <span className="eyebrow">{`${path.length} keywords`}</span>
          </div>
          {path.length > 0
            ? (
                <ol className="builder" aria-label="Your chain">
                  {labels.map((label, i) => (
                    // eslint-disable-next-line react/no-array-index-key -- a step is its position in the chain
                    <li key={i}><span className="kw">{`${i + 1}. ${label}`}</span></li>
                  ))}
                </ol>
              )
            : <p className="empty">Tap any keyword on the board to start.</p>}
          <div className="row">
            <button type="button" className="btn sm" disabled={path.length === 0} onClick={() => change(undoPath(path))}>Undo</button>
            <button type="button" className="btn sm" disabled={path.length === 0} onClick={() => change(clearPath())}>Clear</button>
          </div>
          <p className="note" aria-live="polite">
            {!isLongEnough(path, board.minChainLength) && minimumHint(board.minChainLength)}
          </p>
        </section>
      </aside>
    </div>
  );
}

// round-N:chain-mapping for a learner (look from claudPoc/concept-chain/participant.html): the round's dealt
// board and the chain builder. A legacy round with no dealt board has nothing to build on.
export function ChainMappingView({ screen, state }: ChainMappingViewProps) {
  if (!state.activeBoard) {
    return (
      <section className="panel">
        <h2>{screen.title}</h2>
        <p className="note">This round has no board to build on. Wait for your teacher to move on.</p>
      </section>
    );
  }
  return <ChainBuilder screen={screen} board={state.activeBoard} />;
}
