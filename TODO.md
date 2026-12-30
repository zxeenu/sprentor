# TODO

What is left from the project review of 2026-12-30.

## Deployment

- [ ] Don't run the container as root.
- [ ] Move to the next major versions: mtcute 0.32 (which may also bring a newer `domutils`), Prisma 8, nanoid 6 and TypeScript 7. `bun audit` lists 23 advisories until then. They are in Prisma's command line tools, and in `domutils`, which comes with mtcute's HTML parser that sprentor doesn't use.

## Tests

- [ ] Test that `.disable` skips the queue. That code is in `index.ts`, which can't be imported without starting the bot.
- [ ] Test `.grant_to_group`.

## Cleanup

- [ ] Move the grant check into one place. The same query is copied into the `.dlv`, `.imgbb`, `.imgbb-link` and `.story` actions.
- [ ] Delete what isn't used: `package-lock.json` (the project uses `bun.lock`), `docker-entrypoint.sh`, the commented-out code in `lib/downloader.ts`, `extractVideoID` in `lib/helpers.ts`, and `BORED_GAME_CHAT_ID` in `.env.docker.example`.
- [ ] Remove the two middlewares in `index.ts` that do nothing.
