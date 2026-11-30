import { describe, expect, it } from "vitest";
import type { ServerMsg } from "../src/shared/protocol.ts";
import { initiation } from "../src/server/content/examples/initiation.ts";
import { GameError, Room, RoomManager, assignRoles } from "../src/server/rooms.ts";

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
    expect(room.view(p).you.connected).toBe(false);
    expect(room.resume(p.token, conn()).id).toBe(p.id);
    expect(() => room.resume("bogus", conn())).toThrow(GameError);
  });
});

describe("RoomManager", () => {
  it("creates readable codes and sweeps idle rooms", () => {
    const m = new RoomManager([], 1000);
    const room = m.create("coop");
    expect(room.code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    expect(m.get(room.code.toLowerCase())).toBe(room);
    room.emptySince = 0;
    m.sweep(5000);
    expect(m.size).toBe(0);
  });
});
