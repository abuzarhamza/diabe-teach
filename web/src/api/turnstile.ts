// Cloudflare Turnstile, the bot check on Teacher sign in, Create account and Send the code again
// (teacher-bot-check-web spec). The only file that loads Cloudflare's script or calls window.turnstile.
// The widget's token is sent as `cf-turnstile-response`; the server checks it with Cloudflare.

// Cloudflare asks that the script be loaded from this exact address (never copied or proxied).
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileRenderOptions {
  "sitekey": string;
  "callback": (token: string) => void;
  "expired-callback": () => void;
  "timeout-callback": () => void;
  "error-callback": () => void;
  "appearance": "always" | "execute" | "interaction-only";
  "size": "normal" | "flexible" | "compact";
  "theme": "auto" | "light" | "dark";
}

interface TurnstileApi {
  render: (element: HTMLElement, options: TurnstileRenderOptions) => string | undefined;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileCallbacks {
  siteKey: string;
  // A fresh token: it works once, for up to 300 seconds.
  onToken: (token: string) => void;
  // The token ran out, or the check failed: there is no usable token until the next onToken.
  onNoToken: () => void;
}

// One rendered widget: `reset` asks for a new token (after each send), `remove` takes it off the page.
export interface TurnstileHandle {
  reset: () => void;
  remove: () => void;
}

let loading: Promise<TurnstileApi> | null = null;

// The widget each element holds. Cloudflare refuses a second widget in one element, and React (Strict Mode in
// development, or a quick unmount and mount) can ask twice before the first widget is removed: the newer
// render replaces the older one, and an older handle never removes its successor.
const widgetIn = new WeakMap<HTMLElement, string>();

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile)
    return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (window.turnstile)
        resolve(window.turnstile);
      else
        reject(new Error("Cloudflare Turnstile did not start."));
    };
    script.onerror = () => {
      // Let a later screen try again (a blocker turned off, the network back).
      loading = null;
      script.remove();
      reject(new Error("Cloudflare Turnstile could not be loaded."));
    };
    document.head.append(script);
  });
  return loading;
}

// Loads the script once, then renders a widget into `element`. Usually invisible; Cloudflare shows a small
// "verify you are human" box only when it is unsure. Rejects when the script cannot be loaded.
export async function renderTurnstile(element: HTMLElement, { siteKey, onToken, onNoToken }: TurnstileCallbacks): Promise<TurnstileHandle> {
  const turnstile = await loadTurnstile();
  const previous = widgetIn.get(element);
  if (previous !== undefined)
    turnstile.remove(previous);
  const widgetId = turnstile.render(element, {
    "sitekey": siteKey,
    "callback": onToken,
    "expired-callback": onNoToken,
    "timeout-callback": onNoToken,
    "error-callback": onNoToken,
    "appearance": "interaction-only",
    "size": "flexible",
    "theme": "auto",
  });
  if (widgetId === undefined) {
    widgetIn.delete(element);
    throw new Error("Cloudflare Turnstile could not render.");
  }
  widgetIn.set(element, widgetId);
  const current = () => widgetIn.get(element) === widgetId;
  return {
    reset: () => {
      if (current())
        turnstile.reset(widgetId);
    },
    remove: () => {
      if (!current())
        return;
      widgetIn.delete(element);
      turnstile.remove(widgetId);
    },
  };
}
