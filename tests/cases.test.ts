import { describe, expect, it } from "vitest";
import { SPOTS } from "../src/client/scenes.ts";
import { MORSE, acrostic, bookCipherLookup, caesar, fromMorse, normalizeAnswer, vigenereDecrypt } from "../src/shared/ciphers.ts";
import type { Clue } from "../src/shared/protocol.ts";
import { CASES } from "../src/server/content/index.ts";
import * as ex from "../src/server/content/examples/initiation.ts";
import type { CaseDef } from "../src/server/content/types.ts";

const ALL_CASES: CaseDef[] = [...CASES, ex.initiation];

// Structural checks that apply to every case, registered or example.
describe.each(ALL_CASES.map((c) => [c.id, c] as const))("case %s", (_id, c) => {
  it("has 1-6 unique roles", () => {
    expect(c.roles.length).toBeGreaterThanOrEqual(1);
    expect(c.roles.length).toBeLessThanOrEqual(6);
    expect(new Set(c.roles).size).toBe(c.roles.length);
  });

  it("only uses known roles, existing hotspots, and valid unlock chains", () => {
    const ids = new Set(c.puzzles.map((p) => p.id));
    expect(ids.size).toBe(c.puzzles.length);
    for (const p of c.puzzles) {
      expect(SPOTS[p.lockSpot], `${p.id} lockSpot`).toBeDefined();
      for (const r of p.requires) expect(ids.has(r), `${p.id} requires ${r}`).toBe(true);
      for (const [role, clues] of Object.entries(p.clues)) {
        expect(c.roles, `${p.id} role ${role}`).toContain(role);
        for (const clue of clues as Clue[]) if (clue.kind !== "tool") expect(SPOTS[clue.spot], `${p.id} spot ${clue.spot}`).toBeDefined();
      }
      expect(normalizeAnswer(p.answer)).not.toBe("");
      expect(p.hints.length).toBeGreaterThan(0);
    }
  });

  it("can be completed: at least one puzzle starts unlocked and nothing is circular", () => {
    const solved = new Set<string>();
    let progress = true;
    while (progress) {
      progress = false;
      for (const p of c.puzzles)
        if (!solved.has(p.id) && p.requires.every((r) => solved.has(r))) {
          solved.add(p.id);
          progress = true;
        }
    }
    expect(solved.size).toBe(c.puzzles.length);
  });
});

// Solvability proofs for the example case: decode the clues the way players would.
describe("example case: initiation", () => {
  const p = (id: string) => ex.initiation.puzzles.find((x) => x.id === id)!;
  const cipherAt = (id: string, role: string) =>
    (p(id).clues[role].find((c) => c.kind === "cipher") as { body: string }).body;

  it("welcome note: caesar shift back by the clock", () => {
    expect(caesar(cipherAt("note", "Reader"), -ex.NOTE_SHIFT)).toBe(ex.NOTE_PLAIN);
    expect(ex.NOTE_PLAIN.endsWith(p("note").answer)).toBe(true);
  });

  it("whiteboard: vigenère keyed by the notebook acrostic", () => {
    expect(acrostic(ex.NOTEBOOK_POEM)).toBe("SUMMER");
    expect(vigenereDecrypt(cipherAt("whiteboard", "Decoder"), "SUMMER")).toBe(ex.WHITEBOARD_PLAIN);
    expect(ex.WHITEBOARD_PLAIN.endsWith(p("whiteboard").answer)).toBe(true);
  });

  it("flashlight: morse decodes to the answer", () => {
    const lamp = p("flashlight").clues.Reader.find((c) => c.kind === "morse-lamp") as { code: string };
    expect(fromMorse(lamp.code)).toBe(p("flashlight").answer);
    expect(lamp.code.split(" ").every((s) => Object.values(MORSE).includes(s))).toBe(true);
  });

  it("lockbox: book cipher points at number words", () => {
    const DIGITS: Record<string, string> = { zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
    const words = bookCipherLookup(ex.ROSTER, ex.RULER_REFS);
    expect(words.map((w) => DIGITS[w.toLowerCase()]).join("")).toBe(p("lockbox").answer);
  });
});
