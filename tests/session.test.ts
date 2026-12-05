// The multiplayer layer end to end: a HostSession and GuestSessions talking
// over the BroadcastChannel fallback (`?local`), with real Web Crypto signing.
//
// Each simulated browser gets its own copy of the net modules (so its own
// signing key) and its own storage, which is how separate browsers behave.
// Node provides BroadcastChannel and crypto.subtle, so no DOM library is needed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RoomState, ServerMsg } from "../src/shared/protocol.ts";

type Net = typeof import("../src/client/net/session.ts");
type Sign = typeof import("../src/client/net/sign.ts");
type Session = import("../src/client/net/session.ts").Session;
/** A message as it travels on the room channel (see `Wire` in session.ts). */
type Wire = Record<string, unknown> & { k: string; n: number; m: { t: string; text?: string } };

const memoryStore = () => {
  const map = new Map<string, string>();
  return {
    get: (key: string) => map.get(key) ?? null,
    set: (key: string, value: string) => void map.set(key, value),
    remove: (key: string) => void map.delete(key),
  };
};
type Store = ReturnType<typeof memoryStore>;

interface Browser {
  net: Net;
  sign: Sign;
  /** localStorage: this browser's signing key. */
  local: Store;
  /** sessionStorage: this tab's seat, and the host's saved room. */
  tab: Store;
  msgs: ServerMsg[];
  events: { onMessage(m: ServerMsg): void; onStatus(): void };
  /** The newest room state this browser was sent. */
  state(): RoomState;
}

/** Loads a fresh copy of the net modules bound to the given storage. */
async function browser(local = memoryStore(), tab = memoryStore()): Promise<Browser> {
  vi.resetModules();
  vi.doMock("../src/client/ui/dom.ts", () => ({ storage: local, tabStorage: tab }));
  // The real basket is empty; the example case gives the tests something to solve.
  vi.doMock("../src/game/content/index.ts", async () => ({
    CASES: [(await import("../src/game/content/examples/initiation.ts")).initiation],
  }));
  const net = await import("../src/client/net/session.ts");
  const sign = await import("../src/client/net/sign.ts");
  const msgs: ServerMsg[] = [];
  return {
    net,
    sign,
    local,
    tab,
    msgs,
    events: { onMessage: (m) => msgs.push(m), onStatus: () => {} },
    state: () => {
      const last = msgs.filter((m) => m.t === "state").at(-1);
      if (last?.t !== "state") throw new Error("no state yet");
      return last.state;
    },
  };
}

/** The same browser after a refresh: new page, same storage. */
const refreshed = (b: Browser) => browser(b.local, b.tab);

const sessions: Session[] = [];
const taps: BroadcastChannel[] = [];
const track = <T extends Session>(s: T): T => (sessions.push(s), s);

/** What closing or refreshing a tab does: its timers and channel die with no goodbye. */
function kill(s: Session) {
  const page = s as unknown as { timers: ReturnType<typeof setInterval>[]; channel?: { close(): void } };
  page.timers.forEach(clearInterval);
  page.channel?.close();
}

/** Anyone who knows the room code can listen and send on its channel. */
function tap(code: string) {
  const bc = new BroadcastChannel(`cbc-${code}`);
  const heard: Wire[] = [];
  bc.onmessage = (e) => heard.push(e.data as Wire);
  taps.push(bc);
  return { heard, send: (w: unknown) => bc.postMessage(w) };
}

const eventually = (check: () => void) => vi.waitFor(check, { timeout: 3000, interval: 10 });
const chats = (s: RoomState) => s.log.filter((e) => e.kind === "chat").map((e) => e.text);
const seat = (b: Browser): { code: string; cid: string } => JSON.parse(b.tab.get("cbc.session")!);

/** Eve hosts a co-op clubhouse and Theo joins it from another browser. */
async function clubhouse() {
  const eve = await browser();
  const host = track(await eve.net.HostSession.start("Eve", "coop", eve.events));
  const { code } = seat(eve);
  const theo = await browser();
  const guest = track(await theo.net.GuestSession.join(code, "Theo", theo.events));
  await eventually(() => {
    expect(eve.state().players).toHaveLength(2);
    expect(theo.state().players).toHaveLength(2);
  });
  return { eve, host, theo, guest, code };
}

beforeEach(() => vi.stubGlobal("location", { search: "?local" }));

afterEach(() => {
  sessions.splice(0).forEach(kill);
  taps.splice(0).forEach((bc) => bc.close());
  vi.doUnmock("../src/client/ui/dom.ts");
  vi.doUnmock("../src/game/content/index.ts");
  vi.unstubAllGlobals();
});

describe("signing", () => {
  it("accepts its own signature whatever the key order, and rejects changes and other keys", async () => {
    const a = await browser();
    const b = await browser();
    const { pub } = await a.sign.myKey();
    const signed = await a.sign.sign({ cid: "seat-1", n: 1, m: { t: "chat", text: "hi" } });

    expect(await a.sign.verify(signed, pub)).toBe(true);
    expect(await b.sign.verify(signed, pub)).toBe(true);
    expect(await a.sign.verify({ sig: signed.sig, m: { text: "hi", t: "chat" }, n: 1, cid: "seat-1" }, pub)).toBe(true);

    expect(await a.sign.verify({ ...signed, n: 2 }, pub)).toBe(false);
    expect(await a.sign.verify({ ...signed, m: { t: "chat", text: "bye" } }, pub)).toBe(false);
    expect(await a.sign.verify({ ...signed, sig: "" }, pub)).toBe(false);
    expect(await a.sign.verify(signed, (await b.sign.myKey()).pub)).toBe(false);
    expect(await a.sign.verify(signed, undefined)).toBe(false);
  });

  it("keeps one key per browser across reloads, and a different one per browser", async () => {
    const a = await browser();
    const { pub } = await a.sign.myKey();
    expect(a.sign.samePub(pub, (await (await refreshed(a)).sign.myKey()).pub)).toBe(true);
    expect(a.sign.samePub(pub, (await (await browser()).sign.myKey()).pub)).toBe(false);
  });
});

describe("host and guest sessions", () => {
  it("plays a round trip: join, open a case, chat, submit", async () => {
    const { eve, host, theo, guest } = await clubhouse();
    expect(theo.msgs[0]).toMatchObject({ t: "joined" });
    expect(theo.state().you).toMatchObject({ name: "Theo", host: false });

    host.send({ t: "open-case", caseId: "initiation" });
    guest.send({ t: "chat", text: "hello from Theo" });
    await eventually(() => expect(chats(eve.state())).toEqual(["hello from Theo"]));

    // Each player is sent only the clues they hold.
    const note = (b: Browser) => b.state().activeCase!.puzzles.find((p) => p.id === "note")!;
    expect(note(eve).clues.some((c) => c.kind === "cipher")).toBe(true);
    expect(note(theo).clues.some((c) => c.kind === "cipher")).toBe(false);

    guest.send({ t: "submit", puzzleId: "note", answer: "seeds" });
    await eventually(() => expect(theo.msgs).toContainEqual({ t: "result", puzzleId: "note", correct: true }));
    await eventually(() => expect(note(eve)).toMatchObject({ solved: true, solvedBy: "Theo" }));
  });

  it("tells a guest about their own mistake without dropping their seat", async () => {
    const { eve, theo, guest } = await clubhouse();
    guest.send({ t: "submit", puzzleId: "note", answer: "seeds" });
    await eventually(() => expect(theo.msgs).toContainEqual({ t: "error", message: "No case is open.", fatal: false }));
    guest.send({ t: "chat", text: "oops" });
    await eventually(() => expect(chats(eve.state())).toEqual(["oops"]));
  });

  it("refuses a join with a wrong code", async () => {
    const { eve } = await clubhouse();
    const stranger = await browser();
    const wire = tap("ZZZZ");
    vi.useFakeTimers({ toFake: ["setTimeout"] }); // skip the 10 s wait for an answer
    try {
      const joining = stranger.net.GuestSession.join("ZZZZ", "Mallory", stranger.events);
      const refused = expect(joining).rejects.toThrow("Couldn't find that clubhouse");
      // Let the join request go out before time runs out.
      while (!wire.heard.length) await new Promise((r) => setImmediate(r));
      await vi.advanceTimersByTimeAsync(10_000);
      await refused;
    } finally {
      vi.useRealTimers();
    }
    expect(eve.state().players).toHaveLength(2);
    expect(stranger.tab.get("cbc.session")).toBeNull();
  });

  describe("messages the host must ignore", () => {
    /** Theo chats once, so there is a real signed message on the channel to tamper with. */
    async function withRealChat() {
      const room = await clubhouse();
      const wire = tap(room.code);
      room.guest.send({ t: "chat", text: "real" });
      await eventually(() => expect(chats(room.eve.state())).toEqual(["real"]));
      const real = wire.heard.find((w) => w.k === "c" && w.m.t === "chat")!;
      /** Theo chats again; once the host shows it, anything sent earlier has been handled. */
      const settle = async () => {
        room.guest.send({ t: "chat", text: "after" });
        await eventually(() => expect(chats(room.eve.state())).toContain("after"));
        return chats(room.eve.state());
      };
      return { ...room, wire, real, settle };
    }

    it("a changed message with a stale signature", async () => {
      const { wire, real, settle } = await withRealChat();
      wire.send({ ...real, n: real.n + 1, m: { t: "chat", text: "forged" } });
      expect(await settle()).toEqual(["real", "after"]);
    });

    it("a replayed message", async () => {
      const { wire, real, settle } = await withRealChat();
      wire.send(real);
      expect(await settle()).toEqual(["real", "after"]);
    });

    it("a validly signed message for someone else's seat", async () => {
      const { theo, wire, real, settle } = await withRealChat();
      const mallory = await browser();
      const pub = (await mallory.sign.myKey()).pub;
      wire.send(await mallory.sign.sign({ k: "c", cid: seat(theo).cid, n: real.n + 1, pub, m: { t: "chat", text: "imposter" } }));
      expect(await settle()).toEqual(["real", "after"]);
    });

    it("an action from a seat that never joined", async () => {
      const { wire, real, settle } = await withRealChat();
      const mallory = await browser();
      const pub = (await mallory.sign.myKey()).pub;
      wire.send(await mallory.sign.sign({ k: "c", cid: "no-such-seat", n: real.n + 1, pub, m: { t: "chat", text: "gatecrasher" } }));
      expect(await settle()).toEqual(["real", "after"]);
    });
  });

  it("guest ignores a reply signed by a key other than the host's", async () => {
    const { eve, host, theo, code } = await clubhouse();
    const mallory = await browser();
    const hp = (await mallory.sign.myKey()).pub;
    const fake = { k: "s", to: seat(theo).cid, n: Date.now() * 2000, hp, m: { t: "error", message: "Go away.", fatal: true } };
    tap(code).send(await mallory.sign.sign(fake));

    host.send({ t: "chat", text: "still here?" });
    await eventually(() => expect(chats(theo.state())).toEqual(["still here?"]));
    expect(theo.msgs.some((m) => m.t === "error")).toBe(false);
    expect(seat(theo).cid).toBeTruthy();
    expect(eve.state().players).toHaveLength(2);
  });

  it("resumes everyone after the host refreshes, without anyone napping", async () => {
    const { eve, host, theo, guest } = await clubhouse();
    host.send({ t: "open-case", caseId: "initiation" });
    await eventually(() => expect(theo.state().activeCase).toBeDefined());

    kill(host);
    const eve2 = await refreshed(eve);
    track(await eve2.net.HostSession.resume(eve2.events));
    guest.send({ t: "chat", text: "you're back" });
    await eventually(() => expect(chats(eve2.state())).toEqual(["you're back"]));

    const s = eve2.state();
    expect(s.players.map((p) => [p.name, p.asleep])).toEqual([["Eve", false], ["Theo", false]]);
    expect(s.you).toMatchObject({ name: "Eve", host: true });
    expect(s.activeCase?.id).toBe("initiation");
    expect(s.log.some((e) => e.text.includes("nap"))).toBe(false);
  });

  it("keeps a guest's seat when the guest refreshes", async () => {
    const { eve, theo, guest } = await clubhouse();
    kill(guest);
    const theo2 = await refreshed(theo);
    const saved = theo2.net.savedSession.get();
    if (saved?.kind !== "guest") throw new Error("expected a saved guest seat");
    const guest2 = track(await theo2.net.GuestSession.resume(saved, theo2.events));

    await eventually(() => expect(theo2.state().you.name).toBe("Theo"));
    guest2.send({ t: "chat", text: "refreshed" });
    await eventually(() => expect(chats(eve.state())).toEqual(["refreshed"]));
    expect(eve.state().players.map((p) => p.name)).toEqual(["Eve", "Theo"]);
  });

  it("still resumes a refreshed guest when other room news reaches them first", async () => {
    const { eve, host, theo, guest } = await clubhouse();
    kill(guest);
    const theo2 = await refreshed(theo);
    const saved = theo2.net.savedSession.get();
    if (saved?.kind !== "guest") throw new Error("expected a saved guest seat");
    const resuming = theo2.net.GuestSession.resume(saved, theo2.events);
    // The host doesn't know Theo refreshed, so it keeps sending his seat updates.
    for (let i = 0; i < 5; i++) host.send({ t: "chat", text: `news ${i}` });
    track(await resuming);
    await eventually(() => expect(chats(theo2.state())).toContain("news 4"));
    expect(eve.state().players.map((p) => p.name)).toEqual(["Eve", "Theo"]);
  });

  it("sends a refreshed guest back to the title when the host is gone", async () => {
    const { host, theo, guest, code } = await clubhouse();
    kill(host);
    kill(guest);
    const theo2 = await refreshed(theo);
    const saved = theo2.net.savedSession.get();
    if (saved?.kind !== "guest") throw new Error("expected a saved guest seat");
    const wire = tap(code);
    vi.useFakeTimers({ toFake: ["setTimeout"] }); // skip the 10 s wait for an answer
    try {
      const resuming = theo2.net.GuestSession.resume(saved, theo2.events);
      const refused = expect(resuming).rejects.toThrow("That clubhouse isn't open anymore.");
      // Let the resume request go out before time runs out.
      while (!wire.heard.some((w) => w.k === "c")) await new Promise((r) => setImmediate(r));
      await vi.advanceTimersByTimeAsync(10_000);
      await refused;
    } finally {
      vi.useRealTimers();
    }
    // The stopped session stays quiet: no more presence pings.
    const heard = wire.heard.length;
    await new Promise((r) => setTimeout(r, 50));
    expect(wire.heard).toHaveLength(heard);
  });

  it("tells a refreshed guest when their seat is gone", async () => {
    const { theo, guest } = await clubhouse();
    kill(guest);
    const theo2 = await refreshed(theo);
    const saved = theo2.net.savedSession.get();
    if (saved?.kind !== "guest") throw new Error("expected a saved guest seat");
    await expect(theo2.net.GuestSession.resume({ ...saved, cid: "no-such-seat" }, theo2.events)).rejects.toThrow("That seat isn't in this clubhouse anymore");
  });

  it("frees the seat when a guest goes home", async () => {
    const { eve, theo, guest } = await clubhouse();
    guest.leave();
    await eventually(() => expect(eve.state().players.map((p) => p.name)).toEqual(["Eve"]));
    expect(theo.tab.get("cbc.session")).toBeNull();
  });

  it("sends guests back to the title when the host closes the clubhouse", async () => {
    const { eve, host, theo } = await clubhouse();
    host.leave();
    await eventually(() => expect(theo.msgs).toContainEqual({ t: "error", message: "The host closed the clubhouse.", fatal: true }));
    expect(theo.tab.get("cbc.session")).toBeNull();
    expect(eve.tab.get("cbc.session")).toBeNull();
    expect(eve.tab.get("cbc.host")).toBeNull();
  });

  it("naps an idle guest, and tells them when the host sends them home", async () => {
    const { eve, host, theo, guest } = await clubhouse();
    guest.send({ t: "idle", idle: true });
    await eventually(() => expect(eve.state().players[1].asleep).toBe(true));
    expect(eve.state().log.at(-1)!.text).toBe("Theo has taken a nap.");

    // Only the host may send someone home.
    guest.send({ t: "send-home", playerId: eve.state().you.id });
    await eventually(() => expect(theo.msgs).toContainEqual({ t: "error", message: "Only the host can do that.", fatal: false }));

    host.send({ t: "send-home", playerId: eve.state().players[1].id });
    await eventually(() => expect(theo.msgs.at(-1)).toMatchObject({ t: "error", fatal: true, message: expect.stringContaining("sent you home") }));
    expect(eve.state().players.map((p) => p.name)).toEqual(["Eve"]);
    expect(theo.tab.get("cbc.session")).toBeNull();
  });
});
