import type { BoardGridView, PublicSessionState, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import type { Cell, SubmitBlocker } from "../../../domain/chain-path.ts";
import type { PhaseTiming } from "../../../domain/phase-timer.ts";
import type { PhaseScreen } from "../../../domain/session-phase.ts";
import { useRef, useState } from "react";
import { isRuled, latestVotes, shownRulingFeedback, voteTally } from "../../../domain/adjudication.ts";
import { chainRefusalSentence, chainSubmission, clearPath, missingForSubmit, pathLabels, pressCell, undoPath } from "../../../domain/chain-path.ts";
import { submissionsOpen } from "../../../domain/phase-timer.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useRoundChains, useSubmitChain } from "../session-hooks.ts";
import { useClockNow } from "../use-clock-now.ts";
import { CHAIN_STATUS } from "./chain-status.ts";
import { ChainBoard } from "./ChainBoard.tsx";
import { ChainStatus } from "./ChainCard.tsx";

interface ChainMappingViewProps {
  screen: PhaseScreen;
  state: PublicSessionState;
}

function minimumHint(minChainLength: number): string {
  return `Pick at least ${minChainLength === 2
    ? "two"
    : minChainLength} touching keywords.`;
}

const ROUND_CLOSED = "Time's up. Wait for your teacher to start peer review.";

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

interface MyChainsProps {
  board: BoardGridView;
  chains: SubmittedChainListItem[] | undefined;
  roundNumber: number;
  // What shows when the learner has no chain this round.
  emptyText?: string;
  // Once reviewed, each chain also shows its review: "class", the class tally, the vote comments and the
  // teacher's feedback; "self", the Solo Practice player's own ruling.
  reviewed?: "class" | "self";
  // In the round summary: the chain traced on the board, and the toggle that traces a chain or clears it.
  // Without onTrace the chains have no trace button.
  tracedId?: string | null;
  onTrace?: (chainId: string) => void;
}

// What the class and the teacher said about one of the learner's chains: "Class votes: 👍 n · ✋ m" from
// each voter's latest vote, that vote's comment with the voter's name, and "Teacher: feedback" once ruled.
function MyChainReview({ chain }: { chain: SubmittedChainListItem }) {
  const tally = voteTally(chain);
  const comments = latestVotes(chain.peerVotes)
    .map(v => ({ voter: v.voterParticipantId, name: v.voterDisplayName, text: v.comment?.trim() ?? "" }))
    .filter(c => c.text !== "");
  const feedback = isRuled(chain)
    ? chain.verdict?.feedback
    : undefined;
  return (
    <div className="votes">
      <p className="tally">{`Class votes: 👍 ${tally.approve} · ✋ ${tally.challenge}`}</p>
      {comments.length > 0 && (
        <ul aria-label="Comments on your chain">
          {comments.map(c => (
            <li key={c.voter}>{`${c.name}: ${c.text}`}</li>
          ))}
        </ul>
      )}
      {feedback && <p className="ruling">{`Teacher: ${feedback}`}</p>}
    </div>
  );
}

// The Solo Practice player's ruling on their own chain, once made: "You ruled: Approved — feedback" (no
// class: there are no votes).
function MyOwnRuling({ chain }: { chain: SubmittedChainListItem }) {
  if (!isRuled(chain) || !chain.verdict)
    return null;
  const feedback = shownRulingFeedback(chain.verdict.feedback);
  return (
    <p className="ruling">
      {`You ruled: ${chain.verdict.isApproved ? "Approved" : "Not approved"}${feedback
        ? ` — ${feedback}`
        : ""}`}
    </p>
  );
}

// The learner's chains this round, as the server lists them (only their own during mapping; the caller
// passes only theirs once peer review lists everyone's).
export function MyChains({ board, chains, roundNumber, emptyText = "Chains you submit appear here.", reviewed, tracedId = null, onTrace }: MyChainsProps) {
  return (
    <section className="panel">
      <div className="row between">
        <h2>My chains</h2>
        <span className="eyebrow">{`Round ${roundNumber}`}</span>
      </div>
      <div className="chains">
        {chains && chains.length > 0
          ? chains.map(chain => (
              <article key={chain.chainId} className={["chain", CHAIN_STATUS[chain.status].className, chain.chainId === tracedId && "sel"].filter(Boolean).join(" ")}>
                <div className="row between">
                  <span className="by">{`${chain.path.length} keywords`}</span>
                  <ChainStatus
                    chain={chain}
                    ruler={reviewed === "self"
                      ? "you"
                      : "teacher"}
                  />
                </div>
                <div className="text">{pathLabels(board, chain.path).join(" → ")}</div>
                {onTrace && (
                  <div className="row">
                    <button type="button" className="btn sm" onClick={() => onTrace(chain.chainId)}>
                      {chain.chainId === tracedId
                        ? "Hide on board"
                        : "Show on board"}
                    </button>
                  </div>
                )}
                {reviewed === "class" && <MyChainReview chain={chain} />}
                {reviewed === "self" && <MyOwnRuling chain={chain} />}
              </article>
            ))
          : <p className="empty">{emptyText}</p>}
      </div>
    </section>
  );
}

interface ChainBuilderProps {
  screen: PhaseScreen;
  board: BoardGridView;
  sessionId: string;
  roundNumber: number;
  timing: PhaseTiming;
}

// The learner's board, builder and My chains for one round. The Session Shell keys this view by phase and
// round, so the draft chain starts empty on every new round (no useEffect). Once the round has closed (past
// the deadline and grace window) the board and every builder control are disabled, the draft kept; a later
// state with an extended deadline (the teacher's "+1 min") reopens it.
function ChainBuilder({ screen, board, sessionId, roundNumber, timing }: ChainBuilderProps) {
  const [path, setPath] = useState<Cell[]>([]);
  // links[i] explains the step from path[i] to path[i + 1].
  const [links, setLinks] = useState<string[]>([]);
  const [story, setStory] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const open = submissionsOpen(timing, useClockNow());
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
      // The refusal shows in the banner (the draft stays as it is), so focus goes there.
      onError: () => {
        bannerRef.current?.focus();
      },
    });
  }

  return (
    <div className="main">
      <div className="col">
        <div className="row between">
          <h2>{screen.title}</h2>
          <span className="note" aria-live="polite">
            {open && path.length > 0 && "Pick a keyword touching your last one (highlighted)."}
          </span>
        </div>
        <ChainBoard
          board={board}
          path={path}
          onPress={open
            ? cell => change(pressCell(board, path, cell))
            : undefined}
          groupRef={boardRef}
        />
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
                            disabled={!open}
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
              disabled={!open}
              onChange={(e) => {
                setStory(e.target.value);
                setSubmitted(false);
              }}
            />
          </div>
          <div className="row">
            <button type="button" className="btn primary" disabled={!open || blocker !== null || submit.isPending} onClick={send}>Submit chain</button>
            <button type="button" className="btn sm" disabled={!open || path.length === 0} onClick={() => change(undoPath(path), true)}>Undo</button>
            <button type="button" className="btn sm" disabled={!open || path.length === 0} onClick={() => change(clearPath(), true)}>Clear</button>
          </div>
          <p className="note" aria-live="polite">
            {open
              ? blocker !== null && submitHint(blocker, board.minChainLength)
              : ROUND_CLOSED}
          </p>
          <ErrorBanner
            alert
            ref={bannerRef}
            error={submit.error}
            sentence={submit.error && chainRefusalSentence(submit.error)}
          />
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
  return (
    <ChainBuilder
      screen={screen}
      board={state.activeBoard}
      sessionId={state.sessionId}
      roundNumber={state.activeRoundNumber}
      timing={state}
    />
  );
}
