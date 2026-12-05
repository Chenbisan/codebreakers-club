import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchIdle } from "../src/client/idle.ts";

describe("watchIdle", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reports idle after a quiet spell and awake on the next input, once each", () => {
    const target = new EventTarget();
    const calls: boolean[] = [];
    const stop = watchIdle((idle) => calls.push(idle), 60_000, target);

    target.dispatchEvent(new Event("pointerdown"));
    target.dispatchEvent(new Event("keydown"));
    expect(calls).toEqual([false]); // first input always reports awake

    vi.advanceTimersByTime(59_000);
    expect(calls).toEqual([false]);
    vi.advanceTimersByTime(10_000);
    expect(calls).toEqual([false, true]);
    vi.advanceTimersByTime(120_000);
    expect(calls).toEqual([false, true]);

    target.dispatchEvent(new Event("pointermove"));
    expect(calls).toEqual([false, true, false]);

    stop();
    vi.advanceTimersByTime(120_000);
    target.dispatchEvent(new Event("pointerdown"));
    expect(calls).toEqual([false, true, false]);
  });
});
