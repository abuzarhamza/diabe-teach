// The page clock: one shared once-a-second ticker that every phase timer on the page reads, so two
// timers never disagree (react-game-setup spec, "Clock"). Screens read it with
// useSyncExternalStore(subscribeToClock, readClockNow); no useEffect (ADR-0008).
//
// The ticker runs only while something subscribes. The snapshot is a number (epoch ms) that stays the
// same between ticks, as useSyncExternalStore requires. Tests swap the source with replaceClockSource.

export interface ClockSource {
  now: () => number;
  // Calls `tick` once a second until the returned function is called.
  everySecond: (tick: () => void) => () => void;
}

const browserClock: ClockSource = {
  now: () => Date.now(),
  everySecond: (tick) => {
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  },
};

let source: ClockSource = browserClock;
let snapshot = source.now();
let stopTicking: (() => void) | null = null;
const listeners = new Set<() => void>();

function tick(): void {
  snapshot = source.now();
  listeners.forEach(listener => listener());
}

export function subscribeToClock(listener: () => void): () => void {
  listeners.add(listener);
  if (stopTicking === null) {
    stopTicking = source.everySecond(tick);
    // The snapshot may be up to a second old from before anyone listened: catch it up now.
    tick();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && stopTicking !== null) {
      stopTicking();
      stopTicking = null;
    }
  };
}

// The clock time (epoch ms) as of the last tick. With no subscriber it refreshes at most once a second,
// so two reads in a row give the same value.
export function readClockNow(): number {
  if (stopTicking === null) {
    const now = source.now();
    if (Math.abs(now - snapshot) >= 1000)
      snapshot = now;
  }
  return snapshot;
}

// Test seam: swaps the clock source (restarting the ticker if it runs) and returns the undo.
export function replaceClockSource(next: ClockSource): () => void {
  const previous = source;
  const swap = (to: ClockSource) => {
    stopTicking?.();
    source = to;
    snapshot = source.now();
    stopTicking = listeners.size > 0
      ? source.everySecond(tick)
      : null;
  };
  swap(next);
  return () => swap(previous);
}
