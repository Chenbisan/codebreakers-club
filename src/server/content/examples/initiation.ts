import { acrostic, caesar, toMorse, vigenereEncrypt } from "../../../shared/ciphers.ts";
import type { CaseDef } from "../types.ts";

// EXAMPLE CASE (not registered in ../index.ts). A complete template showing
// every clue kind, tools, unlock chains and a two-role split. Register it by
// adding it to CASES. Ciphertexts are derived from plaintext at load time so content can
// never drift out of sync with answers. tests/cases.test.ts proves every
// puzzle is solvable from the clues each role receives.

export const NOTE_SHIFT = 7;
export const NOTE_PLAIN = "THE FIRST PASSWORD IS SEEDS";

export const NOTEBOOK_POEM = [
  "Sticky fingers, sticky summers, sticky notes on every wall,",
  "Under the porch light we swore we'd crack them all.",
  "Mornings in Eve's backyard, the pink door, the green tin roof,",
  "Midnight messages and flashlight proof.",
  "Every code has a key if you're patient enough,",
  "Real codebreakers never call a bluff.",
];
export const WHITEBOARD_PLAIN = "THE CODE WORD IS LEMONADE";

export const FLASHLIGHT_WORD = "SLICE";

export const ROSTER = [
  "We met in room nine on the first day of school,",
  "five strangers stuck at the same lunch table.",
  "By spring we had a clubhouse, two walkie-talkies,",
  "one secret handshake, and three rules nobody breaks.",
];
export const RULER_REFS: ReadonlyArray<readonly [number, number]> = [
  [2, 1],
  [4, 5],
  [1, 5],
  [3, 7],
];

export const initiation: CaseDef = {
  id: "initiation",
  from: "Eve",
  subject: "Initiation (read this first!)",
  roles: ["Reader", "Decoder"],
  letter:
    "Dear new member,\n\nEvery codebreaker in the club started with this one. I hid it around the clubhouse " +
    "before you got here. Crack all four and open the lockbox under the beanbag. No peeking at each other's " +
    "clues: talk it out!\n\n— Eve",
  outro:
    "The lockbox clicks open. Inside: enamel pins shaped like watermelon slices and a note signed by every " +
    "member: \"Welcome to the Club. Don't tell anyone the handshake.\"",
  puzzles: [
    {
      id: "note",
      title: "The Welcome Note",
      flavor: "A note taped inside the pink door is addressed to \"New Recruits\", but the rest is scrambled.",
      answerFormat: "One word",
      requires: [],
      lockSpot: "door",
      answer: "SEEDS",
      clues: {
        Reader: [
          { kind: "text", spot: "door", body: "The note is written in purple gel pen:" },
          { kind: "cipher", spot: "door", title: "Welcome note", body: caesar(NOTE_PLAIN, NOTE_SHIFT) },
        ],
        Decoder: [
          {
            kind: "text",
            spot: "clock",
            title: "Watermelon wall clock",
            body:
              "The watermelon-slice clock has stopped, its little hand on 7. A sticky note from Theo: " +
              "\"Julius always walked forward. To follow him home, walk back the same number of steps.\"",
          },
          { kind: "tool", tool: "caesar-wheel" },
        ],
      },
      hints: [
        "\"Julius\" means Julius Caesar. This is a Caesar shift cipher.",
        "The clock gives the shift. Move each letter backwards that many places in the alphabet.",
        "Shift back by 7: A becomes T, H becomes A. Set the cipher wheel to -7.",
      ],
    },
    {
      id: "whiteboard",
      title: "The Whiteboard",
      flavor: "Someone left a line of nonsense on the club whiteboard, circled twice in green marker.",
      answerFormat: "One word",
      requires: ["note"],
      lockSpot: "whiteboard",
      answer: "LEMONADE",
      clues: {
        Reader: [
          {
            kind: "text",
            spot: "notebook",
            body: "Priya's club notebook is open to a poem. She's highlighted the left margin in pink.",
          },
          { kind: "lines", spot: "notebook", title: "Club notebook", lines: NOTEBOOK_POEM },
        ],
        Decoder: [
          {
            kind: "text",
            spot: "whiteboard",
            body: "In the corner of the whiteboard, in tiny letters: \"Keyed with a word. Repeat the key under the message.\"",
          },
          {
            kind: "cipher",
            spot: "whiteboard",
            title: "Whiteboard",
            body: vigenereEncrypt(WHITEBOARD_PLAIN, acrostic(NOTEBOOK_POEM)),
          },
          { kind: "tool", tool: "vigenere-table" },
        ],
      },
      hints: [
        "This is a Vigenère cipher, a Caesar shift that changes with every letter according to a keyword.",
        "The highlighted margin points at the first letter of each line of the poem.",
        "The key is SUMMER. Decrypt each letter using the key letter beneath it (skip spaces).",
      ],
    },
    {
      id: "flashlight",
      title: "The Flashlight",
      flavor: "Through the clubhouse window, a flashlight blinks from an upstairs bedroom in Eve's house.",
      answerFormat: "One word",
      requires: ["note"],
      lockSpot: "window",
      answer: FLASHLIGHT_WORD,
      clues: {
        Reader: [
          {
            kind: "text",
            spot: "window",
            body: "The flashlight repeats the same pattern, with a long pause before each repeat.",
          },
          { kind: "morse-lamp", spot: "window", title: "Flashlight", code: toMorse(FLASHLIGHT_WORD) },
        ],
        Decoder: [
          {
            kind: "text",
            spot: "walkie",
            body: "A card is stuck to the walkie-talkie charger with a strawberry sticker. Short flash = dot, long flash = dash.",
          },
          { kind: "tool", tool: "morse-card" },
        ],
      },
      hints: [
        "It's Morse code. The Reader should call out the short and long flashes.",
        "A slightly longer gap separates the letters. There are 5 letters.",
        "The first letter is ... (S) and the last is . (E).",
      ],
    },
    {
      id: "lockbox",
      title: "The Lockbox",
      flavor: "A green metal lockbox with a four-digit dial sits under the beanbag. The roster and the ruler must go together.",
      answerFormat: "4 digits",
      requires: ["whiteboard", "flashlight"],
      lockSpot: "beanbag",
      answer: "5392",
      clues: {
        Reader: [
          {
            kind: "text",
            spot: "snacks",
            body: "A wooden ruler is wedged behind the snack shelf. Numbers are scratched into it, with \"line, then word\" written underneath.",
          },
          {
            kind: "cipher",
            spot: "snacks",
            title: "Ruler",
            body: RULER_REFS.map(([l, w]) => `${l}.${w}`).join("   "),
          },
        ],
        Decoder: [
          { kind: "text", spot: "roster", body: "The club roster is framed on the wall, signed by every member." },
          { kind: "lines", spot: "roster", title: "Club roster", lines: ROSTER, numbered: true },
        ],
      },
      hints: [
        "This is a book cipher. Each pair on the ruler points to one word in the roster.",
        "2.1 means line 2, word 1. Count words separated by spaces.",
        "All four words are numbers. Turn each one into a digit, in the ruler's order.",
      ],
    },
  ],
};
