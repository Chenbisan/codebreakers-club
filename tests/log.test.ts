import { describe, expect, it } from "vitest";
import { entriesAfter, lastSeq } from "../src/client/ui/log.ts";
import { Room, type RoomSnapshot } from "../src/game/room.ts";
import type { ServerMsg } from "../src/shared/protocol.ts";

const conn = () => ({ send: (_m: ServerMsg) => {} });

describe("room log", () => {
  it("keeps finding new entries after the log is trimmed to 100", () => {
    const room = new Room("LOGS", "coop", []);
    const a = room.join("Ana", conn());
    const b = room.join("Ben", conn());
    let seen = lastSeq(room.view(b).log);

    for (let i = 1; i <= 150; i++) {
      room.chat(a, `msg ${i}`);
      const log = room.view(b).log;
      const fresh = entriesAfter(log, seen);
      // Every single chat is noticed, including after the cap kicks in.
      expect(fresh.map((e) => e.text)).toEqual([`msg ${i}`]);
      seen = lastSeq(log);
    }
    const log = room.view(b).log;
    expect(log).toHaveLength(100);
    expect(log.every((e, i) => i === 0 || e.seq === log[i - 1].seq + 1)).toBe(true);
  });

  it("marks entries with the player's id, so same-named players stay distinct", () => {
    const room = new Room("SAME", "coop", []);
    const s1 = room.join("Sam", conn());
    const s2 = room.join("Sam", conn());
    room.chat(s2, "hi");
    const last = room.view(s1).log.at(-1)!;
    expect(last.whoId).toBe(s2.id);
    expect(last.whoId).not.toBe(s1.id);
  });

  it("hands out a copy, so later entries don't change an earlier state", () => {
    const room = new Room("COPY", "solo", []);
    const p = room.join("Eve", conn());
    const before = room.view(p).log;
    const n = before.length;
    room.chat(p, "later");
    expect(before).toHaveLength(n);
  });

  it("continues numbering after a snapshot restore, including old snapshots without seq", () => {
    const room = new Room("SNAP", "coop", []);
    const p = room.join("Ana", conn());
    room.chat(p, "one");
    const restored = Room.restore(JSON.parse(JSON.stringify(room.snapshot())), []);
    const rp = restored.resume(p.token, conn());
    const top = lastSeq(restored.view(rp).log);
    restored.chat(rp, "two");
    expect(lastSeq(restored.view(rp).log)).toBe(top + 1);

    const legacy = room.snapshot() as RoomSnapshot;
    legacy.log = legacy.log.map(({ seq: _seq, ...e }) => e) as RoomSnapshot["log"];
    const old = Room.restore(JSON.parse(JSON.stringify(legacy)), []);
    const op = old.resume(p.token, conn());
    const seqs = old.view(op).log.map((e) => e.seq);
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
  });
});
