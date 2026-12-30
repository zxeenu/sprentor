# TODO

What is left from the project review of 2026-12-30.

## Before the next deploy

- [ ] Set `ADMIN_USER_ID` in `.env.docker` on the server. `ADMIN_USER_NAME` is no longer used, and without the ID nobody is the admin.
- [ ] After deploying, try on real Telegram: a command in Saved Messages, `.revoke`, and `.disable .dlv` during a long download.

## Bugs

- [ ] **`.imgbb` says 👍 when imgbb refused the picture.** `actions/img_bb_store.action.ts` never checks the response. It also logs all of it, which may include the link to delete the picture.
- [ ] **`.imgbb` says nothing when the reply has no picture**, or when it isn't a reply. It should show 👎.
- [ ] **yt-dlp runs without JavaScript, so some YouTube formats may be missing.** `lib/downloader.ts` asks for `node`, but in the Docker image that is a stand-in made by Bun, which yt-dlp doesn't accept. Try `--js-runtimes bun`, or install Node or Deno in the image.
- [ ] **Failed commands count as successes.** `router.dispatch` returns `{ success: false }` and doesn't throw, but `runCommand` in `index.ts` only looks for a thrown error, so error rates stay at 0.
- [ ] **The adaptive throttle does nothing.** It runs after the command, so it can't hold one back. Remove it, or move it in front. Removing it also ends the per-user counts that grow forever.
- [ ] **A message that starts with a word like `constructor` is taken for a command**, and logs an error. `COMMAND_HANDLERS` is a plain object, so use a `Map` or `Object.hasOwn`. The lookups in `.grant`, `.grant_to_group` and `.revoke` have the same problem.
- [ ] **Downloaded pictures are never deleted.** The cleanup only covers videos.

## Deployment

- [ ] Keep yt-dlp up to date. Docker caches the layer that downloads it, so a redeploy usually keeps the old version.
- [ ] Run the typecheck and tests before deploying. A push to `main` deploys without either.
- [ ] Don't run the container as root.
- [ ] Update dependencies. `bun audit` listed 70 advisories. Start with `ws` and `nanoid`, which are used at runtime. The critical one, `cross-spawn`, is Windows-only and comes with Prisma's dev tooling.

## Tests

- [ ] Fix the error handler test in `tests/router.test.ts`. It expects `dispatch` to return `undefined`, but it returns `{ success: false, error }`.
- [ ] Separate the three tests in `tests/downloader.test.ts` that need yt-dlp, two of which also need the internet, so that the rest can run anywhere.
- [ ] Test that `.disable` skips the queue. That code is in `index.ts`, which can't be imported without starting the bot.
- [ ] Test `.grant_to_group`.

## Cleanup

- [ ] Move the grant check into one place. The same query is copied into the `.dlv`, `.imgbb`, `.imgbb-link` and `.story` actions.
- [ ] Delete what isn't used: `package-lock.json` (the project uses `bun.lock`), `docker-entrypoint.sh`, the commented-out code in `lib/downloader.ts`, `extractVideoID` in `lib/helpers.ts`, and `BORED_GAME_CHAT_ID` in `.env.docker.example`.
- [ ] Remove the two middlewares in `index.ts` that do nothing.
