// Build-time checks for the production bundle (react-web-ui ticket 14).

/**
 * Vite copies every `VITE_*` variable into the built JavaScript, so a Netlify
 * build with `VITE_API_KEY` set would publish the API key to every visitor.
 * Production runs with `API_KEY` unset on the server instead (Capability and
 * Account Tokens still protect the routes, ADR-0007). Local builds may still
 * set it for `npm run dev:web` against a server that checks the key.
 */
export function assertNoApiKeyInNetlifyBuild(env: Record<string, string | undefined>): void {
  if (env.NETLIFY === "true" && env.VITE_API_KEY)
    throw new Error("VITE_API_KEY is set in a Netlify build: Vite would publish it in the bundle. Remove it from the Netlify environment variables.");
}
