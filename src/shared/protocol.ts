// Wire protocol between client and server. JSON over a single WebSocket.

export type Mode = "solo" | "coop";

export type ToolId = "caesar-wheel" | "vigenere-table" | "morse-card";

/**
 * A piece of information shown to a player. Answers never leave the server.
 * `spot` is the hotspot (clickable object in a scene) where the clue is found;
 * tools have no spot and go into the player's backpack instead.
 */
export type Clue =
  | { kind: "text"; spot: string; title?: string; body: string }
  | { kind: "cipher"; spot: string; title?: string; body: string } // monospace ciphertext
  | { kind: "lines"; spot: string; title?: string; lines: string[]; numbered?: boolean }
  | { kind: "morse-lamp"; spot: string; title?: string; code: string } // dots/dashes, " " letter gap, "/" word gap
  | { kind: "tool"; tool: ToolId };

/** A clue or tool a player is holding. `id` names it when sharing it with a teammate. */
export type HeldClue = Clue & { id: string };

export interface PuzzleView {
  id: string;
  title: string;
  flavor: string;
  answerFormat: string; // e.g. "One word" / "4 digits"
  locked: boolean;
  solved: boolean;
  solvedBy?: string;
  /** Every hotspot tied to this puzzle across all roles (so a player knows a teammate has something there). */
  spots: string[];
  /** Hotspot where the answer is entered (the "lock"). */
  lockSpot: string;
  /** Only the clues and tools this player is holding. */
  clues: HeldClue[];
  hintsRevealed: string[];
  hintsRemaining: number;
}

/** A letter in the mail basket. Each one is a case the group can open together. */
export interface MailItem {
  id: string;
  from: string; // e.g. "A. Turing Fan Club, Manchester"
  subject: string;
  status: "new" | "active" | "solved";
}

export interface CaseView {
  id: string;
  from: string;
  subject: string;
  letter: string;
  outro: string;
  /** playerId -> how many clues and tools that player is holding. */
  held: Record<string, number>;
  puzzles: PuzzleView[];
  startedAt: number;
  finishedAt?: number;
  hintsUsed: number;
  wrongGuesses: number;
}

export interface PlayerView {
  id: string;
  name: string;
  /** Napping: lost their connection, or hasn't touched the game for a while. */
  asleep: boolean;
  host: boolean;
}

export interface LogEntry {
  /** Increases by one per entry for the life of the room, so clients can find
   *  new entries even after old ones are trimmed from the front of the log. */
  seq: number;
  at: number;
  kind: "chat" | "system" | "solve" | "wrong" | "hint" | "mail" | "share";
  /** Display name of the player who did it. */
  who?: string;
  /** Id of that player; names aren't unique, so "is this mine?" uses this. */
  whoId?: string;
  text: string;
}

export interface RoomState {
  code: string;
  mode: Mode;
  you: PlayerView;
  players: PlayerView[];
  mail: MailItem[];
  activeCase?: CaseView;
  log: LogEntry[];
}

export type ClientMsg =
  | { t: "create"; name: string; mode: Mode }
  | { t: "join"; name: string; code: string }
  | { t: "resume"; code: string; token: string }
  | { t: "open-case"; caseId: string }
  | { t: "close-case" }
  | { t: "submit"; puzzleId: string; answer: string }
  | { t: "hint"; puzzleId: string }
  | { t: "chat"; text: string }
  | { t: "idle"; idle: boolean } // no input for a while / back again
  | { t: "share"; items: string[]; to: string } // give clues or tools to a teammate
  | { t: "hand-over"; from: string; to: string } // host: move a napping player's clues
  | { t: "send-home"; playerId: string } // host: free a napping player's seat
  | { t: "leave" };

export type ServerMsg =
  | { t: "joined"; code: string; token: string }
  | { t: "state"; state: RoomState }
  | { t: "result"; puzzleId: string; correct: boolean }
  | { t: "error"; message: string; fatal?: boolean };

export const LIMITS = {
  name: 24,
  chat: 300,
  answer: 64,
  playersPerRoom: 6,
  shareItems: 12,
} as const;
