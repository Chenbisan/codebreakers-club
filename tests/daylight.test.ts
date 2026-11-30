import { describe, expect, it } from "vitest";
import { nightAmount } from "../src/client/daylight.ts";

const at = (h: number, m = 0) => new Date(2026, 0, 1, h, m);

describe("nightAmount", () => {
  it("is full day midday and full night late", () => {
    expect(nightAmount(at(12))).toBe(0);
    expect(nightAmount(at(7))).toBe(0);
    expect(nightAmount(at(17, 59))).toBe(0);
    expect(nightAmount(at(20))).toBe(1);
    expect(nightAmount(at(2))).toBe(1);
    expect(nightAmount(at(4, 59))).toBe(1);
  });

  it("ramps smoothly through dusk and dawn", () => {
    expect(nightAmount(at(19))).toBeCloseTo(0.5);
    expect(nightAmount(at(18, 30))).toBeCloseTo(0.25);
    expect(nightAmount(at(6))).toBeCloseTo(0.5);
    expect(nightAmount(at(5, 30))).toBeCloseTo(0.75);
  });
});
