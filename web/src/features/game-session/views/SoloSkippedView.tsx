interface SoloSkippedViewProps {
  title: string;
}

// Post-test or the feedback survey in a Solo Practice game: never reached in normal play (Next from Round 2's
// results ends the game), but should the game ever be there, the screen says so and the control bar's Next
// moves on (react-solo spec).
export function SoloSkippedView({ title }: SoloSkippedViewProps) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p className="note">Solo Practice has no Post-test or feedback survey. Go on to see your results.</p>
    </section>
  );
}
