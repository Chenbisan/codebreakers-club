import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_VERSION, versionStage } from "../src/client/version.ts";

describe("version", () => {
  it("uses MAJOR.MINOR.PATCH with an optional a/b stage letter", () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+[ab]?$/);
    expect(versionStage("0.1.0a")).toBe("alpha");
    expect(versionStage("0.2.0b")).toBe("beta");
    expect(versionStage("1.0.0")).toBe("");
  });

  it("matches the newest CHANGELOG.md entry", () => {
    const md = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");
    const newest = /^## (\S+) — \d{4}-\d{2}-\d{2}$/m.exec(md);
    expect(newest?.[1]).toBe(APP_VERSION);
  });
});
