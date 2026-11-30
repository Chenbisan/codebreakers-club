// Day/night follows the player's local clock. Scenes stack a day and a night
// painting and fade the night one in by nightAmount(): fully day 07:00–18:00,
// fully night 20:00–05:00, with linear dawn (05–07) and dusk (18–20) ramps.
// Add ?time=day | dusk | night to the URL to preview a look.

const HOUR = 60;

/** 0 = full day, 1 = full night. */
export function nightAmount(date = new Date()): number {
  const forced = new URLSearchParams(globalThis.location?.search ?? "").get("time");
  if (forced === "day") return 0;
  if (forced === "night") return 1;
  if (forced === "dusk") return 0.5;
  const m = date.getHours() * HOUR + date.getMinutes();
  const ramp = (from: number, to: number) => (m - from * HOUR) / ((to - from) * HOUR);
  if (m < 5 * HOUR || m >= 20 * HOUR) return 1;
  if (m < 7 * HOUR) return 1 - ramp(5, 7);
  if (m < 18 * HOUR) return 0;
  return ramp(18, 20);
}

/** Calls `apply` now and once a minute with the current night amount. Returns a stop function. */
export function followDaylight(apply: (night: number) => void): () => void {
  apply(nightAmount());
  const timer = setInterval(() => apply(nightAmount()), 60_000);
  return () => clearInterval(timer);
}
