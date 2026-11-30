# Notes for AI assistants

Read [PROJECT.md](PROJECT.md) first (vision, decisions, workflow), then [README.md](README.md) (how to run, build and add cases). Track all work in [GitHub Issues](https://github.com/Chenbisan/codebreakers-club/issues); don't keep separate to-do lists in markdown.

House rules:
- Every published update: bump `APP_VERSION` in `src/client/version.ts` and add a player-facing entry at the top of `CHANGELOG.md` (`MAJOR.MINOR.PATCH` + `a`/`b` stage letter).
- Pushing to `main` deploys to GitHub Pages. Reference the issue in the fixing commit (`Fixes #N`).
- Run `npm run typecheck` and `npm test` before pushing. New cases need solvability tests, with ciphertext generated via `src/shared/ciphers.ts`, never pasted.
- Keep it lean: no new dependencies or frameworks unless clearly worth it.
- **Preview before generating art.** For any art change, first show a free mockup (sketch the proposed layout over the current art, or compare existing versions) and get approval. Never iterate on paid image generation without the owner seeing the direction.
- No text baked into generated images; prompts start from `art/prompts/style.txt` with `art/eve-sheet.png` as the style reference. Log every generated image (the tool does this).
- Never commit, echo or ask for API keys. Keys live in the cloud environment's network secrets.
