// Pre-test in a Solo Practice game (react-solo spec): Start Solo Practice moves the game on to the trial
// round by itself, so this shows only when that advance failed or the tab reloaded before it. No Room Code
// and no roster: nobody else is coming. The control bar's "Start the trial round →" moves on.
export function SoloStartView() {
  return (
    <section className="panel">
      <h2>Your Solo Practice game is ready</h2>
      <p className="note">Start the trial round to learn how to play, then build and rule on your own chains in two rounds.</p>
    </section>
  );
}
