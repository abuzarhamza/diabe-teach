import { useCallback, useRef, useState } from "react";

interface ConfirmButtonProps {
  // The first button, e.g. "End game".
  label: string;
  // The question shown once armed, e.g. "End the game for everyone?".
  question: string;
  // The second, confirming button, e.g. "Yes, end the game".
  confirmLabel: string;
  disabled?: boolean;
  onConfirm: () => void;
}

// A button that needs a second, confirming click, done in the page (never the browser's confirm()).
// The first click only arms it: the question, the confirming button and "Cancel" take its place, and
// focus moves to the confirming button. Cancel puts the first button back and focuses it.
export function ConfirmButton({ label, question, confirmLabel, disabled = false, onConfirm }: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);
  // Set by a click, so the button that click puts on the page takes focus as React attaches it (a ref
  // callback, no useEffect). Never set on the first render, so opening the screen moves no focus.
  const moveFocusRef = useRef(false);
  const focusIfMoving = useCallback((button: HTMLButtonElement | null) => {
    if (button && moveFocusRef.current) {
      moveFocusRef.current = false;
      button.focus();
    }
  }, []);

  function arm(next: boolean) {
    moveFocusRef.current = true;
    setArmed(next);
  }

  if (!armed) {
    return (
      <button ref={focusIfMoving} className="btn bad" type="button" disabled={disabled} onClick={() => arm(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="confirm" role="group" aria-label={question}>
      <span>{question}</span>
      <button
        ref={focusIfMoving}
        className="btn bad sm"
        type="button"
        disabled={disabled}
        onClick={() => {
          // The first button comes back; while the action is in flight it is disabled, so it may not take
          // focus. A refusal is announced by the screen's alert either way.
          arm(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </button>
      <button className="btn sm" type="button" disabled={disabled} onClick={() => arm(false)}>Cancel</button>
    </span>
  );
}
