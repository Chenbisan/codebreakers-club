import { describe, expect, it } from "vitest";
import type { ServerMsg } from "../src/shared/protocol.ts";
import { initiation } from "../src/game/content/examples/initiation.ts";
import { GameError, Room, assignRoles, newRoomCode, type Player } from "../src/game/room.ts";

const conn = () => {
  const inbox: ServerMsg[] = [];
  return { inbox, send: (m: ServerMsg) => inbox.push(m) };
};

describe("assignRoles", () => {
  it("covers every role and shares extras", () => {
    expect(assignRoles(["a"], ["R", "D"])).toEqual({ a: ["R", "D"] });
    expect(assignRoles(["a", "b"], ["R", "D"])).toEqual({ a: ["R"], b: ["D"] });
    expect(assignRoles(["a", "b", "c"], ["R", "D"])).toEqual({ a: ["R"], b: ["D"], c: ["R"] });
    expect(assignRoles(["a", "b"], ["X", "Y", "Z"])).toEqual({ a: ["X", "Z"], b: ["Y"] });
    const six = assignRoles(["1", "2", "3", "4", "5", "6"], ["R", "D"]);
    expect(Object.values(six).flat().sort()).toEqual(["D", "D", "D", "R", "R", "R"]);
  });
});

describe("Room", () => {
  it("caps co-op at 6 players and solo at 1", () => {
    const coop = new Room("TEST", "coop", []);
    for (let i = 0; i < 6; i++) coop.join(`p${i}`, conn());
    expect(() => coop.join("p7", conn())).toThrow(GameError);
    const solo = new Room("SOLO", "solo", []);
    solo.join("me", conn());
    expect(() => solo.join("you", conn())).toThrow(GameError);
  });

  it("works with an empty mail basket", () => {
    const room = new Room("EMPT", "solo", []);
    const p = room.join("Eve", conn());
    const v = room.view(p);
    expect(v.mail).toEqual([]);
    expect(v.activeCase).toBeUndefined();
    expect(() => room.submit(p, "x", "y")).toThrow("No case is open");
  });

  it("splits clues by role and plays a case to the end", () => {
    const room = new Room("PLAY", "coop", [initiation]);
    const a = room.join("Ana", conn());
    const b = room.join("Ben", conn());
    room.openCase(a, "initiation");

    const note = (pl: typeof a) => room.view(pl).activeCase!.puzzles.find((p) => p.id === "note")!;
    expect(note(a).clues.some((c) => c.kind === "cipher")).toBe(true);
    expect(note(b).clues.some((c) => c.kind === "cipher")).toBe(false);
    expect(note(b).clues.some((c) => c.kind === "tool")).toBe(true);
    // Answers never reach the client.
    expect(JSON.stringify(room.view(a))).not.toContain("SEEDS");

    // Locked puzzles reveal no clues and reject answers.
    expect(room.view(a).activeCase!.puzzles.find((p) => p.id === "lockbox")!.clues).toEqual([]);
    expect(() => room.submit(a, "lockbox", "5392")).toThrow("locked");

    const answers: [string, string][] = [["note", "seeds"], ["whiteboard", "Lemonade"], ["flashlight", "s l i c e"], ["lockbox", "5392"]];
    for (const [id, ans] of answers) {
      a.lastSubmitAt = 0;
      expect(room.submit(a, id, ans)).toBe(true);
    }
    const done = room.view(b);
    expect(done.activeCase!.finishedAt).toBeDefined();
    expect(done.mail[0].status).toBe("solved");
  });

  it("counts wrong guesses and rate-limits", () => {
    const room = new Room("WRNG", "solo", [initiation]);
    const p = room.join("Eve", conn());
    room.openCase(p, "initiation");
    expect(room.submit(p, "note", "nope")).toBe(false);
    expect(() => room.submit(p, "note", "seeds")).toThrow("Slow down");
    expect(room.view(p).activeCase!.wrongGuesses).toBe(1);
  });

  it("reveals hints in order to everyone", () => {
    const room = new Room("HINT", "coop", [initiation]);
    const a = room.join("Ana", conn());
    const b = room.join("Ben", conn());
    room.openCase(a, "initiation");
    room.hint(a, "note");
    const pv = room.view(b).activeCase!.puzzles[0];
    expect(pv.hintsRevealed).toEqual([initiation.puzzles[0].hints[0]]);
    expect(pv.hintsRemaining).toBe(initiation.puzzles[0].hints.length - 1);
  });

  it("resumes a seat by token", () => {
    const room = new Room("RSME", "coop", []);
    const c1 = conn();
    const p = room.join("Ana", c1);
    room.disconnect(p, c1);
    expect(room.view(p).you.asleep).toBe(true);
    expect(room.resume(p.token, conn()).id).toBe(p.id);
    expect(() => room.resume("bogus", conn())).toThrow(GameError);
  });
});

describe("naps, handovers and sharing", () => {
  /** Ana hosts, Ben and Cy join, and the two-role example case is open. */
  const setup = () => {
    const room = new Room("NAPS", "coop", [initiation]);
    const conns = [conn(), conn(), conn()];
    const [ana, ben, cy] = ["Ana", "Ben", "Cy"].map((name, i) => room.join(name, conns[i]));
    return { room, conns, ana, ben, cy };
  };
  const held = (room: Room, p: Player) => room.view(p).activeCase!.held[p.id];
  const clueIds = (room: Room, p: Player) => room.view(p).activeCase!.puzzles.flatMap((z) => z.clues.map((x) => x.id));
  const lastLog = (room: Room, p: Player) => room.view(p).log.at(-1)!.text;
  /** Every clue and tool of the case is held by somebody still in the room. */
  const total = initiation.puzzles.flatMap((z) => Object.values(z.clues).flat()).length;
  const allHeld = (room: Room) => {
    const snap = room.snapshot().active!.holders!;
    expect(snap).toHaveLength(total);
    for (const [, ids] of snap) {
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) expect(room.players.has(id)).toBe(true);
    }
  };

  it("announces a nap and a wake-up once each, for lost connections and for idling", () => {
    const { room, conns, ana, ben } = setup();
    room.disconnect(ben, conns[1]);
    expect(lastLog(room, ana)).toBe("Ben has taken a nap.");
    expect(room.view(ana).players[1].asleep).toBe(true);
    const n = room.view(ana).log.length;
    room.setIdle(ben, true); // already napping: nothing new to say
    expect(room.view(ana).log).toHaveLength(n);
    room.resume(ben.token, conn());
    expect(room.view(ana).players[1].asleep).toBe(true); // back online but still idle
    room.setIdle(ben, false);
    expect(lastLog(room, ana)).toBe("Ben has woken up from their nap.");
    expect(room.view(ana).players[1].asleep).toBe(false);
  });

  it("never naps a solo player", () => {
    const room = new Room("SOLO", "solo", []);
    const p = room.join("Eve", conn());
    room.setIdle(p, true);
    expect(room.view(p).you.asleep).toBe(false);
  });

  it("deals clues only to players who are awake when the case opens", () => {
    const { room, ana, ben, cy } = setup();
    room.setIdle(cy, true);
    room.openCase(ana, "initiation");
    expect(held(room, cy)).toBe(0);
    expect(held(room, ana) + held(room, ben)).toBe(total);
    allHeld(room);
  });

  it("keeps a napping player's clues until the host hands them over, for good", () => {
    const { room, conns, ana, ben, cy } = setup();
    room.openCase(ana, "initiation");
    const bens = held(room, ben);
    const cys = clueIds(room, cy);
    expect(() => room.handOver(ana, ben.id, cy.id)).toThrow("Ben is awake");

    room.disconnect(ben, conns[1]);
    expect(held(room, ben)).toBe(bens); // napping alone moves nothing
    expect(() => room.handOver(cy, ben.id, cy.id)).toThrow("Only the host");
    room.handOver(ana, ben.id, cy.id);
    expect(lastLog(room, ana)).toBe("Ben has handed their clues to Cy.");
    expect(held(room, ben)).toBe(0);
    expect(held(room, cy)).toBeGreaterThan(cys.length - 1);
    expect(() => room.handOver(ana, ben.id, cy.id)).toThrow("isn't holding any clues");

    room.resume(ben.token, conn());
    expect(held(room, ben)).toBe(0); // waking up doesn't bring them back
    allHeld(room);
  });

  it("won't hand clues to another napping player", () => {
    const { room, ana, ben, cy } = setup();
    room.openCase(ana, "initiation");
    room.setIdle(ben, true);
    room.setIdle(cy, true);
    expect(() => room.handOver(ana, ben.id, cy.id)).toThrow("napping too");
  });

  it("moves a shared clue into the teammate's inventory", () => {
    const room = new Room("GIVE", "coop", [initiation]);
    const ana = room.join("Ana", conn());
    const ben = room.join("Ben", conn());
    room.openCase(ana, "initiation");
    const cipher = room.view(ana).activeCase!.puzzles[0].clues.find((x) => x.kind === "cipher")!;
    expect(clueIds(room, ben)).not.toContain(cipher.id);

    room.share(ana, [cipher.id], ben.id);
    expect(clueIds(room, ana)).not.toContain(cipher.id);
    expect(clueIds(room, ben)).toContain(cipher.id);
    expect(lastLog(room, ana)).toBe('gave "Welcome note" to Ben.');
    allHeld(room);

    expect(() => room.share(ana, [cipher.id], ben.id)).toThrow("aren't holding");
    expect(() => room.share(ben, [cipher.id], ben.id)).toThrow("Pick a teammate");
    expect(() => room.share(ben, ["lockbox/Reader/0"], ana.id)).toThrow("aren't holding"); // still locked
    room.setIdle(ana, true);
    expect(() => room.share(ben, [cipher.id], ana.id)).toThrow("Ana is napping");
  });

  it("lets only the host send a napping player home, leaving their clues with the host", () => {
    const { room, conns, ana, ben, cy } = setup();
    for (const name of ["D", "E", "F"]) room.join(name, conn());
    expect(() => room.join("late", conn())).toThrow("full");
    room.openCase(ana, "initiation");

    expect(() => room.sendHome(ana, ben.id)).toThrow("Ben is awake");
    room.disconnect(ben, conns[1]);
    expect(() => room.sendHome(cy, ben.id)).toThrow("Only the host");
    expect(() => room.sendHome(ana, ana.id)).toThrow(GameError);
    room.sendHome(ana, ben.id);
    expect(room.players.has(ben.id)).toBe(false);
    expect(lastLog(room, ana)).toMatch(/^Ben was sent home/);
    allHeld(room);
    expect(room.join("late", conn()).name).toBe("late");
  });

  it("stays solvable when the only holder of a role goes home", () => {
    const room = new Room("HOME", "coop", [initiation]);
    const ana = room.join("Ana", conn());
    const ben = room.join("Ben", conn());
    room.openCase(ana, "initiation");
    room.leave(ben);
    expect(lastLog(room, ana)).toBe("Ben went home and left their clues with Ana.");
    expect(held(room, ana)).toBe(total);
  });

  it("keeps inventories and nap state across a host refresh", () => {
    const { room, conns, ana, ben, cy } = setup();
    room.openCase(ana, "initiation");
    room.disconnect(ben, conns[1]);
    room.handOver(ana, ben.id, cy.id);
    const before = clueIds(room, cy);
    const copy = Room.restore(JSON.parse(JSON.stringify(room.snapshot())), [initiation]);
    const cy2 = copy.resume(cy.token, conn());
    expect(clueIds(copy, cy2)).toEqual(before);
    expect(copy.view(cy2).players.map((p) => p.asleep)).toEqual([false, true, false]);
    expect(lastLog(copy, cy2)).toBe("Ben has handed their clues to Cy."); // no fresh nap announcements

    // A snapshot from before inventories existed gets a fresh deal.
    const old = JSON.parse(JSON.stringify(room.snapshot()));
    delete old.active.holders;
    allHeld(Room.restore(old, [initiation]));
  });
});

describe("codes and snapshots", () => {
  it("makes readable codes", () => {
    for (let i = 0; i < 50; i++) expect(newRoomCode()).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
  });

  it("restores a room mid-case from a snapshot", () => {
    const room = new Room("SNAP", "coop", [initiation]);
    const a = room.join("Ana", conn());
    room.join("Ben", conn());
    room.openCase(a, "initiation");
    room.submit(a, "note", "seeds");
    room.hint(a, "whiteboard");
    const copy = Room.restore(JSON.parse(JSON.stringify(room.snapshot())), [initiation]);
    const pa = copy.resume(a.token, conn());
    const v = copy.view(pa);
    expect(v.players.map((p) => p.name)).toEqual(["Ana", "Ben"]);
    expect(v.players[1].asleep).toBe(false); // not announced until the host stops hearing from them
    expect(v.activeCase!.puzzles.find((p) => p.id === "note")!.solved).toBe(true);
    expect(v.activeCase!.hintsUsed).toBe(1);
  });
});
