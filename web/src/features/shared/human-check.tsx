import type { ReactNode } from "react";
import type { TurnstileHandle } from "../../api/turnstile.ts";
import { useCallback, useRef, useState } from "react";
import { renderTurnstile } from "../../api/turnstile.ts";
import { HUMAN_CHECK_NOT_LOADED_SENTENCE, HUMAN_CHECK_WAITING_SENTENCE } from "../../domain/login-errors.ts";

export interface HumanCheck {
  // True when the build has VITE_TURNSTILE_SITE_KEY: the server then wants a token with the send.
  enabled: boolean;
  // The widget's current token, or undefined (none yet, used, expired, or the check is off).
  token: string | undefined;
  // Why a send cannot go yet (no token), or null when it can (a token, or the check is off).
  problem: string | null;
  // Forget the token and ask the widget for a new one: call it after every send (a token works once).
  reset: () => void;
  // The element to place in the form, or null when the check is off.
  widget: ReactNode;
}

function siteKeyFromBuild(): string | undefined {
  const key = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  return key || undefined;
}

// The bot check on Teacher sign in, Create account and Send the code again (teacher-bot-check-web spec).
// Without a site key it shows nothing and asks for nothing, exactly as before.
export function useHumanCheck(): HumanCheck {
  const [siteKey] = useState(siteKeyFromBuild);
  const [token, setToken] = useState<string | undefined>(undefined);
  const [notLoaded, setNotLoaded] = useState(false);
  const handleRef = useRef<TurnstileHandle | null>(null);

  // Renders the widget when its element mounts and removes it when the element goes.
  const attach = useCallback((element: HTMLDivElement | null) => {
    if (!element || !siteKey)
      return undefined;
    let gone = false;
    renderTurnstile(element, {
      siteKey,
      onToken: setToken,
      onNoToken: () => setToken(undefined),
    }).then((handle) => {
      if (gone)
        handle.remove();
      else
        handleRef.current = handle;
    }, () => {
      if (!gone)
        setNotLoaded(true);
    });
    return () => {
      gone = true;
      handleRef.current?.remove();
      handleRef.current = null;
    };
  }, [siteKey]);

  const reset = useCallback(() => {
    setToken(undefined);
    handleRef.current?.reset();
  }, []);

  if (!siteKey) {
    return {
      enabled: false,
      token: undefined,
      problem: null,
      reset,
      widget: null,
    };
  }

  let problem: string | null = null;
  if (notLoaded)
    problem = HUMAN_CHECK_NOT_LOADED_SENTENCE;
  else if (!token)
    problem = HUMAN_CHECK_WAITING_SENTENCE;
  return {
    enabled: true,
    token,
    problem,
    reset,
    widget: <div className="human-check" ref={attach} data-testid="human-check" />,
  };
}
