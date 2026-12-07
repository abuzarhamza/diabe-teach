// Post-test (view "assessment"), for both roles. The phase stays on the server, but the web passes through
// it on the way to the feedback survey (react-survey spec), so the class only sees this card if the second
// advance failed or the game was moved here through the API. The teacher's Next is in the control bar.
export function PostTestView() {
  return (
    <section className="panel">
      <h2>Waiting for your teacher</h2>
      <p className="note">Round play is over. Your teacher will start the feedback survey next.</p>
    </section>
  );
}
