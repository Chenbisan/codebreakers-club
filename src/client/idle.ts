/** No clicks, taps or key presses for this long counts as taking a nap. */
export const IDLE_AFTER_MS = 3 * 60_000;
const CHECK_MS = 5000;
const INPUT_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];

/**
 * Watches for player input and calls `onChange(true)` after `afterMs` without
 * any, then `onChange(false)` on the next input. The first input after start
 * always reports `false`, so a reload clears a nap the host still remembers.
 * Returns a stop function.
 */
export function watchIdle(onChange: (idle: boolean) => void, afterMs = IDLE_AFTER_MS, target: EventTarget = window): () => void {
  let idle: boolean | undefined;
  let lastInput = Date.now();
  const set = (next: boolean) => {
    if (idle === next) return;
    idle = next;
    onChange(next);
  };
  const onInput = () => {
    lastInput = Date.now();
    set(false);
  };
  for (const name of INPUT_EVENTS) target.addEventListener(name, onInput, { capture: true, passive: true });
  const timer = setInterval(() => {
    if (Date.now() - lastInput >= afterMs) set(true);
  }, CHECK_MS);
  return () => {
    clearInterval(timer);
    for (const name of INPUT_EVENTS) target.removeEventListener(name, onInput, { capture: true });
  };
}
