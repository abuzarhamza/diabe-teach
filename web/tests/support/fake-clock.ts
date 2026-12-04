import { act } from "@testing-library/react";
import { replaceClockSource } from "../../src/api/clock-store.ts";

export interface FakeClock {
  // Moves the clock on and fires the once-a-second tick, the way a second passing would.
  advance: (seconds: number) => void;
  restore: () => void;
}

// Replaces the page clock (api/clock-store.ts) with one that stands still at `startIso` until advanced.
export function installFakeClock(startIso: string): FakeClock {
  let now = Date.parse(startIso);
  const ticks = new Set<() => void>();
  const restore = replaceClockSource({
    now: () => now,
    everySecond: (tick) => {
      ticks.add(tick);
      return () => ticks.delete(tick);
    },
  });
  return {
    advance: (seconds) => {
      act(() => {
        now += seconds * 1000;
        ticks.forEach(tick => tick());
      });
    },
    restore,
  };
}
