# Code review tracker

Findings from the code review of 2026-11-30 (Google code review standard), with status. Update the status as items are fixed, and add the version that shipped the fix.

Legend: ✅ fixed · 🔧 in progress · ⬜ open

## Blockers

| # | Status | Issue | Where | Fix |
|---|---|---|---|---|
| 1 | ✅ 0.1.2a | Chat notifications, unread badge and the open Radio panel stopped updating after 100 log entries (the log is capped at 100 and new entries were found by array length). Same-named players also hid each other's toasts. | `src/game/room.ts` `addLog`, `src/client/ui/game.ts` `update` / `announce` | Every `LogEntry` has a room-lifetime `seq` and a `whoId`; the client tracks the last seq it announced (`src/client/ui/log.ts`). Views get a copy of the log. Covered by `tests/log.test.ts`. |
| 2 | ⬜ | A player who leaves keeps their seat and role forever. Away players are dealt roles, so a case can become unsolvable (clues go to a ghost), and ghosts count toward the 6-player cap. | `src/game/room.ts` `caseView` → `assignRoles` over all players | Deal roles over connected players only (stable order); let the host remove away players, or drop them after N minutes away. |
| 3 | ⬜ | No tests for the networking/signing layer (join, forged/replayed messages, seat binding, host-key trust, resume, host close). | `src/client/net/session.ts`, `src/client/net/sign.ts` | Vitest suite running a host and guests over the BroadcastChannel fallback in a DOM-like environment. |
| 4 | ⬜ | A guest resuming against a host that's gone hangs forever on "Heading to the clubhouse…" with no message or way out. | `GuestSession.resume` (no timeout); `main.ts` hides the status banner until a game exists | Timeout like `join` ("That clubhouse isn't open anymore"); show the status banner on the loading screen. |
| 5 | ⬜ | Whoever answers a guest's join first becomes the trusted host key (trust on first use), so a listener on the channel can hijack or lock out a joining guest. | `GuestSession.onWire` | Put a short host-key fingerprint in the invite link and code chip (`?join=CODE&hk=…`) and require it. |
| 6 | ⬜ | Guest messages get their counter before an async sign, so two quick actions can be sent out of order and the second dropped as a replay. | `GuestSession.send` | Chain signing in order, like `HostSession.guestConn` does. |

## Nits

| Status | Issue |
|---|---|
| ⬜ | `session.ts` header comment says localStorage; the host snapshot is in sessionStorage. |
| ⬜ | Leftovers from the Node-server era: `emptySince` / `markEmpty` (room.ts), unused `create` ClientMsg and always-empty `token` fields (protocol.ts, session.ts). |
| ⬜ | Id length limit `64` repeated in `session.ts` `apply`; add it to `LIMITS`. |
| ⬜ | `game.ts` is ~800 lines in one class; move the panel builders into their own module. |
| ✅ 0.1.2a | "Is this my event?" compared display names; now uses `whoId`. |
| ⬜ | Unsigned heartbeat / hello / presence pings can hide the "host away" banner or keep away players looking connected (accepted trade-off, as in Potato Quiz). Add a comment. |
| ⬜ | Radio panel refocuses its input on every re-render, popping the phone keyboard on each incoming message. |
| ⬜ | *Go home* in solo discards the game with no confirmation. |
| ⬜ | Failed Supabase subscribe doesn't remove the half-open channel before rejecting (`channel.ts`). |
| ⬜ | No formatter or linter config; line lengths vary. Add Prettier + ESLint to CI. |

## Not reviewed

- Live Supabase behaviour under load, and the SVG art in `src/client/scenes.ts` beyond the hotspot tests.
