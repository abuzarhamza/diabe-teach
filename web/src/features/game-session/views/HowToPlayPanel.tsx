import type { BoardConfig } from "../../../api/packs-api.ts";
import { howToPlayRules } from "../../../domain/orientation.ts";

interface HowToPlayPanelProps {
  // The pinned pack's boardConfig, or null while the pack is being read or could not be read.
  boardConfig: BoardConfig | null;
  // What the panel is for here: "Read while you wait" in the Lobby, "Trial round" in Trial Orientation.
  tag: string;
}

// How to play (look from claudPoc/concept-chain/lobby.html): the game's rules, with the pack's board size
// and minimum chain length (orientation.ts). Shared by the Lobby and the Trial Orientation view.
export function HowToPlayPanel({ boardConfig, tag }: HowToPlayPanelProps) {
  return (
    <section className="panel" aria-labelledby="how-to-play-heading">
      <div className="row between">
        <h2 id="how-to-play-heading">How to play</h2>
        <span className="eyebrow">{tag}</span>
      </div>
      <ol className="rules">
        {howToPlayRules(boardConfig).map(rule => <li key={rule}>{rule}</li>)}
      </ol>
    </section>
  );
}
