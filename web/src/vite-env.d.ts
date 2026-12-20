/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Sent as the x-api-key header when set at build time; left unset when the API runs with the key check off.
  readonly VITE_API_KEY?: string;
  // Cloudflare Turnstile site key (public, safe in the bundle). Set: Login and "Enter your code" show the bot check.
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
