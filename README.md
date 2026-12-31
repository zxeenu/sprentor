# Sprentor

A Telegram bot that runs on your own account. It watches for messages that start with a dot, such as `.dlv`, and only does what you, the admin, allowed each person to use.

- **Downloads** videos and audio from a link.
- **Story videos:** friends ask with `.story`, and [Story studio](https://github.com/zxeenu/story-studio) makes the video. A chat can also tell one long story together.
- **Quotes** that a chat wants to remember.
- **Uploads pictures** to imgbb.

## Commands

| Command | What it does |
|---|---|
| `.dlv <link>` | Sends the video |
| `.dla <link>` | Sends only the audio |
| `.story <idea>` | Asks for a story video, or the next episode in saga mode |
| `.story` | Has the studio make something up. As a reply, it uses that message |
| `.story remix` | In saga mode, mixes everything that the chat came up with into one mess |
| `.quote` | Saves the message you reply to, or shows a random one from that chat |
| `.imgbb`, `.steal`, `.yoink` | Uploads the picture you reply to, or the whole album |
| `.imgbb-link` | Sends the link to the imgbb page |
| `.help`, `.commands` | Lists what you can use in that chat |

Only for the admin:

| Command | What it does |
|---|---|
| `.grant .dlv` | As a reply, lets that person use a command in this chat |
| `.revoke .dlv` | As a reply, takes it away again |
| `.grant_to_group .dlv` | Lets everyone who is in this chat now use it |
| `.disable .dlv`, `.enable .dlv` | Switches a command off or on, in every chat |
| `.story-reset` | Resets the story limits in this chat |
| `.story-set` | Shows or changes the settings for story videos |
| `.story-set saga` | Starts, loads and undoes the stories a chat tells together |

Sprentor reacts 👀 when it has started, 👍 when it's done, and 👎 when it didn't work or isn't allowed right now. Someone who was never granted a command gets no answer at all.

## Who can use what

The admin can use everything. Anyone else needs a grant for each command, in each chat.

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

`.story the time Dave got locked in the airlock`, or `.story` as a reply to a message, asks Story studio for a video. With no idea at all, the studio picks a kind of story and an idea itself. Sprentor saves the request in a shared Turso database, reacts 👀 and carries on. The studio does the rest when it's on. A request goes stale after 12 hours (`stale_at`), and is then neither made nor posted.

The studio makes the tables in that database. Until it has, `.story` reacts 👎 and logs why.

Set `STORY_EVENTS_URL` and `STORY_EVENTS_TOKEN` in `.env.docker`, then allow people with `.grant .story` or `.grant_to_group .story`. Each person gets 3 stories in 24 hours, and everyone together 10, over all chats. The admin has no limit.

The admin can reset the limits in a chat. `.story-reset` does it for everyone there, and as a reply only for that person. It also works as a reply to sprentor's "Try again tomorrow". Stories from before the reset no longer count for them in that chat. Other chats keep their limits.

When a video has been posted, the 👀 on the request becomes 👍. If it didn't work out, or came too late, it becomes 👎. The studio writes this down in a second table, `updates`, which sprentor looks at every 10 seconds.

### Changing the studio's settings

Only the admin can do this:

```
.story-set               shows every setting
.story-set length        shows what one can be
.story-set length 1:30   changes it
.story-set pause         stops taking requests, until .story-set resume
```

The studio checks the change, and sprentor posts its answer, usually within 20 seconds. If the studio is off, the change waits for up to an hour. The settings are explained in [the studio's README](https://github.com/zxeenu/story-studio#settings-for-requests).

### Sagas

In saga mode, every `.story` in a chat adds an episode to the story that the chat tells together. The studio keeps track of it, and sprentor only passes on what was typed. The admin turns it on, for all chats at once:

```
.story-set saga on                            turns saga mode on, or off again
.story-set saga                               shows which saga is open in this chat
.story-set saga new Toaster Wars: the plot    starts one, with a context if you like
.story-set saga load Toaster Wars             goes on with an older one
.story-set saga list                          shows all sagas of this chat
.story-set saga undo                          takes the last line out
.story-set saga rename Bread Wars             renames the open one
```

`.story remix` makes one mess of the whole saga, and `.story remix Toaster Wars` does that to another one from the same chat. Everyone who can use `.story` can do this, and it counts towards their limit. Everything after `.story-set` is cut off after 200 letters, so write a longer context on the studio's **Sagas** page. More about sagas is in [the studio's README](https://github.com/zxeenu/story-studio#sagas).

## Settings to know about

Sprentor checks its settings before it starts. If one is missing or wrong, it stops, and the log names each of them. `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `DATABASE_URL` and `DOWNLOADS_PATH` are required. The others can be left empty: without `IMGBB_API_KEY` or `STORY_EVENTS_URL`, only `.imgbb` or `.story` fails.

`ADMIN_USER_ID` in `.env.docker` is your numeric Telegram ID. The admin is known by that and not by username, and without it nobody is the admin. If it's missing, the log shows the ID of the account that sprentor is signed in to.

Downloaded videos and audio older than a day are deleted when sprentor starts, and every 6 hours after that.

## Running it with Docker

1. Copy `.env.example` to `.env`, and set the three folders where the database, the downloads and the Telegram login are kept.
2. Copy `.env.docker.example` to `.env.docker`, and fill it in.
3. Run `sh setup.sh`, which makes the folders.
4. Run `docker network create home-server-net`, if there is no such network yet.
5. Run `docker compose run --rm app` once, and sign in to Telegram when it asks. Then stop it with Ctrl+C.
6. Run `docker compose up -d --build`.

## Restarting from afar

On GitHub, open Actions > Restart Sprentor > Run workflow. It restarts the container and checks that it stays up. It also gets the newest yt-dlp, which helps when downloads stop working. It does not pick up new code or changes to `.env.docker`: for those, run the Deploy Sprentor workflow.

## Tests before a deploy

A push to `main` runs the typecheck and the tests first, and only deploys when they pass. Pull requests run them too. The tests that download from YouTube are skipped there. They run where yt-dlp is installed.

## Formatting

Biome formats the staged files before every commit. `bun install` switches that on. To format everything by hand: `bun run format`.

## Working on the code

You need [Bun](https://bun.com), ffmpeg and [yt-dlp](https://github.com/yt-dlp/yt-dlp). Then:

```bash
bun install
bunx --bun prisma migrate dev
bunx --bun prisma generate
bun --watch index.ts               # runs sprentor, and restarts it when the code changes
bun test                           # all tests
bun test --watch downloader.test.ts   # one file, again after every change
```

How it all fits together is in [`ARCHITECTURE.MD`](ARCHITECTURE.MD), and what's planned in [`TODO.md`](TODO.md).
