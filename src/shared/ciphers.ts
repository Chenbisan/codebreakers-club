// Pure cipher helpers shared by the server (content generation, validation)
// and the client (in-game tools). Letters only are transformed; everything
// else passes through untouched so punctuation/spacing survives.

const A = "A".charCodeAt(0);

const mod = (n: number, m: number) => ((n % m) + m) % m;

const isLetter = (c: string) => /[A-Z]/.test(c);

/** Uppercase and strip everything except A-Z and 0-9. Used for answer checks. */
export function normalizeAnswer(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function caesar(text: string, shift: number): string {
  return [...text.toUpperCase()]
    .map((c) => (isLetter(c) ? String.fromCharCode(A + mod(c.charCodeAt(0) - A + shift, 26)) : c))
    .join("");
}

function vigenere(text: string, key: string, dir: 1 | -1): string {
  const k = normalizeAnswer(key).replace(/[0-9]/g, "");
  if (!k) throw new Error("Vigenère key must contain letters");
  let i = 0;
  return [...text.toUpperCase()]
    .map((c) => {
      if (!isLetter(c)) return c;
      const s = k.charCodeAt(i++ % k.length) - A;
      return String.fromCharCode(A + mod(c.charCodeAt(0) - A + dir * s, 26));
    })
    .join("");
}

export const vigenereEncrypt = (text: string, key: string) => vigenere(text, key, 1);
export const vigenereDecrypt = (text: string, key: string) => vigenere(text, key, -1);

export const MORSE: Readonly<Record<string, string>> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....",
  I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.",
  Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
  Y: "-.--", Z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
  "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
};

const MORSE_REVERSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

/** Letters separated by spaces, words by " / ". */
export function toMorse(text: string): string {
  return normalizeWords(text)
    .map((w) => [...w].map((c) => MORSE[c]).join(" "))
    .join(" / ");
}

export function fromMorse(code: string): string {
  return code
    .trim()
    .split(/\s*\/\s*/)
    .map((w) => w.split(/\s+/).map((s) => MORSE_REVERSE[s] ?? "?").join(""))
    .join(" ");
}

function normalizeWords(text: string): string[] {
  return text.toUpperCase().split(/\s+/).map(normalizeAnswer).filter(Boolean);
}

/** Book cipher: refs are 1-based [line, word] pairs into a passage. */
export function bookCipherLookup(passage: string[], refs: ReadonlyArray<readonly [number, number]>): string[] {
  return refs.map(([line, word]) => {
    const words = (passage[line - 1] ?? "").split(/\s+/).filter(Boolean);
    const w = words[word - 1];
    if (w === undefined) throw new Error(`Book cipher ref ${line}.${word} is out of range`);
    return w.replace(/[^A-Za-z0-9]/g, "");
  });
}

/** First letter of each line, uppercased (acrostic). */
export const acrostic = (lines: string[]) =>
  lines.map((l) => l.trim()[0]?.toUpperCase() ?? "").join("");
