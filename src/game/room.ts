import { normalizeAnswer } from "../shared/ciphers.ts";
import {
  LIMITS,
  type CaseView,
  type Clue,
  type HeldClue,
  type LogEntry,
  type MailItem,
  type Mode,
  type PlayerView,
  type PuzzleView,
  type RoomState,
  type ServerMsg,
} from "../shared/protocol.ts";
import type { CaseDef, PuzzleDef } from "./content/types.ts";

export interface RoomSnapshot {
  code: string;
  mode: Mode;
  players: { id: string; token: string; name: string; asleep?: boolean }[];
  log: LogEntry[];
  solvedCases: string[];
  active?: {
    caseId: string;
    solved: [string, string][];
    hints: [string, number][];
    /** Clue id -> ids of the players holding it. Missing in older snapshots. */
    holders?: [string, string[]][];
    startedAt: number;
    finishedAt?: number;
    wrongGuesses: number;
  };
}

export interface Connection {
  send(msg: ServerMsg): void;
}

export interface Player {
  id: string;
  token: string;
  name: string;
  conn?: Connection;
  /** Reported by the player's own browser: no input for a while. */
  idle: boolean;
  /** Napping (no connection, or idle), as last announced to the room. */
  asleep: boolean;
  lastSubmitAt: number;
}

interface ActiveCase {
  def: CaseDef;
  solved: Map<string, string>; // puzzleId -> solver name
  hints: Map<string, number>; // puzzleId -> hints revealed
  /**
   * Clue id -> players holding it. Dealt once when the case opens; after that
   * a clue only moves when it is shared or handed over. Every clue always has
   * at least one holder who is still in the room.
   */
  holders: Map<string, Set<string>>;
  startedAt: number;
  finishedAt?: number;
  wrongGuesses: number;
}

const LOG_LIMIT = 100;
const SUBMIT_COOLDOWN_MS = 750;
// No 0/O or 1/I so codes are easy to read out loud.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class GameError extends Error {}

/** One clubhouse session: up to 6 players, a shared mail basket, one open case at a time. */
export class Room {
  /** Insertion-ordered; the first player is the host. */
  readonly players = new Map<string, Player>();
  private log: LogEntry[] = [];
  private nextSeq = 1;
  private solvedCases = new Set<string>();
  private active?: ActiveCase;
  emptySince?: number;

  constructor(
    readonly code: string,
    readonly mode: Mode,
    private readonly cases: readonly CaseDef[],
  ) {
    this.addLog({ kind: "system", text: `Clubhouse ${code} is open.` });
  }

  join(name: string, conn: Connection): Player {
    const cleanName = name.trim().slice(0, LIMITS.name) || "Codebreaker";
    if (this.mode === "solo" && this.players.size > 0) throw new GameError("That clubhouse is a solo game.");
    if (this.players.size >= LIMITS.playersPerRoom) throw new GameError("That clubhouse is full.");
    const player: Player = {
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      name: cleanName,
      conn,
      idle: false,
      asleep: false,
      lastSubmitAt: 0,
    };
    this.players.set(player.id, player);
    this.emptySince = undefined;
    this.addLog({ kind: "system", text: `${cleanName} came over.` });
    return player;
  }

  resume(token: string, conn: Connection): Player {
    const player = [...this.players.values()].find((p) => p.token === token);
    if (!player) throw new GameError("Session expired. Join again.");
    player.conn = conn;
    this.settleNap(player);
    this.emptySince = undefined;
    return player;
  }

  disconnect(player: Player, conn: Connection) {
    if (player.conn && player.conn !== conn) return; // superseded by a newer connection
    player.conn = undefined;
    this.settleNap(player);
    this.markEmpty();
    this.broadcast();
  }

  leave(player: Player) {
    this.remove(player);
    this.markEmpty();
    this.broadcast();
  }

  /** A player's browser reports that they stopped, or started again, touching the game. */
  setIdle(player: Player, idle: boolean) {
    if (this.mode === "solo") return;
    player.idle = idle;
    this.settleNap(player);
  }

  /** Give clues or tools you hold to an awake teammate. They leave your inventory. */
  share(player: Player, itemIds: string[], toId: string) {
    const c = this.active;
    if (!c) throw new GameError("No case is open.");
    const to = this.players.get(toId);
    if (!to || to === player) throw new GameError("Pick a teammate to give it to.");
    if (to.asleep) throw new GameError(`${to.name} is napping.`);
    const ids = [...new Set(itemIds)].slice(0, LIMITS.shareItems);
    const clues = ids.map((id) => {
      const item = findItem(c, id);
      if (!item || isLocked(c, item.puzzle) || !c.holders.get(id)?.has(player.id)) throw new GameError("You aren't holding that.");
      return item.clue;
    });
    if (!clues.length) return;
    for (const id of ids) {
      const set = c.holders.get(id)!;
      set.delete(player.id);
      set.add(to.id);
    }
    this.addLog({ kind: "share", who: player.name, whoId: player.id, text: `gave ${describeItems(clues)} to ${to.name}.` });
  }

  /** Host only: move everything a napping player holds to an awake player. It doesn't move back when they wake up. */
  handOver(by: Player, fromId: string, toId: string) {
    const c = this.active;
    if (!c) throw new GameError("No case is open.");
    const from = this.napper(by, fromId);
    const to = this.players.get(toId);
    if (!to || to === from) throw new GameError("Pick who gets the clues.");
    if (to.asleep) throw new GameError(`${to.name} is napping too.`);
    let moved = 0;
    for (const set of c.holders.values())
      if (set.delete(from.id)) {
        set.add(to.id);
        moved++;
      }
    if (!moved) throw new GameError(`${from.name} isn't holding any clues.`);
    this.addLog({ kind: "system", text: `${from.name} has handed their clues to ${to.name}.` });
  }

  /** Host only: send a napping player home, freeing their seat. */
  sendHome(by: Player, playerId: string) {
    this.remove(this.napper(by, playerId), "was sent home");
  }

  openCase(player: Player, caseId: string) {
    if (this.active && !this.active.finishedAt) throw new GameError("Finish or close the current case first.");
    const def = this.cases.find((c) => c.id === caseId);
    if (!def) throw new GameError("That letter isn't in the basket.");
    // Deal to whoever is awake, so a napping player never starts out holding clues.
    const all = [...this.players.values()];
    const awake = all.filter((p) => !p.asleep);
    const holders = dealClues(def, (awake.length ? awake : all).map((p) => p.id));
    this.active = { def, solved: new Map(), hints: new Map(), holders, startedAt: Date.now(), wrongGuesses: 0 };
    this.addLog({ kind: "mail", who: player.name, whoId: player.id, text: `opened the letter from ${def.from}: "${def.subject}".` });
  }

  closeCase(player: Player) {
    if (!this.active) return;
    this.addLog({ kind: "mail", who: player.name, whoId: player.id, text: `put "${this.active.def.subject}" back in the basket.` });
    this.active = undefined;
  }

  submit(player: Player, puzzleId: string, answer: string): boolean {
    const now = Date.now();
    if (now - player.lastSubmitAt < SUBMIT_COOLDOWN_MS) throw new GameError("Slow down a little.");
    player.lastSubmitAt = now;

    const { c, puzzle } = this.puzzle(puzzleId);
    if (c.solved.has(puzzle.id)) return true;
    if (isLocked(c, puzzle)) throw new GameError("That puzzle is still locked.");

    const guess = answer.slice(0, LIMITS.answer);
    const correct = normalizeAnswer(guess) === normalizeAnswer(puzzle.answer);
    if (correct) {
      c.solved.set(puzzle.id, player.name);
      this.addLog({ kind: "solve", who: player.name, whoId: player.id, text: `cracked ${puzzle.title}!` });
      if (c.def.puzzles.every((p) => c.solved.has(p.id))) {
        c.finishedAt = now;
        this.solvedCases.add(c.def.id);
        this.addLog({ kind: "system", text: `Case closed: "${c.def.subject}".` });
      }
    } else {
      c.wrongGuesses++;
      this.addLog({ kind: "wrong", who: player.name, whoId: player.id, text: `tried "${guess.trim()}" on ${puzzle.title}.` });
    }
    return correct;
  }

  hint(player: Player, puzzleId: string) {
    const { c, puzzle } = this.puzzle(puzzleId);
    if (isLocked(c, puzzle)) throw new GameError("That puzzle is still locked.");
    const n = c.hints.get(puzzle.id) ?? 0;
    if (n >= puzzle.hints.length) throw new GameError("No hints left for that puzzle.");
    c.hints.set(puzzle.id, n + 1);
    this.addLog({ kind: "hint", who: player.name, whoId: player.id, text: `asked for a hint on ${puzzle.title}.` });
  }

  chat(player: Player, text: string) {
    const clean = text.trim().slice(0, LIMITS.chat);
    if (clean) this.addLog({ kind: "chat", who: player.name, whoId: player.id, text: clean });
  }

  broadcast() {
    for (const p of this.players.values()) p.conn?.send({ t: "state", state: this.view(p) });
  }

  view(player: Player): RoomState {
    const hostId = this.hostId();
    const pv = (p: Player): PlayerView => ({ id: p.id, name: p.name, asleep: p.asleep, host: p.id === hostId });
    return {
      code: this.code,
      mode: this.mode,
      you: pv(player),
      players: [...this.players.values()].map(pv),
      mail: this.cases.map(
        (c): MailItem => ({
          id: c.id,
          from: c.from,
          subject: c.subject,
          status: this.solvedCases.has(c.id) ? "solved" : this.active?.def.id === c.id ? "active" : "new",
        }),
      ),
      activeCase: this.active && this.caseView(this.active, player),
      log: [...this.log],
    };
  }

  /** Plain-JSON copy of everything needed to rebuild the room (connections excluded). */
  snapshot(): RoomSnapshot {
    const a = this.active;
    return {
      code: this.code,
      mode: this.mode,
      players: [...this.players.values()].map(({ id, token, name, asleep }) => ({ id, token, name, asleep })),
      log: this.log,
      solvedCases: [...this.solvedCases],
      active: a && {
        caseId: a.def.id,
        solved: [...a.solved],
        hints: [...a.hints],
        holders: [...a.holders].map(([id, set]) => [id, [...set]]),
        startedAt: a.startedAt,
        finishedAt: a.finishedAt,
        wrongGuesses: a.wrongGuesses,
      },
    };
  }

  static restore(s: RoomSnapshot, cases: readonly CaseDef[]): Room {
    const room = new Room(s.code, s.mode, cases);
    // Nobody is connected yet. Players keep the nap state they had, so a host
    // refresh doesn't announce a nap for everyone; they resume within seconds.
    for (const p of s.players) room.players.set(p.id, { ...p, idle: false, asleep: p.asleep ?? false, lastSubmitAt: 0 });
    // Snapshots saved before log entries had a seq get numbered in order.
    room.log = s.log.map((e, i) => ({ ...e, seq: e.seq ?? i + 1 }));
    room.nextSeq = Math.max(0, ...room.log.map((e) => e.seq)) + 1;
    room.solvedCases = new Set(s.solvedCases);
    const def = s.active && cases.find((c) => c.id === s.active!.caseId);
    if (s.active && def)
      room.active = {
        def,
        solved: new Map(s.active.solved),
        hints: new Map(s.active.hints),
        holders: s.active.holders
          ? new Map(s.active.holders.map(([id, ids]) => [id, new Set(ids)]))
          : dealClues(def, [...room.players.keys()]),
        startedAt: s.active.startedAt,
        finishedAt: s.active.finishedAt,
        wrongGuesses: s.active.wrongGuesses,
      };
    room.emptySince = Date.now();
    return room;
  }

  private caseView(c: ActiveCase, player: Player): CaseView {
    const held: Record<string, number> = Object.fromEntries([...this.players.keys()].map((id) => [id, 0]));
    for (const set of c.holders.values()) for (const id of set) if (id in held) held[id]++;
    return {
      id: c.def.id,
      from: c.def.from,
      subject: c.def.subject,
      letter: c.def.letter,
      outro: c.def.outro,
      held,
      puzzles: c.def.puzzles.map((p) => puzzleView(c, p, player.id)),
      startedAt: c.startedAt,
      finishedAt: c.finishedAt,
      hintsUsed: [...c.hints.values()].reduce((a, b) => a + b, 0),
      wrongGuesses: c.wrongGuesses,
    };
  }

  private hostId(): string | undefined {
    return this.players.keys().next().value;
  }

  /** The napping, non-host player a host action targets. */
  private napper(by: Player, playerId: string): Player {
    if (by.id !== this.hostId()) throw new GameError("Only the host can do that.");
    const p = this.players.get(playerId);
    if (!p || p === by) throw new GameError("That player isn't in the clubhouse.");
    if (!p.asleep) throw new GameError(`${p.name} is awake.`);
    return p;
  }

  /** Announces a nap or a wake-up when the player's state has changed. */
  private settleNap(p: Player) {
    const asleep = !p.conn || p.idle;
    if (asleep === p.asleep) return;
    p.asleep = asleep;
    this.addLog({ kind: "system", text: asleep ? `${p.name} has taken a nap.` : `${p.name} has woken up from their nap.` });
  }

  /** Takes a player out of the room. Clues only they held go to the host, so none are lost. */
  private remove(player: Player, how = "went home") {
    this.players.delete(player.id);
    const host = this.players.get(this.hostId() ?? "");
    let left = 0;
    for (const set of this.active?.holders.values() ?? []) {
      if (!set.delete(player.id) || set.size || !host) continue;
      set.add(host.id);
      left++;
    }
    this.addLog({ kind: "system", text: `${player.name} ${how}${left ? ` and left their clues with ${host!.name}` : ""}.` });
  }

  private puzzle(id: string) {
    const c = this.active;
    if (!c) throw new GameError("No case is open.");
    const puzzle = c.def.puzzles.find((x) => x.id === id);
    if (!puzzle) throw new GameError("Unknown puzzle.");
    return { c, puzzle };
  }

  private markEmpty() {
    if (![...this.players.values()].some((p) => p.conn)) this.emptySince = Date.now();
  }

  private addLog(e: Omit<LogEntry, "at" | "seq">) {
    this.log.push({ seq: this.nextSeq++, at: Date.now(), ...e });
    if (this.log.length > LOG_LIMIT) this.log.splice(0, this.log.length - LOG_LIMIT);
  }
}

/**
 * Deal a case's roles to players in join order. Every role is always held by
 * at least one player: extra players share roles, and with fewer players than
 * roles some players hold several.
 */
export function assignRoles(playerIds: string[], roles: string[]): Record<string, string[]> {
  const out: Record<string, string[]> = Object.fromEntries(playerIds.map((id) => [id, []]));
  if (!playerIds.length) return out;
  const n = Math.max(playerIds.length, roles.length);
  for (let i = 0; i < n; i++) {
    const role = roles[i % roles.length];
    const list = out[playerIds[i % playerIds.length]];
    if (!list.includes(role)) list.push(role);
  }
  return out;
}

function isLocked(c: ActiveCase, p: PuzzleDef) {
  return !p.requires.every((id) => c.solved.has(id));
}

const itemId = (puzzleId: string, role: string, index: number) => `${puzzleId}/${role}/${index}`;

/** Every clue and tool of a case, dealt by role: each goes to all players holding its role. */
function dealClues(def: CaseDef, playerIds: string[]): Map<string, Set<string>> {
  const roles = assignRoles(playerIds, def.roles);
  const holders = new Map<string, Set<string>>();
  for (const p of def.puzzles)
    for (const [role, clues] of Object.entries(p.clues))
      clues.forEach((_, i) => holders.set(itemId(p.id, role, i), new Set(playerIds.filter((id) => roles[id].includes(role)))));
  return holders;
}

function findItem(c: ActiveCase, id: string) {
  for (const puzzle of c.def.puzzles)
    for (const [role, clues] of Object.entries(puzzle.clues)) {
      const i = clues.findIndex((_, n) => itemId(puzzle.id, role, n) === id);
      if (i >= 0) return { puzzle, clue: clues[i] };
    }
  return undefined;
}

/** How a shared item reads in the radio log, e.g. `"Club roster"` or `2 clues`. */
function describeItems(clues: Clue[]): string {
  if (clues.length > 1) return clues.every((x) => x.kind === "tool") ? "some tools" : `${clues.length} clues`;
  const [clue] = clues;
  if (clue.kind === "tool") return "a tool";
  return clue.title ? `"${clue.title}"` : "a clue";
}

function puzzleView(c: ActiveCase, p: PuzzleDef, playerId: string): PuzzleView {
  const locked = isLocked(c, p);
  const revealed = c.hints.get(p.id) ?? 0;
  return {
    id: p.id,
    title: p.title,
    flavor: p.flavor,
    answerFormat: p.answerFormat,
    locked,
    spots: puzzleSpots(p),
    lockSpot: p.lockSpot,
    solved: c.solved.has(p.id),
    solvedBy: c.solved.get(p.id),
    clues: locked
      ? []
      : Object.entries(p.clues).flatMap(([role, clues]) =>
          clues.flatMap((clue, i): HeldClue[] => {
            const id = itemId(p.id, role, i);
            return c.holders.get(id)?.has(playerId) ? [{ ...clue, id }] : [];
          }),
        ),
    hintsRevealed: locked ? [] : p.hints.slice(0, revealed),
    hintsRemaining: p.hints.length - revealed,
  };
}

export function puzzleSpots(p: PuzzleDef): string[] {
  const spots = new Set<string>([p.lockSpot]);
  for (const clues of Object.values(p.clues)) for (const c of clues) if (c.kind !== "tool") spots.add(c.spot);
  return [...spots];
}

/** Random 4-character clubhouse code. */
export function newRoomCode(): string {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join("");
}
