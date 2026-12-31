# Architecture

## Overview

Sprentor is a Bun/TypeScript Telegram bot that dispatches dot-prefixed commands to typed action handlers. It uses MTCute for Telegram connectivity, RxJS for event processing, and Prisma with SQLite for persistent chat/user action grants.

External media commands are implemented with `yt-dlp` and `ffmpeg`. Downloaded files are cached in a host-mounted or container-mounted directory and sent back through Telegram.

## Runtime Model

```text
Telegram message
  -> MTCute Dispatcher (index.ts)
  -> Envelope and route lookup
  -> RxJS command.dispatch event
  -> Router dependency resolution and middleware
  -> Telegram action handler
  -> Telegram and/or Prisma side effects
  -> command.succeeded or command.failed event
```

The application is an intentionally small, event-driven process in `index.ts`:

1. Creates the Prisma SQLite client through `PrismaLibSql`.
2. Creates and configures the MTCute Telegram client.
3. Builds a command-to-route map from action classes.
4. Registers singleton dependencies in `createRouter()`.
5. Registers action routes.
6. Converts incoming Telegram messages into `Envelope` objects.
7. Dispatches commands through an RxJS `Subject<DomainEvent>`.
8. Puts each command's success or failure back on the event bus.
9. Starts the Telegram client and subscribes to the final streams.

## Repository Layout

```text
index.ts                 Application composition root and RxJS event pipelines
actions/                 Telegram command implementations and authorization rules
lib/                     Router, DI container, envelope, downloader, and shared types
services/                Configuration, auth, and domain event infrastructure
prisma/                  SQLite schema and migration history
prisma/migrations/       Versioned Prisma migrations
tests/                   Bun tests
.github/workflows/       Deployment automation
.env.example             Host-side Docker Compose volume settings
.env.docker.example      Settings supplied inside the application container
Dockerfile               Bun, Python, ffmpeg, and yt-dlp runtime image
docker-compose.yml       Application service and persistent mount configuration
docker-entrypoint.sh     Container start: folder ownership, dropping root, yt-dlp update, migrations
```

## Core Modules

### Application composition: `index.ts`

`index.ts` is the only process entry point and owns the application wiring:

- Initializes Prisma with `DATABASE_URL` and `PrismaLibSql`.
- Initializes `TelegramClient` with `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, and `TELEGRAM_SESSION_PATH`.
- Creates the router and domain event bus.
- Registers `AuthService`, `EventEmitter`, `TelegramClient`, `ConfigService`, `CommandSwitchService`, `GrantService`, `QuoteService`, `StoryLimitService`, and `PrismaClient` as singletons.
- Registers the action routes, one for each class in `actions/`.
- Starts the cleanup of old downloads and, when there is a story events database, the look for updates from Story studio.
- Builds `COMMAND_HANDLERS` from each action's static `command` array and `slug`.
- Sends recognized dot-prefixed commands to `command.dispatch` events.

No middleware is registered. The `authorize()` of each action is the authorization boundary.

### Action layer: `actions/`

Actions implement `TelegramAction` with static route metadata and command aliases:

- `DownloadVideoAction` (`.dlv`) downloads and streams a video, using an existing downloaded file as a cache.
- `DownloadAudioAction` (`.dla`) does the same for only the audio.
- `ImgBBStoreAction` (`.imgbb`, `.steal`, `.yoink`) uploads pictures through the ImageBB API.
- `ImageBBGetAction` (`.imgbb-link`) answers with the link to the imgbb page.
- `QuoteAction` (`.quote`) saves a message, or shows a random one that was saved in the chat.
- `HelpAction` (`.help`, `.commands`) lists what the sender can use in the chat.
- `StoryAction` (`.story`) writes a request down for Story studio, in the story events database.
- `GrantAction` (`.grant`) gives a target user access to an action in a chat.
- `GrantToGroupAction` grants access across a group context.
- `RevokeAction` removes an existing chat access grant.
- `StoryResetAction` (`.story-reset`) resets the story limits in a chat, for one person or for everyone.
- `StorySetAction` (`.story-set`) passes a change of Story studio's settings on to the studio, for the admin only. `lib/story_updates.ts` posts the answer, and shows how story requests ended.
- `SwitchAction` (`.disable`, `.enable`) switches one command, or all of them, off or on for everyone but the admin.

Actions receive resolved dependencies and operate on the shared `Envelope`. Each action may define `authorize(envelope)`; `registerControllers()` calls it before `handle(envelope)`. In between, it asks `CommandSwitchService` whether the command is switched off.

### Router and dependency injection: `lib/router.ts`

`createRouter()` provides a small in-process framework:

- Routes use versioned slugs such as `v1.download_stream_video`.
- Dependencies are constructor tokens or string keys.
- Singleton dependencies are cached after first resolution.
- Request-scoped dependencies are represented in the API but the application comment indicates resolution is not complete.
- Routes declare constructor dependencies that are resolved before invocation.
- Before/after middleware is attached by route and receives the same mutable `Envelope`.
- Route and middleware exceptions are collected in the envelope and passed to registered error handlers.

`lib/register_controller.ts` adapts static action classes into router routes. It resolves each action dependency once for construction, verifies authorization, and calls `handle()`.

### Envelope: `lib/envelope.ts`

`createEnvelope()` creates a correlation ID and initializes routing state:

- `correlationId`
- `isCommand`
- `isAdmin`
- `isAuthorized`
- `username`
- `userId`
- `messageText`
- `failed`
- `errors`

Index-specific Telegram fields such as `msg`, sender, and chat context are assigned after receiving an update.

### Media system: `lib/downloader.ts`

Media downloads use Bun shell execution to invoke `yt-dlp`:

- `downloadMediaObject()` creates a cache directory and resolves the downloaded file.
- `downloadMedia()` provides an alternate output-path-oriented API.
- Audio and video use separate format selectors.
- Video downloads request MP4 merge output where possible.
- `DownloadVideoAction` retries up to three times and caches files under `DOWNLOADS_PATH/video/<sha256(url)>`.

### Event system: `services/event_emitter.service.ts`

The domain event union contains:

- `telegram.message.received`
- `command.dispatch`
- `command.succeeded`
- `command.failed`

`EventEmitter` is a thin wrapper around the shared RxJS subject. The RxJS pipeline is not a durable queue: events exist only in process memory and are lost on restart.

## Data Model and Persistence

Prisma uses SQLite through `@prisma/adapter-libsql`. The story events database is separate: it's shared with Story studio, which makes its tables, and `lib/story_events.ts` and `lib/story_updates.ts` use it with plain SQL.

`ChatAccessGrant` stores:

- Target Telegram user name and ID
- Target Telegram chat ID
- Action slug, for example `v1.download_stream_video`
- Granting user and grant timestamp
- Soft-deletion fields
- Update and audit remarks

`GrantService` looks for a non-deleted matching `chatAccessGrant` for the current chat, user, and action slug. All commands that can be granted use it. If no grant exists, the sender is allowed only if their ID is `ADMIN_USER_ID`.

`DisabledCommand` has a row for each command that is switched off, by action slug. The slug `*` means all of them.

`StoryLimitReset` has the time of the last reset of the story limits, by chat and user. The user `*` means everyone in the chat.

The SQLite database is normally persisted at `prisma/data/dev.db`, as configured by `DATABASE_URL` and the Docker Compose DB volume.

Downloaded media is stored outside the database under `DOWNLOADS_PATH` and can be cached across restarts when the directory is mounted. `lib/video_cleanup.ts` deletes videos older than a day, at startup and every 6 hours.

## Reliability

- `lib/run_command.ts` turns the outcome of each command into `command.succeeded` or `command.failed`.
- `lib/command_queue.ts` processes one command at a time, except that `.disable` and `.enable` don't wait for the others.

## Deployment

The Docker image is based on `oven/bun:1` and adds:

- `ffmpeg`
- Python 3
- `yt-dlp`
- Bun dependencies

The image builds Prisma migrations and generates the Prisma client during build, then runs migrations again on container startup before starting `bun run index.ts`.

Sprentor runs as the user `bun` (ID 1000). `docker-entrypoint.sh` starts as root to give the mounted folders to that user, and then drops root for good.

Docker Compose supplies:

- `.env.docker` for Telegram, database, ImageBB, and application settings
- `/app/prisma/data` for SQLite persistence
- `/app/downloads` for media cache
- `/app/data` for Telegram session and application state
- An external `home-server-net` Docker network
- A 1 CPU and 1 GB memory limit

A push to `main` runs the tests and then the deploy script on the server: see `.github/workflows/deploy.yml`.

## Configuration

`lib/env.ts` checks the environment variables before anything else starts, and says which ones are required. They are:

- `TELEGRAM_API_ID`
- `TELEGRAM_API_HASH`
- `TELEGRAM_SESSION_PATH`
- `ADMIN_USER_ID`
- `DATABASE_URL`
- `DOWNLOADS_PATH`
- `IMGBB_API_KEY`
- `STORY_EVENTS_URL`
- `STORY_EVENTS_TOKEN`

Host Compose variables in `.env.example` are:

- `DB_PATH`
- `DOWNLOADS_PATH`
- `DATA_PATH`

## Development and Test Entry Points

From a fresh checkout:

```bash
bun install
bunx --bun prisma migrate dev --name init
bunx --bun prisma generate
bun run index.ts
```

`yt-dlp` and `ffmpeg` must also be available locally. Tests are run with Bun:

```bash
bun test
bun test --watch
bun test --watch downloader.test.ts
```

The suite contains router dependency and middleware tests plus live `yt-dlp` availability/download tests.

## Known Architectural Boundaries

- The project is a long-running single process, not a worker fleet or HTTP service.
- Telegram session state and SQLite persistence are filesystem-backed.
- RxJS event state is local and in memory.
- Authorization is split between administrator-ID checks and per-chat Prisma grants.
- Middleware and router infrastructure are custom rather than built on a web framework.
- Request-scoped dependency resolution is unfinished.
- Several downloader and envelope code paths need environment and message-shape assumptions to be valid.
