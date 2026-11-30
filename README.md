# Codebreaker's Club

An escape-room style cipher game for 1–6 players, in the browser.

**New here? Start with [PROJECT.md](PROJECT.md)** for the vision, design intent, decisions and workflow. Work is tracked in [GitHub Issues](https://github.com/Chenbisan/codebreakers-club/issues).

Eve started a codebreaking club with friends she met at school. The club is so good that people around the world mail them puzzles. Eve's mom brings the mail out to the club's clubhouse in Eve's backyard: a little watermelon-pink shed with a green tin roof. Everyone comes over to crack the puzzles together.

## Run it

A static site: no game server. Requires Node 22+ to build.

```bash
npm install
```

```bash
npm run dev        # http://localhost:5173
```

```bash
npm test           # vitest: ciphers, room engine, multiplayer + signing, case validity/solvability
```

```bash
npm run build      # static site in dist/
```

Pushing to `main` runs `.github/workflows/pages.yml`: typecheck, test, build, deploy to GitHub Pages.

## Versioning

The current version shows in the bottom-left corner. Clicking it opens the changelog, rendered from `CHANGELOG.md`. Versions are `MAJOR.MINOR.PATCH` plus a stage letter: `a` = alpha, `b` = beta, none = full release (e.g. `0.1.0a`).

With every published update:

1. Bump `APP_VERSION` in `src/client/version.ts`.
2. Add a matching `## <version> — <YYYY-MM-DD>` entry at the top of `CHANGELOG.md`, written for players.

`tests/version.test.ts` fails the build if the two disagree.

## Multiplayer

Same approach as Potato Quiz, on the same Supabase project (channels are prefixed `cbc-`):

- **The host's browser runs the game.** It holds the room state, checks answers, and sends each player only their own role's clues over a Supabase Realtime broadcast channel. Solo games never touch the network.
- **Signed messages** (ECDSA P-256): guests sign every action with a per-browser key, bound to their seat on join, with an increasing counter, so moves can't be faked or replayed. The host signs replies, and guests trust the host key from its first answer.
- **Refresh-safe:** the host's room is saved in the tab's sessionStorage, so host and guests can refresh and keep their seats. Closing the host's tab or pressing *Go home* ends the clubhouse for everyone.
- **Presence:** the host sends a heartbeat every 4 s. Guests ping back, take a *nap* (Zs over their avatar, announced to everyone) after 15 s of silence or 3 minutes without input, and wake up automatically. The host can hand a napping player's clues to someone awake, or send them home to free the seat.
- **Testing without Supabase:** add `?local` to the URL to use a BroadcastChannel between tabs in the same browser.

Trade-off: there's no server, so a determined player could read other roles' clues (or answers) from devtools. That's fine for friends playing together. Put answers behind a server or a Supabase Edge Function if it ever needs to be cheat-proof.

## How it plays

- **Title screen:** pick a name, then **Play solo**, **Host a clubhouse** (gets a 4-character code), or **Join friends** with a code. Click the code chip in-game to copy an invite link (`?join=ABCD`).
- **Point-and-click clubhouse:** four walls (The Pink Door, The Window, The Desk, The Lounge). Turn with the edge arrows or ←/→, or jump with the **Map** (M). Hover or tap objects to inspect them. Clicking anywhere else in the room makes a burst of magic sparkles.
- **Dashboard:** Map · Mail · Case File · Backpack (cipher tools + notepad) · Radio (team chat + event log).
- **Mail:** each letter in the basket by the door is a *case*. The group opens one together. A case's clues are hidden in objects around the clubhouse, and objects with new clues sparkle.
- **Co-op info split:** each case defines 1–6 roles. When a case opens, its clues and tools are dealt by role, round-robin, to the players who are awake: extra players share roles, fewer players hold several, and solo holds all. You only see the clues you hold, so you have to talk. After the deal a clue only moves when its holder gives it to a teammate (*Give to…*), the host hands over a napping player's clues, or a player goes home (clues nobody else holds go to the host).

**Right now the basket is empty on purpose.** The clubhouse is fully navigable with no puzzles, so the navigation can be tested first.

## Adding a case (new mail)

1. Create `src/game/content/cases/<id>.ts` exporting a `CaseDef` (see `src/game/content/types.ts`).
2. Add it to `CASES` in `src/game/content/index.ts`. Order = delivery order in the basket.
3. Run `npm test`. Every registered case is checked for valid roles, hotspots, and unlock chains.

`src/game/content/examples/initiation.ts` is a complete, tested template (not registered). It uses Caesar, Vigenère (acrostic key), Morse (blinking window), and a book cipher across two roles. To try it in game, add `initiation` to `CASES`.

Key rules:

- Players only see the clues they hold (dealt by role when the case opens), and only for unlocked puzzles.
- **Generate ciphertext from plaintext** with `src/shared/ciphers.ts` instead of pasting it, and add a solvability test like those in `tests/cases.test.ts`.
- **`spot`** places a clue on a clickable object. **`lockSpot`** is where the answer is typed. Valid spot ids are in `src/client/scenes.ts`: `door`, `front-windows`, `mail-basket`, `clock`, `window`, `walkie`, `whiteboard`, `notebook`, `roster`, `side-window`, `snacks`, `beanbag`.
- A `morse-lamp` clue on `window` also blinks Eve's upstairs window in the painting itself.
- Tools (`caesar-wheel`, `vigenere-table`, `morse-card`) go in the Backpack of whoever holds that role.

## Layout

```
src/shared/          protocol.ts (message types), ciphers.ts (pure cipher helpers)
src/game/            room.ts (clubhouse state, roles, answers, snapshots)
src/game/content/    index.ts (registered cases), types.ts, examples/
src/client/          main.ts, scenes.ts (SVG walls + hotspots)
src/client/net/      session.ts (host/guest), channel.ts (Supabase / BroadcastChannel), sign.ts
src/client/ui/       title.ts, game.ts (scenes, dashboard, panels), clues.ts, tools.ts
tests/               vitest suites
```

## Art generation (dev-time only)

`tools/gen_image.py` generates art with Gemini image models; the game itself never calls it. Prompts live in `art/prompts/` (`style.txt` is the shared style block), and every image is logged with an estimated cost in `art/generation-log.jsonl`. Spending is capped by the monthly limit on the Google Cloud billing account; `--spent` prints the estimated total. The API key is a network secret on the cloud environment (header `x-goog-api-key` for `generativelanguage.googleapis.com`); locally, set `GEMINI_API_KEY`.

```bash
python3 -I tools/gen_image.py --prompt-file art/prompts/eve-sheet.txt --out art/eve-sheet.png --ref art/style-ref.png
```
