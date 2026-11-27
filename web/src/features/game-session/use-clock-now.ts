import { useSyncExternalStore } from "react";
import { readClockNow, subscribeToClock } from "../../api/clock-store.ts";

// The page clock's time (epoch ms), re-rendering once a second while mounted; no useEffect.
export function useClockNow(): number {
  return useSyncExternalStore(subscribeToClock, readClockNow);
}
