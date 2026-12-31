# sprentor

To install dependencies:

```bash
bun install
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
  -o /usr/local/bin/yt-dlp
sudo chmod +x /usr/local/bin/yt-dlp

sudo apt install ffmpeg
```

To run:

```bash
bun run index.ts
```

To test continuously:

```bash
bun test --watch
```

To run new code forever:

```bash
bun --watch index.ts
```

This project was created using `bun init` in bun v1.3.6. [Bun](https://bun.com) is a fast all-in-one JavaScript runtime.

To run a single test forever:

```bash
bun test --watch downloader.test.ts
```

Prisma

```bash
bunx --bun prisma migrate dev --name init
bunx --bun prisma generate
```

Test Count
3

## Which commands can I use?

`.help` or `.commands` lists the commands that you can use in that chat. Like the others, it has to be granted first: `.grant .help` or `.grant_to_group .help`.

## Switching commands off

Only the admin can do this. It works in every chat, for everyone but the admin, and lasts until it's undone, also after a restart.

- `.disable .dlv` switches one command off, under all its names. `.enable .dlv` switches it back on.
- `.disable all` switches everything off. `.enable all` undoes that, but a command that was switched off by name stays off.

It works at once, also for commands that are still waiting their turn. One that is already running is not stopped. Whoever uses a command that's off gets a 👎, and `.help` shows what's off. Grants are kept.

## Downloads

`.dlv <link>` sends the video, and `.dla <link>` only the audio, as a track. Both also work as a reply to a message that starts with the link. From a playlist, `.dla` sends one track.

## Quotes

`.quote` as a reply saves that message, and on its own it shows a random one that was saved in that chat. Only text is saved, and it stays when the message is deleted. Quotes are kept in sprentor's database.

## Story requests

`.story the time Dave got locked in the airlock`, or `.story` as a reply to a message, asks Story studio for a video. Sprentor saves the request in a shared Turso database, reacts 👀 and carries on. The studio does the rest when it's on. A request goes stale after 12 hours (`stale_at`), and is then neither made nor posted.

The studio makes the `events` table. Until it has, `.story` reacts 👎 and logs why.

Set `STORY_EVENTS_URL` and `STORY_EVENTS_TOKEN` in `.env.docker`, then allow people with `.grant .story` or `.grant_to_group .story`. Each person gets 3 stories in 24 hours, and everyone together 10, over all chats. The admin has no limit.

The admin can reset the limits in a chat. `.story-reset` does it for everyone there, and as a reply only for that person. It also works as a reply to sprentor's "Try again tomorrow". Stories from before the reset no longer count for them in that chat. Other chats keep their limits.

When a video has been posted, the 👀 on the request becomes 👍. If it didn't work out, or came too late, it becomes 👎. The studio writes this down in a second table, `updates`, which sprentor looks at every 10 seconds.

`.story-set` changes the studio's settings for these videos. Only the admin can use it. On its own it shows them all, `.story-set length` shows what the length can be, and `.story-set length 1:30` changes it. `.story-set pause` and `.story-set resume` stop and start taking requests. The studio checks the change and sprentor posts its answer, usually within 20 seconds. If the studio is off, the change waits for up to an hour.

## Settings to know about

Sprentor checks its settings before it starts. If one is missing or wrong, it stops, and the log names each of them. `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `DATABASE_URL` and `DOWNLOADS_PATH` are required. The others can be left empty: without `IMGBB_API_KEY` or `STORY_EVENTS_URL`, only `.imgbb` or `.story` fails.

`ADMIN_USER_ID` in `.env.docker` is your numeric Telegram ID. The admin is known by that and not by username, and without it nobody is the admin. If it's missing, the log shows the ID of the account that sprentor is signed in to.

Downloaded videos and audio older than a day are deleted when sprentor starts, and every 6 hours after that.

## Restarting from afar

On GitHub, open Actions > Restart Sprentor > Run workflow. It restarts the container and checks that it stays up. It also gets the newest yt-dlp, which helps when downloads stop working. It does not pick up new code or changes to `.env.docker`: for those, run the Deploy Sprentor workflow.

## Tests before a deploy

A push to `main` runs the typecheck and the tests first, and only deploys when they pass. Pull requests run them too. The tests that download from YouTube are skipped there. They run where yt-dlp is installed.

## Formatting

Biome formats the staged files before every commit. `bun install` switches that on. To format everything by hand: `bun run format`.
