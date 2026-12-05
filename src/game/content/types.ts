import type { Clue } from "../../shared/protocol.ts";

export interface PuzzleDef {
  id: string;
  title: string;
  flavor: string;
  answerFormat: string;
  /** Puzzle ids (within the same case) that must be solved before this one unlocks. */
  requires: string[];
  /** Compared after normalizeAnswer(). Server-only. */
  answer: string;
  /** Hotspot where the answer is entered. Must exist in src/client/scenes.ts. */
  lockSpot: string;
  /** Clues keyed by role name (must be one of the case's roles). */
  clues: Record<string, Clue[]>;
  /** Progressive hints, revealed one at a time to the whole team. */
  hints: string[];
}

/**
 * A case arrives as a letter in the mail basket. Clues are split across
 * `roles` so teammates have to talk. Roles are dealt round-robin to the awake
 * players when the case opens: with more players than roles, some players
 * share a role; with fewer, some players hold several. A solo player holds
 * every role. After the deal, clues move only when shared or handed over.
 */
export interface CaseDef {
  id: string;
  from: string;
  subject: string;
  /** The letter itself: story and setup, shown when the case is opened. */
  letter: string;
  outro: string;
  /** 1 to 6 role names, e.g. ["Reader", "Decoder"]. */
  roles: string[];
  puzzles: PuzzleDef[];
}
