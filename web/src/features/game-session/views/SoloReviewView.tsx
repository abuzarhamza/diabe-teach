import type { ApiHttpError } from "../../../api/http-client.ts";
import type { BoardGridView, PublicSessionState, SubmittedChainListItem } from "../../../api/sessions-api.ts";
import type { RulingDecision } from "../../../domain/adjudication.ts";
import type { PhaseScreen } from "../../../domain/session-phase.ts";
import type { RulingWords } from "./TeacherReviewPanel.tsx";
import { useRef, useState } from "react";
import { adjudicationRefusalSentence, soloRulingRequest } from "../../../domain/adjudication.ts";
import { pathLabels } from "../../../domain/chain-path.ts";
import { ErrorBanner } from "../../shared/ErrorBanner.tsx";
import { useRoundChains } from "../session-hooks.ts";
import { ChainBoard } from "./ChainBoard.tsx";
import { ChainCard } from "./ChainCard.tsx";
import { ChainRuling } from "./TeacherReviewPanel.tsx";

interface SoloReviewViewProps {
  screen: PhaseScreen;
  state: PublicSessionState;
  participantId: string;
}

const RULED_MESSAGE: Record<RulingDecision, string> = {
  approve: "Chain approved and locked.",
  reject: "Chain marked not approved and locked.",
};

// The solo player's words on their own chain: feedback optional, the chain named by its path (every chain
// is theirs, so the author would not tell two apart).
function soloWords(board: BoardGridView, chain: SubmittedChainListItem): RulingWords {
  const path = pathLabels(board, chain.path).join(" → ");
  return {
    toRequest: soloRulingRequest,
    feedbackLabel: "Feedback for yourself (optional)",
    feedbackOptional: true,
    rejectWord: "Not approved",
    approveLabel: `Approve ${path}`,
    rejectLabel: `Not approved: ${path}`,
    rulingLead: "You ruled",
  };
}

interface SoloReviewProps {
  screen: PhaseScreen;
  sessionId: string;
  participantId: string;
  board: BoardGridView;
  roundNumber: number;
}

// The review itself: the board (a chain traced on it), and the player's chains, each with the ruling form
// or its locked ruling. Rulings go with the instructor token (seat-token.ts), as the teacher's would.
function SoloReview({ screen, sessionId, participantId, board, roundNumber }: SoloReviewProps) {
  const [tracedId, setTracedId] = useState<string | null>(null);
  const [ruled, setRuled] = useState<RulingDecision | null>(null);
  const [refused, setRefused] = useState<ApiHttpError | null>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const query = useRoundChains(sessionId, roundNumber);
  const chains = (query.data?.chains ?? [])
    .filter(c => c.participantId === participantId)
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const traced = chains.find(c => c.chainId === tracedId) ?? null;

  function refuse(error: ApiHttpError) {
    setRuled(null);
    setRefused(error);
    bannerRef.current?.focus();
  }

  return (
    <div className="main">
      <div className="col">
        <div className="row between">
          <h2>{screen.title}</h2>
          <span className="note" aria-live="polite">
            {traced
              ? "Showing your chain"
              : `Round ${roundNumber} · select a chain to show it`}
          </span>
        </div>
        <ChainBoard board={board} path={traced?.path ?? []} />
      </div>
      <aside className="col">
        <section className="panel">
          <div className="row between">
            <h2>Review your chains</h2>
            <span className="eyebrow">{`Round ${roundNumber}`}</span>
          </div>
          <p className="note">Rule on each chain as a teacher would. Only chains you approve score; chains you leave unruled don't count.</p>
          <div className="chains">
            {chains.length === 0 && <p className="empty">You submitted no chains this round.</p>}
            {chains.map(chain => (
              <ChainCard
                key={chain.chainId}
                board={board}
                chain={chain}
                traced={chain.chainId === traced?.chainId}
                traceLabel="Show on board"
                ruler="you"
                onTrace={() => setTracedId(chain.chainId === traced?.chainId
                  ? null
                  : chain.chainId)}
              >
                <ChainRuling
                  sessionId={sessionId}
                  roundNumber={roundNumber}
                  chain={chain}
                  words={soloWords(board, chain)}
                  onRuling={() => setRefused(null)}
                  onRuled={setRuled}
                  onRefused={refuse}
                />
              </ChainCard>
            ))}
          </div>
          <ErrorBanner
            alert
            ref={bannerRef}
            error={refused}
            sentence={refused && adjudicationRefusalSentence(refused)}
          />
          <p className="toast ok" role="status">
            {ruled && RULED_MESSAGE[ruled]}
          </p>
        </section>
      </aside>
    </div>
  );
}

// round-N:peer-adjudication for the Solo Practice player: there are no peers, so the player rules on their
// own chains (the Instructor Final Ruling), with no peer votes. A legacy round with no dealt board has nothing
// to review.
export function SoloReviewView({ screen, state, participantId }: SoloReviewViewProps) {
  if (!state.activeBoard || !state.activeRoundNumber) {
    return (
      <section className="panel">
        <h2>{screen.title}</h2>
        <p className="note">This round has no board. Move on when you're ready.</p>
      </section>
    );
  }
  return (
    <SoloReview
      screen={screen}
      sessionId={state.sessionId}
      participantId={participantId}
      board={state.activeBoard}
      roundNumber={state.activeRoundNumber}
    />
  );
}
