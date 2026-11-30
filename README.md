# Codebreaker's Club

An escape-room style cipher game for 1–6 players, in the browser.

Eve started a codebreaking club with friends she met at school. The club is so good that people around the world mail them puzzles. Eve's mom brings the mail out to the club's clubhouse in Eve's backyard: a little watermelon-pink shed with a green tin roof. Everyone comes over to crack the puzzles together.

## Run it

Requires Node 22+.

```bash
npm install
```

```bash
npm run dev        # client on http://localhost:5173 (hot reload), server on :8787
```

```bash
npm run build && npm start   # one process serves the built client + WebSocket on :8787 (PORT to override)
```

```bash
npm test           # vitest: ciphers, room engine, case validity/solvability
```

```bash
npm run typecheck
```

## How it plays

- **Title screen:** pick a name, then **Play solo**, **Host a clubhouse** (gets a 4-character code), or **Join friends** with a code. Invite links work too: `http://host/#ABCD`.
- **Point-and-click clubhouse:** four walls (The Pink Door, The Desk, The Window, The Lounge). Turn with the edge arrows or ←/→, or jump with the **Map** (M). Hover or tap objects to inspect them.
- **Dashboard:** Map · Mail · Case File · Backpack (cipher tools + notepad) · Radio (team chat + event log).
- **Mail:** each letter in the basket by the door is a *case*. The group opens one together. A case's clues are hidden in objects around the clubhouse, and objects with new clues sparkle.
- **Co-op info split:** each case defines 1–6 roles, dealt round-robin to players. Extra players share roles, fewer players hold several, and solo holds all. You only see your roles' clues, so you have to talk.
- A refresh or a dropped connection resumes your seat automatically.

**Right now the basket is empty on purpose.** The clubhouse is fully navigable with no puzzles, so the navigation can be tested first.

## Adding a case (new mail)

1. Create `src/server/content/cases/<id>.ts` exporting a `CaseDef` (see `src/server/content/types.ts`).
2. Add it to `CASES` in `src/server/content/index.ts`. Order = delivery order in the basket.
3. Run `npm test`. Every registered case is checked for valid roles, hotspots, and unlock chains.

`src/server/content/examples/initiation.ts` is a complete, tested template (not registered). It uses Caesar, Vigenère (acrostic key), Morse (blinking window), and a book cipher across two roles. To try it in game, add `initiation` to `CASES`.

Key rules:

- **Answers stay on the server.** Clients only receive their own roles' clues, and only for unlocked puzzles.
- **Generate ciphertext from plaintext** with `src/shared/ciphers.ts` instead of pasting it, and add a solvability test like those in `tests/cases.test.ts`.
- **`spot`** places a clue on a clickable object. **`lockSpot`** is where the answer is typed. Valid spot ids are in `src/client/scenes.ts`: `door`, `mail-basket`, `clock`, `whiteboard`, `notebook`, `window`, `walkie`, `roster`, `snacks`, `beanbag`.
- A `morse-lamp` clue on `window` also blinks Eve's bedroom window in the scene itself.
- Tools (`caesar-wheel`, `vigenere-table`, `morse-card`) go in the Backpack of whoever holds that role.

## Layout

```
src/shared/      protocol.ts (wire types), ciphers.ts (pure cipher helpers)
src/server/      index.ts (HTTP + WebSocket), rooms.ts (clubhouse state, roles, answers)
src/server/content/   index.ts (registered cases), types.ts, examples/
src/client/      main.ts, net.ts (reconnecting socket), scenes.ts (SVG walls + hotspots)
src/client/ui/   title.ts, game.ts (scenes, dashboard, panels), clues.ts, tools.ts
tests/           vitest suites
```

The server is authoritative: one in-memory room per clubhouse code, up to 6 players, idle rooms dropped after 30 minutes. State is lost on restart, so add persistence when cases get long.
