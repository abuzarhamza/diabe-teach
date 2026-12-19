# 02: noindex on every private screen

**What to build:** Every private screen (`/sessions/<id>`, `/setup`, `/packs`, `/packs/new`, `/packs/<id>`, `/packs/<id>/new-version`, and later `/verify-email`) tells search engines `noindex`; `/login` does not. One pathless "private pages" layout route renders a `NoIndex` component (React 19 puts its `<meta name="robots" content="noindex">` in `<head>` and removes it on leave; no `useEffect`) above the child routes, so a new private screen is covered by placing it there. `netlify.toml` adds `X-Robots-Tag: noindex` for the same paths as a backstop.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `NoIndex` shared component and the "private pages" layout route; `/login` and the catch-all stay outside it.
- [ ] Screen tests with `renderApp`: the tag on each private path, none on `/login`, gone after navigating to `/login`.
- [ ] `index.html` has no robots meta tag (test).
- [ ] `netlify.toml` header rules for the private paths (test); on a deploy preview, `curl -I /sessions/x` shows whether the header survives the SPA fallback (recorded in Comments).
