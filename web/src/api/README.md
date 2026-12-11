# Layer 2: API & Token Store Boundary (`web/src/api/`)

Put **all HTTP `fetch()` calls and browser token storage (`localStorage` / `sessionStorage`)** here (per [ADR-0008](../../../docs/adr/0008-simple-three-layer-ddd-react-vite-frontend.md)):
- `http-client.ts` (single `fetch` wrapper that attaches `x-api-key` + Bearer token and parses `ApiErrorResponse`)
- `account-token-store.ts` (the teacher's `AccountToken`) and `session-seat-store.ts` (per-session `CapabilityToken` seats in sessionStorage, keyed by `sessionId`; a Solo Practice seat holds both of its game's tokens): two separate stores, per ADR-0007
- `accounts-api.ts`, `packs-api.ts`, `sessions-api.ts`
- `clock-store.ts` (the page's one once-a-second clock, read with `useSyncExternalStore`; it ticks only while subscribed, and tests swap it with `replaceClockSource`)

## Boundary Rules (Enforced by `npm run lint:boundaries`)
- **The ONLY folder allowed to call `fetch()` or touch `localStorage` / `sessionStorage`.**
- **Never import:** `react`, `react-dom`, or `web/src/features/*`.
