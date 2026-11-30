// Host-authoritative multiplayer, no game server:
//  - The host's browser runs the Room (src/game/room.ts) and is the source of truth.
//  - Guests send signed actions over the room channel; the host applies them and
//    sends each player their own role-filtered state.
//  - Solo games never touch the network.
//  - The host's room is snapshotted to localStorage, so a host refresh resumes the game.
import { CASES } from "../../game/content/index.ts";
import { GameError, newRoomCode, Room, type Connection, type Player } from "../../game/room.ts";
import { LIMITS, type ClientMsg, type Mode, type ServerMsg } from "../../shared/protocol.ts";
import { tabStorage } from "../ui/dom.ts";
import { openChannel, type Channel } from "./channel.ts";
import { myKey, samePub, sign, verify, type PubKey } from "./sign.ts";

export type NetStatus = "ok" | "connecting" | "host-away";

export interface SessionEvents {
  onMessage(m: ServerMsg): void;
  onStatus(s: NetStatus): void;
}

export interface Session {
  send(m: ClientMsg): void;
  /** Leave the clubhouse (a host closing it ends the game for everyone). */
  leave(): void;
}

type Wire =
  | { k: "c"; cid: string; n: number; pub: PubKey; m: ClientMsg; sig: string } // guest -> host, signed
  | { k: "s"; to: string; n: number; hp: PubKey; m: ServerMsg; sig: string } // host -> guest, signed
  | { k: "hb" } // host heartbeat
  | { k: "hello" } // host (re)started: guests should resume
  | { k: "p"; cid: string }; // guest presence ping

const SESSION_KEY = "cbc.session";
const HOST_KEY = "cbc.host";
const HEARTBEAT_MS = 4000;
const GUEST_TIMEOUT_MS = 15000;
const HOST_TIMEOUT_MS = 12000;
const JOIN_TIMEOUT_MS = 10000;

type SavedSession = { kind: "host"; code: string } | { kind: "guest"; code: string; cid: string; hostPub?: PubKey };

export const savedSession = {
  get(): SavedSession | null {
    try {
      return JSON.parse(tabStorage.get(SESSION_KEY) ?? "null");
    } catch {
      return null;
    }
  },
  set(s: SavedSession | null) {
    if (s) tabStorage.set(SESSION_KEY, JSON.stringify(s));
    else tabStorage.remove(SESSION_KEY);
  },
};

/** Applies an in-room action. Returns a direct reply, if any. Throws GameError for player mistakes. */
function apply(room: Room, player: Player, m: ClientMsg): ServerMsg | undefined {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  switch (m.t) {
    case "open-case":
      room.openCase(player, str(m.caseId, 64));
      return;
    case "close-case":
      room.closeCase(player);
      return;
    case "submit": {
      const puzzleId = str(m.puzzleId, 64);
      return { t: "result", puzzleId, correct: room.submit(player, puzzleId, str(m.answer, LIMITS.answer)) };
    }
    case "hint":
      room.hint(player, str(m.puzzleId, 64));
      return;
    case "chat":
      room.chat(player, str(m.text, LIMITS.chat));
      return;
    case "idle":
      room.setIdle(player, m.idle === true);
      return;
    case "share":
      room.share(player, Array.isArray(m.items) ? m.items.slice(0, LIMITS.shareItems).map((id) => str(id, 200)) : [], str(m.to, 64));
      return;
    case "hand-over":
      room.handOver(player, str(m.from, 64), str(m.to, 64));
      return;
    case "send-home":
      room.sendHome(player, str(m.playerId, 64));
      return;
    default:
      throw new GameError("Unknown action.");
  }
}

// ---------------------------------------------------------------------------

interface GuestBinding {
  playerId: string;
  pub: PubKey;
  n: number;
  lastSeen: number;
  conn: Connection;
}

interface HostSave {
  snapshot: ReturnType<Room["snapshot"]>;
  hostPlayerId: string;
  guests: [string, { playerId: string; pub: PubKey; n: number }][];
}

export class HostSession implements Session {
  private channel?: Channel;
  private guests = new Map<string, GuestBinding>();
  private outN = Date.now() * 1000;
  private signing: Promise<unknown> = Promise.resolve();
  private timers: ReturnType<typeof setInterval>[] = [];
  private player!: Player;
  private hostPub!: PubKey;

  private constructor(
    private readonly room: Room,
    private readonly ev: SessionEvents,
  ) {}

  static async start(name: string, mode: Mode, ev: SessionEvents): Promise<HostSession> {
    const s = new HostSession(new Room(newRoomCode(), mode, CASES), ev);
    s.player = s.room.join(name, s.localConn);
    await s.goOnline();
    savedSession.set({ kind: "host", code: s.room.code });
    s.afterChange();
    return s;
  }

  /** Rebuild the room this browser was hosting before a refresh. */
  static async resume(ev: SessionEvents): Promise<HostSession> {
    const saved: HostSave | null = JSON.parse(tabStorage.get(HOST_KEY) ?? "null");
    if (!saved) throw new GameError("That clubhouse closed.");
    const room = Room.restore(saved.snapshot, CASES);
    const s = new HostSession(room, ev);
    const me = room.players.get(saved.hostPlayerId);
    if (!me) throw new GameError("That clubhouse closed.");
    s.player = room.resume(me.token, s.localConn);
    // Guests get the usual timeout to resume before they count as napping.
    for (const [cid, g] of saved.guests) s.guests.set(cid, { ...g, lastSeen: Date.now(), conn: s.guestConn(cid) });
    await s.goOnline();
    s.channel?.send({ k: "hello" } satisfies Wire);
    s.afterChange();
    return s;
  }

  send(m: ClientMsg) {
    if (m.t === "leave") return this.leave();
    try {
      const reply = apply(this.room, this.player, m);
      if (reply) this.localConn.send(reply);
    } catch (err) {
      this.localConn.send({ t: "error", message: errText(err) });
    }
    this.afterChange();
  }

  leave() {
    for (const [cid] of this.guests) this.guestConn(cid).send({ t: "error", message: "The host closed the clubhouse.", fatal: true });
    this.timers.forEach(clearInterval);
    // Let the goodbye messages go out before closing the channel.
    void this.signing.then(() => setTimeout(() => this.channel?.close(), 300));
    tabStorage.remove(HOST_KEY);
    savedSession.set(null);
  }

  private localConn: Connection = { send: (m) => queueMicrotask(() => this.ev.onMessage(m)) };

  private async goOnline() {
    if (this.room.mode === "solo") return;
    this.hostPub = (await myKey()).pub;
    this.channel = await openChannel(this.room.code, {
      onMessage: (p) => void this.onWire(p as Wire),
      onDown: () => this.ev.onStatus("connecting"),
      onUp: () => {
        this.ev.onStatus("ok");
        this.channel?.send({ k: "hello" } satisfies Wire);
      },
    });
    this.timers.push(
      setInterval(() => {
        this.channel?.send({ k: "hb" } satisfies Wire);
        this.sweepGuests();
      }, HEARTBEAT_MS),
    );
  }

  private guestConn(cid: string): Connection {
    return {
      send: (m: ServerMsg) => {
        const n = ++this.outN;
        // Sign in order so guests see messages in sequence.
        this.signing = this.signing.then(async () => this.channel?.send(await sign({ k: "s", to: cid, n, hp: this.hostPub, m } as const)));
      },
    };
  }

  private async onWire(w: Wire) {
    if (!w || typeof w !== "object") return;
    if (w.k === "p" && typeof w.cid === "string") return this.onPing(w.cid);
    if (w.k !== "c" || typeof w.cid !== "string" || typeof w.n !== "number" || !w.m) return;

    const g = this.guests.get(w.cid);
    if (g && !samePub(g.pub, w.pub)) return; // someone else's seat
    if (g && w.n <= g.n) return; // replayed
    if (!(await verify(w, w.pub))) return; // forged
    const conn = g?.conn ?? this.guestConn(w.cid);

    try {
      if (!g) {
        if (w.m.t !== "join") throw new GameError("That seat isn't in this clubhouse anymore. Join again.");
        const player = this.room.join(typeof w.m.name === "string" ? w.m.name.slice(0, LIMITS.name) : "", conn);
        this.guests.set(w.cid, { playerId: player.id, pub: w.pub, n: w.n, lastSeen: Date.now(), conn });
        conn.send({ t: "joined", code: this.room.code, token: "" });
      } else {
        g.n = w.n;
        g.lastSeen = Date.now();
        const player = this.room.players.get(g.playerId);
        if (!player) throw new GameError("You left this clubhouse. Join again.");
        if (w.m.t === "join" || w.m.t === "resume") {
          if (player.conn !== conn) this.room.resume(player.token, conn);
          conn.send({ t: "joined", code: this.room.code, token: "" });
        } else if (w.m.t === "leave") {
          this.room.leave(player);
          this.guests.delete(w.cid);
        } else {
          const reply = apply(this.room, player, w.m);
          if (reply) conn.send(reply);
        }
      }
    } catch (err) {
      const seated = this.guests.has(w.cid);
      conn.send({ t: "error", message: errText(err), fatal: !seated });
    }
    this.afterChange();
  }

  private onPing(cid: string) {
    const g = this.guests.get(cid);
    if (!g) return;
    g.lastSeen = Date.now();
    const player = this.room.players.get(g.playerId);
    if (player && player.conn !== g.conn) {
      this.room.resume(player.token, g.conn);
      this.afterChange();
    }
  }

  private sweepGuests() {
    const now = Date.now();
    for (const g of this.guests.values()) {
      const player = this.room.players.get(g.playerId);
      // Also covers a guest who never resumed after the host refreshed.
      const unheard = player && (player.conn || !player.asleep) && now - g.lastSeen > GUEST_TIMEOUT_MS;
      if (unheard) {
        this.room.disconnect(player, g.conn);
        this.afterChange();
      }
    }
  }

  private afterChange() {
    // A guest the host sent home: tell them, and forget their seat.
    for (const [cid, g] of this.guests) {
      if (this.room.players.has(g.playerId)) continue;
      g.conn.send({ t: "error", message: "The host sent you home. You can join again with the clubhouse code.", fatal: true });
      this.guests.delete(cid);
    }
    this.room.broadcast();
    // Saved synchronously so a refresh right after an action never loses it.
    const save: HostSave = {
      snapshot: this.room.snapshot(),
      hostPlayerId: this.player.id,
      guests: [...this.guests].map(([cid, { playerId, pub, n }]) => [cid, { playerId, pub, n }]),
    };
    tabStorage.set(HOST_KEY, JSON.stringify(save));
  }
}

// ---------------------------------------------------------------------------

export class GuestSession implements Session {
  private channel!: Channel;
  private seq = 0;
  private inN = 0;
  private lastHost = Date.now();
  private timers: ReturnType<typeof setInterval>[] = [];
  private pendingJoin?: { resolve: () => void; reject: (e: Error) => void };

  private constructor(
    private readonly code: string,
    private readonly cid: string,
    private hostPub: PubKey | undefined,
    private readonly ev: SessionEvents,
  ) {}

  static async join(code: string, name: string, ev: SessionEvents): Promise<GuestSession> {
    const s = new GuestSession(code, crypto.randomUUID(), undefined, ev);
    await s.connect();
    await s.handshake({ t: "join", name, code }, "Couldn't find that clubhouse. Check the code, and make sure the host has the game open.");
    savedSession.set({ kind: "guest", code, cid: s.cid, hostPub: s.hostPub });
    return s;
  }

  static async resume(saved: Extract<SavedSession, { kind: "guest" }>, ev: SessionEvents): Promise<GuestSession> {
    const s = new GuestSession(saved.code, saved.cid, saved.hostPub, ev);
    await s.connect();
    await s.handshake({ t: "resume", code: saved.code, token: "" }, "That clubhouse isn't open anymore.");
    return s;
  }

  /**
   * Sends a join or resume and waits for the host to answer it. If the host
   * refuses, or nobody answers in time, the session is stopped and this
   * rejects with the reason (`silence` when there was no answer).
   */
  private async handshake(m: ClientMsg, silence: string) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await new Promise<void>((resolve, reject) => {
        this.pendingJoin = { resolve, reject };
        this.send(m);
        timer = setTimeout(() => reject(new GameError(silence)), JOIN_TIMEOUT_MS);
      });
    } catch (e) {
      this.pendingJoin = undefined;
      this.stop();
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  send(m: ClientMsg) {
    const n = Date.now() * 1000 + (this.seq++ % 1000); // increases across reloads too
    void myKey().then(async ({ pub }) => this.channel.send(await sign({ k: "c", cid: this.cid, n, pub, m } as const)));
  }

  leave() {
    this.send({ t: "leave" });
    savedSession.set(null);
    setTimeout(() => this.stop(), 300);
  }

  private stop() {
    this.timers.forEach(clearInterval);
    this.channel?.close();
  }

  private async connect() {
    this.channel = await openChannel(this.code, {
      onMessage: (p) => void this.onWire(p as Wire),
      onDown: () => this.ev.onStatus("connecting"),
      onUp: () => this.send({ t: "resume", code: this.code, token: "" }),
    });
    this.timers.push(
      setInterval(() => {
        this.channel.send({ k: "p", cid: this.cid } satisfies Wire);
        if (Date.now() - this.lastHost > HOST_TIMEOUT_MS) this.ev.onStatus("host-away");
      }, HEARTBEAT_MS),
    );
  }

  private async onWire(w: Wire) {
    if (!w || typeof w !== "object") return;
    if (w.k === "hb" || w.k === "hello") {
      this.hostAlive();
      if (w.k === "hello") this.send({ t: "resume", code: this.code, token: "" });
      return;
    }
    if (w.k !== "s" || w.to !== this.cid || typeof w.n !== "number" || w.n <= this.inN) return;
    // Trust the host key from the first reply to our join; after that, only that key.
    if (this.hostPub ? !samePub(this.hostPub, w.hp) : !this.pendingJoin) return;
    if (!(await verify(w, w.hp))) return;
    if (!this.hostPub) {
      this.hostPub = w.hp;
      savedSession.set({ kind: "guest", code: this.code, cid: this.cid, hostPub: w.hp });
    }
    this.inN = w.n;
    this.hostAlive();

    // Only the host's answer settles a join or resume. Other room news can
    // arrive first (the host may still be sending to this seat) and is passed on.
    if (this.pendingJoin && w.m.t === "joined") {
      this.pendingJoin.resolve();
      this.pendingJoin = undefined;
    } else if (this.pendingJoin && w.m.t === "error" && w.m.fatal) {
      return this.pendingJoin.reject(new GameError(w.m.message));
    }
    if (w.m.t === "error" && w.m.fatal) {
      savedSession.set(null);
      this.stop();
    }
    this.ev.onMessage(w.m);
  }

  private hostAlive() {
    this.lastHost = Date.now();
    this.ev.onStatus("ok");
  }
}

function errText(err: unknown) {
  if (err instanceof GameError) return err.message;
  console.error(err);
  return "Something went wrong.";
}
