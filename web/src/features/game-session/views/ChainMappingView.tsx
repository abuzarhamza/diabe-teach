import type { BoardGridView, PublicSessionState, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import type { Cell, SubmitBlocker } from "../../../domain/chain-path.ts";
import type { PhaseScreen } from "../../../domain/session-phase.ts";
import { useRef, useState } from "react";
import { chainSubmission, clearPath, missingForSubmit, pathLabels, pressCell, undoPath } from "../../../domain/chain-path.ts";
import { useRoundChains, useSubmitChain } from "../session-hooks.ts";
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

function submitHint(blocker: SubmitBlocker, minChainLength: number): string {
  switch (blocker) {
    case "length":
      return minimumHint(minChainLength);
    case "story":
      return "Add the story to submit.";
    case "duplicate":
      return "You've already submitted this chain.";
  }
}

// The status words and class of a submitted chain (look from claudPoc/concept-chain/shared.js statusBadge).
const CHAIN_STATUS: Record<SubmittedChainListItem["status"], { className: string; text: string }> = {
  "pending-review": { className: "pending", text: "To check" },
  "approved": { className: "valid", text: "Approved" },
  "rejected": { className: "invalid", text: "Not approved" },
};

interface MyChainsProps {
  board: BoardGridView;
  chains: SubmittedChainListItem[] | undefined;
  roundNumber: number;
}

// The learner's chains this round, as the server lists them (only their own during mapping).
function MyChains({ board, chains, roundNumber }: MyChainsProps) {
  return (
    <section className="panel">
      <div className="row between">
        <h2>My chains</h2>
        <span className="eyebrow">{`Round ${roundNumber}`}</span>
      </div>
      <div className="chains">
        {chains && chains.length > 0
          ? chains.map((chain) => {
              const status = CHAIN_STATUS[chain.status];
              return (
                <article key={chain.chainId} className={`chain ${status.className}`}>
                  <div className="row between">
                    <span className="by">{`${chain.path.length} keywords`}</span>
                    <span className={`status ${status.className}`}>{status.text}</span>
                  </div>
                  <div className="text">{pathLabels(board, chain.path).join(" → ")}</div>
                </article>
              );
            })
          : <p className="empty">Chains you submit appear here.</p>}
      </div>
    </section>
  );
}

interface ChainBuilderProps {
  screen: PhaseScreen;
  board: BoardGridView;
  sessionId: string;
  roundNumber: number;
}

// The learner's board, builder and My chains for one round. The Session Shell keys this view by phase and
// round, so the draft chain starts empty on every new round (no useEffect).
function ChainBuilder({ screen, board, sessionId, roundNumber }: ChainBuilderProps) {
  const [path, setPath] = useState<Cell[]>([]);
  // links[i] explains the step from path[i] to path[i + 1].
  const [links, setLinks] = useState<string[]>([]);
  const [story, setStory] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const chains = useRoundChains(sessionId, roundNumber);
  const submit = useSubmitChain(sessionId, roundNumber);
  const labels = pathLabels(board, path);
  const blocker = missingForSubmit(path, story, board.minChainLength, (chains.data?.chains ?? []).map(c => c.path));

  // A new path keeps only the link boxes it still has. Undo or Clear that empties the chain disables the
  // button pressed: focus moves to the board instead.
  function change(next: Cell[], focusBoard = false) {
    setPath(next);
    setLinks(links.slice(0, Math.max(0, next.length - 1)));
    setSubmitted(false);
    if (focusBoard && next.length === 0)
      boardRef.current?.focus();
  }

  function setLink(i: number, text: string) {
    const next = [...links];
    next[i] = text;
    setLinks(Array.from(next, l => l ?? ""));
  }

  function send() {
    submit.mutate(chainSubmission(path, story, links), {
      // The builder clears for the next chain; Submit is now disabled, so focus goes back to the board.
      onSuccess: () => {
        setPath([]);
        setLinks([]);
        setStory("");
        setSubmitted(true);
        boardRef.current?.focus();
      },
    });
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
        <ChainBoard board={board} path={path} onPress={cell => change(pressCell(board, path, cell))} groupRef={boardRef} />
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
                    <li key={i}>
                      <span className="kw">{`${i + 1}. ${label}`}</span>
                      {i < labels.length - 1 && (
                        <div className="link">
                          <input
                            type="text"
                            aria-label={`How does ${label} lead to ${labels[i + 1]}?`}
                            placeholder={`How does ${label} lead to ${labels[i + 1]}?`}
                            value={links[i] ?? ""}
                            onChange={e => setLink(i, e.target.value)}
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )
            : <p className="empty">Tap any keyword on the board to start.</p>}
          <div className="field">
            <label htmlFor="chain-story">The story of your chain</label>
            <textarea
              id="chain-story"
              placeholder="Explain how the whole chain fits together"
              value={story}
              onChange={(e) => {
                setStory(e.target.value);
                setSubmitted(false);
              }}
            />
          </div>
          <div className="row">
            <button type="button" className="btn primary" disabled={blocker !== null || submit.isPending} onClick={send}>Submit chain</button>
            <button type="button" className="btn sm" disabled={path.length === 0} onClick={() => change(undoPath(path), true)}>Undo</button>
            <button type="button" className="btn sm" disabled={path.length === 0} onClick={() => change(clearPath(), true)}>Clear</button>
          </div>
          <p className="note" aria-live="polite">
            {blocker !== null && submitHint(blocker, board.minChainLength)}
          </p>
          <p className="toast ok" role="status">
            {submitted && "Chain submitted. Build another!"}
          </p>
        </section>
        <MyChains board={board} chains={chains.data?.chains} roundNumber={roundNumber} />
      </aside>
    </div>
  );
}

// round-N:chain-mapping for a learner (look from claudPoc/concept-chain/participant.html): the round's dealt
// board, the chain builder and My chains. A legacy round with no dealt board has nothing to build on.
export function ChainMappingView({ screen, state }: ChainMappingViewProps) {
  if (!state.activeBoard || !state.activeRoundNumber) {
    return (
      <section className="panel">
        <h2>{screen.title}</h2>
        <p className="note">This round has no board to build on. Wait for your teacher to move on.</p>
      </section>
    );
  }
  return <ChainBuilder screen={screen} board={state.activeBoard} sessionId={state.sessionId} roundNumber={state.activeRoundNumber} />;
}
