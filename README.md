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

## Story requests

`.story the time Dave got locked in the airlock`, or `.story` as a reply to a message, asks Story studio for a video. Sprentor saves the request in a shared Turso database, reacts 👀 and carries on. The studio does the rest when it's on. A request goes stale after 12 hours (`stale_at`), and is then neither made nor posted.

The studio makes the `events` table. Until it has, `.story` reacts 👎 and logs why.

Set `STORY_EVENTS_URL` and `STORY_EVENTS_TOKEN` in `.env.docker`, then allow people with `.grant .story` or `.grant_to_group .story`. Each person gets 3 stories in 24 hours, and everyone together 10. The admin has no limit.
