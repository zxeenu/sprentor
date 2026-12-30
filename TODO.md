# TODO

What is left from the project review of 2026-12-30.

## Deployment

- [ ] Don't run the container as root.
- [ ] Move to the next major versions: mtcute 0.32 (which may also bring a newer `domutils`), Prisma 8, nanoid 6 and TypeScript 7. `bun audit` lists 23 advisories until then. They are in Prisma's command line tools, and in `domutils`, which comes with mtcute's HTML parser that sprentor doesn't use.

## Tests

- [ ] Test that `.disable` skips the queue. That code is in `index.ts`, which can't be imported without starting the bot.
