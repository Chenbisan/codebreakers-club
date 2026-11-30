# Codebreaker's Club: project guide

The why behind the project: vision, story, design intent, the decisions made so far and the reasons for them, and how we work. Read this before contributing.

Elsewhere:
- **[README.md](README.md):** running, building, adding a case, versioning, multiplayer, art generation commands.
- **[GitHub Issues](https://github.com/Chenbisan/codebreakers-club/issues):** every bug, cleanup and feature we plan to tackle. This is the single to-do list.
- **[CHANGELOG.md](CHANGELOG.md):** what shipped, written for players.
- **[docs/characters.md](docs/characters.md):** the cast. **[docs/art-prompts.md](docs/art-prompts.md):** image prompts.

---

## Vision

An escape-room style puzzle game about **ciphers and codebreaking**, played in the browser **solo or co-op with up to 6 friends**. It should feel like the point-and-click learning games of the 1990s, especially the **JumpStart 3rd Grade / 5th Grade** era: a cozy place you explore by clicking around, objects that do silly things when you poke them, and puzzles that teach something real (here: how codes and ciphers work).

It's a hobby project, not a commercial one: no ads, no accounts, no monetization, and running costs should stay near zero.

**Status:** alpha (`0.1.xa`). Navigation, co-op and the puzzle engine work; the mail basket is intentionally empty until the first real case is written.

## Story and world

- **Eve**, a 12-year-old Filipino American girl, started a codebreakers club with five friends from school, boys and girls. Six members in all.
- They're so good that **people from around the world mail them letters and puzzles**. **Eve's mom** collects the mail and puts it in the club's mail basket.
- The club meets in a **clubhouse in Eve's backyard**: a little shed painted watermelon pink with a green tin roof, decorated watermelon-everything inside.
- When the club goes into **puzzle-solving mode, every member transforms** into a magical girl / magical boy "Codebreaker form". Eve's black hair turns watermelon pink, and her compact opens into a glowing cipher wheel.
- Each **letter is a case**: a short story from the sender plus a set of puzzles hidden around the clubhouse.

**The clubhouse layout** (keep all art consistent with this; see `src/client/scenes.ts`):
- A compact **square** shed, one room inside, with a green corrugated tin roof whose ridge runs parallel to the front. Round watermelon emblem above the door outside; the half-watermelon clock hangs in the same spot inside.
- **South (front), The Pink Door:** the door is centered, with a window right beside it on each side; together they fill most of the wall. From inside, the left window looks at the big tree, and the right window at the mailbox, the path and Eve's house.
- **West, The Window:** the big curtained window looks across the lawn at Eve's house (cream siding, red-brown roof, brick chimney). One dark upstairs window is where the Morse flashlight blinks.
- **North (back), The Desk:** no window.
- **East, The Lounge:** one big window (about 40% of the wall) looking at the big tree's trunk; roster to its left, snack shelves to its right.
- In the backyard (title screen), the path leads to the front door, the mailbox stands to the west of the door, Eve's house is to the west, and the big tree to the east. Turning right from the door goes south → west → north → east.

Details on each character: [docs/characters.md](docs/characters.md).

## Design pillars

1. **Point-and-click exploration, 90s style.** Four walls of the clubhouse, turned with big edge arrows; a chunky dashboard (Map, Mail, Case File, Backpack, Radio). Clues live on objects in the room, and clicking around rewards you (magic sparkles). Ambient life everywhere: birds by day; stars, fireflies and shooting stars by night.
2. **Co-op means talking.** Each case splits its clues across 1–6 roles (asymmetric information), dealt to players round-robin when the case opens. You only see the clues you hold, so the team has to communicate; a clue can be given to a teammate, and the host can hand over the clues of a player who is napping. Solo players hold everything.
3. **Puzzles teach real codebreaking.** Caesar shifts, Vigenère, Morse, book ciphers, acrostics and more, with in-game tools (cipher wheel, Vigenère table, Morse card) and progressive hints from Eve.
4. **Theme: watermelon × magical girl.** Pink and green, cute and cozy, sparkles used sparingly.
5. **Kid-friendly and low-friction.** No install, no account, invite by link, refresh-safe, works on phones.

## Key decisions (and why)

| Decision | Why |
|---|---|
| **Web app: TypeScript + Vite, no framework** | Runs anywhere with a link; nothing to install; small and fast. Plain DOM with a tiny `h()` helper keeps dependencies minimal. |
| **Static site on GitHub Pages, no game server** | Free hosting and no server to maintain. Pushing to `main` deploys via GitHub Actions. |
| **Host-authoritative co-op over Supabase Realtime** | The host's browser runs the room (`src/game/room.ts`); guests send actions over a Realtime broadcast channel. Same approach and **same Supabase project as Potato Quiz**, with channels prefixed `cbc-`. Realtime broadcast needs no database tables. |
| **Signed messages (ECDSA P-256)** | Anyone with a room code can listen on its channel, so guests sign actions (bound to their seat, with replay counters) and the host signs replies. Same scheme as Potato Quiz. |
| **Answers live in the client bundle** | Accepted trade-off of having no server: a determined player could read clues or answers in devtools. Fine for friends; revisit (e.g. a Supabase Edge Function) only if it ever needs to be cheat-proof. |
| **Seats survive refresh via sessionStorage** | Per tab, survives reloads. The host's whole room is snapshotted there too. |
| **Solo never touches the network** | Solo runs entirely in the browser; the Supabase client is only loaded for co-op. |
| **Painted art with traced hotspots** | Backgrounds and characters are painted with Gemini image models (see Art direction). Clickable objects are invisible shapes traced over the painting in `src/client/scenes.ts`, so art can be redone without changing case content (spot ids stay stable). |
| **Day and night follow the player's clock** | Each scene has a day and a night painting, made as edits of the same image so outlines line up; they cross-fade at dawn (5–7) and dusk (18–20). `?time=day\|dusk\|night` previews a look. |
| **Text is never baked into images** | Signs, labels and UI text are drawn by the game so they stay crisp, editable and translatable. |
| **Issues are the to-do list** | One place to track work; no duplicate markdown lists. |

## How we work

- **Branches and deploys.** `main` is production: every push to `main` runs typecheck, tests and build, then deploys to GitHub Pages (`.github/workflows/pages.yml`). Do work on a branch and merge or push to `main` when it's ready to ship.
- **Track work in GitHub Issues.** Reference the issue in the commit that fixes it (`Fixes #12`) so it closes automatically when it lands on `main`.
- **Version every published update.** Format `MAJOR.MINOR.PATCH` plus a stage letter: `a` = alpha, `b` = beta, no letter = release (e.g. `0.1.2a`). Bump `APP_VERSION` in `src/client/version.ts` and add a matching entry at the top of `CHANGELOG.md`. The version shows bottom-left in the game and opens the changelog. A test fails the build if the two disagree.
- **Changelog voice.** Written for players, not developers: what changed and why they'd care, short bullets, bold lead-ins, "Fixed:" for bug fixes. Match the existing entries.
- **Tests.** Every case must pass the structural and solvability checks in `tests/cases.test.ts`, with ciphertext generated from plaintext via `src/shared/ciphers.ts`, never pasted. New engine or networking behaviour gets a test.
- **Keep it lean.** Prefer the platform and the code we already have over new dependencies; no background services; no frameworks for things a small helper can do.

## Accounts and services

| Service | What it's for | Notes |
|---|---|---|
| **GitHub Pages** | Hosting | Pages source must be **GitHub Actions** (Settings → Pages). Live at https://chenbisan.github.io/codebreakers-club/ |
| **Supabase** (shared with Potato Quiz) | Realtime broadcast for co-op | URL and publishable key are in `src/client/net/channel.ts`; they're public by design. No tables or SQL needed. |
| **Google Gemini API** | Generating art at development time only; the game never calls it | Key lives as a **network secret** on the Claude cloud environment (`x-goog-api-key` for `generativelanguage.googleapis.com`), or `GEMINI_API_KEY` locally. Billing has a **$20/month spend limit**. Every image is logged with an estimated cost in `art/generation-log.jsonl`. |

**Secrets:** never commit keys, and never paste them into chats, issues or screenshots. If one leaks, delete it and create a new one.

## Art direction

- **Look:** hand-painted 2D in the style of 1990s point-and-click learning games, blended with magical-girl anime: soft airbrushed shading, clean dark-brown outlines, chunky rounded shapes, warm storybook lighting, sparkles used sparingly.
- **Palette:** watermelon pink `#FF5C8A`, rind green `#3FA34D`, pale green `#E2F6D6`, cream `#FFF7EF`, sunny gold `#F5B731`, tiny black seed accents.
- **Shared style block:** `art/prompts/style.txt`; include it in every image prompt. **Style reference:** `art/eve-sheet.png`; pass it with `--ref` for consistency.
- **Generation:** `tools/gen_image.py` (Gemini, default model Nano Banana 2.1, `--size 2K` for backgrounds). Prefer **one information-dense image per call** (e.g. a whole character sheet) over several small ones. New walls use an existing wall as a `--ref` so the room stays consistent; day/night variants are **edits** of the same painting so hotspots still line up.
- **Files:** full-size masters in `art/source/` (WebP q95), web versions in `src/client/assets/art/` (2048–2400px WebP q82), prompts in `art/prompts/`.
- **Preview first:** before generating or changing art, show a quick mockup (the proposed layout sketched over the current art) and get approval. This saves money and avoids results nobody wanted.
- **Characters:** each club member gets one model sheet: everyday outfit and Codebreaker form (front, 3/4, back) plus dialogue expressions.

## Roadmap

The live, prioritized list is in [Issues](https://github.com/Chenbisan/codebreakers-club/issues). Broadly:

1. ~~Painted backgrounds~~ (done in 0.2.0a). Fix the remaining co-op bugs (leavers keeping roles, resume hang, host-key trust, message ordering) and add networking tests.
2. Write the **first real case** (a letter in the mail basket).
3. **Eve in the game:** dialogue portraits and speech bubbles for intros, hints and celebrations.
4. **The other five club members:** design, character select for co-op, walking sprites.
5. **Sound effects and music.**

## Open questions

- Who the other five members are: names, looks, personalities, Codebreaker forms.
- Story arc across cases: standalone letters, or a thread connecting them?
- How players pick characters when fewer than six are playing.
