import { describe, expect, it } from "vitest";
import {
  acrostic,
  bookCipherLookup,
  caesar,
  fromMorse,
  normalizeAnswer,
  toMorse,
  vigenereDecrypt,
  vigenereEncrypt,
} from "../src/shared/ciphers.ts";

describe("ciphers", () => {
  it("normalizes answers", () => {
    expect(normalizeAnswer("  lemon-ade! ")).toBe("LEMONADE");
    expect(normalizeAnswer("5 3 9 2")).toBe("5392");
  });

  it("caesar round-trips and keeps punctuation", () => {
    expect(caesar("Hello, World", 3)).toBe("KHOOR, ZRUOG");
    expect(caesar(caesar("ATTACK AT DAWN", 7), -7)).toBe("ATTACK AT DAWN");
    expect(caesar("XYZ", 29)).toBe("ABC");
  });

  it("vigenère matches the textbook example", () => {
    expect(vigenereEncrypt("ATTACKATDAWN", "LEMON")).toBe("LXFOPVEFRNHR");
    expect(vigenereDecrypt("LXFOPVEFRNHR", "LEMON")).toBe("ATTACKATDAWN");
    // Spaces don't consume key letters.
    expect(vigenereDecrypt(vigenereEncrypt("HI THERE", "KEY"), "KEY")).toBe("HI THERE");
  });

  it("morse round-trips", () => {
    expect(toMorse("sos")).toBe("... --- ...");
    expect(fromMorse(toMorse("hello world"))).toBe("HELLO WORLD");
  });

  it("book cipher and acrostic", () => {
    expect(bookCipherLookup(["the quick fox", "jumps over, dogs"], [[2, 2], [1, 3]])).toEqual(["over", "fox"]);
    expect(() => bookCipherLookup(["a b"], [[1, 5]])).toThrow();
    expect(acrostic(["Hello", "  ink", "Pot"])).toBe("HIP");
  });
});
