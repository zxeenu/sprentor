import { TelegramClient } from '@mtcute/bun'
import { Dispatcher } from '@mtcute/dispatcher'
import { Subject } from 'rxjs'
import { DownloadVideoAction } from './actions/download_video.action'
import { ImageBBGetAction } from './actions/img_bb_get.action'
import { ImgBBStoreAction } from './actions/img_bb_store.action'
import { commandQueue } from './lib/command_queue'
import { createEnvelope } from './lib/envelope'
import { registerControllers } from './lib/register_controller'
import { createRouter } from './lib/router'
import type { SlugString } from './lib/types'
import { startVideoCleanup } from './lib/video_cleanup'
import { AuthService } from './services/auth.service'
import { CommandSwitchService } from './services/command_switch.service'
import { ConfigService } from './services/config.service'
import { GrantService } from './services/grant.service'
import { EventEmitter, type DomainEvent } from './services/event_emitter.service'
import { GrantAction } from './actions/grant.action'
import { RevokeAction } from './actions/revoke.action'
import { StoryAction } from './actions/story.action'
import { HelpAction } from './actions/help.action'
import { SwitchAction } from './actions/switch.action'
import { PrismaClient } from './lib/generated/prisma/client'
import { PrismaLibSql } from '@prisma/adapter-libsql'
import { GrantToGroupAction } from './actions/grant_to_group.action'

const adapter = new PrismaLibSql({
  url: process.env.DATABASE_URL ?? ''
})
const prisma = new PrismaClient({ adapter })

// -----------------------------
// Biz logic setup
// -----------------------------
const router = createRouter()

const REGISTERED_ACTIONS = [
  { cls: ImgBBStoreAction, deps: [TelegramClient, GrantService] },
  { cls: ImageBBGetAction, deps: [TelegramClient, GrantService] },
  { cls: DownloadVideoAction, deps: [TelegramClient, GrantService] },
  { cls: StoryAction, deps: [TelegramClient, AuthService, GrantService] },
  { cls: HelpAction, deps: [TelegramClient, AuthService, GrantService, ConfigService, CommandSwitchService] },
  { cls: GrantAction, deps: [ConfigService, AuthService, PrismaClient, TelegramClient] },
  { cls: GrantToGroupAction, deps: [ConfigService, AuthService, PrismaClient, TelegramClient] },
  { cls: RevokeAction, deps: [ConfigService, AuthService, PrismaClient, TelegramClient] },
  { cls: SwitchAction, deps: [ConfigService, AuthService, CommandSwitchService, TelegramClient] }
]

// -----------------------------
// Telegram command to function handlers
// -----------------------------
// A Map, because a plain object also has keys like `constructor`.
const COMMAND_HANDLERS = new Map<string, SlugString>(REGISTERED_ACTIONS.flatMap(({ cls }) => cls.command.map((name) => [name, cls.slug] as const)))
console.log(COMMAND_HANDLERS)

// Configs
const config = new ConfigService()
config.setCommandHandlers(COMMAND_HANDLERS)
config.setCommands(
  REGISTERED_ACTIONS.map(({ cls }) => ({ slug: cls.slug, names: cls.command, description: cls.meta.description, adminOnly: 'adminOnly' in cls.meta }))
)

// -----------------------------
// Telegram client
// -----------------------------
const tg = new TelegramClient({
  apiId: process.env.TELEGRAM_API_ID! as any,
  apiHash: process.env.TELEGRAM_API_HASH! as any,
  storage: process.env.TELEGRAM_SESSION_PATH ?? './data/session/client.session'
})
const dp = Dispatcher.for(tg)

// -----------------------------
// Sources
// -----------------------------
const eventBus$ = new Subject<DomainEvent>()

// -----------------------------
// Register dependencies
// -----------------------------
router.registerSingleton(AuthService)
router.registerDependency(EventEmitter, 'singleton', () => new EventEmitter(eventBus$))
router.registerDependency(TelegramClient, 'singleton', () => tg)
router.registerDependency(ConfigService, 'singleton', () => config)
router.registerDependency(PrismaClient, 'singleton', () => prisma)
const switches = new CommandSwitchService(prisma, router.resolveDependency(AuthService))
router.registerDependency(CommandSwitchService, 'singleton', () => switches)
router.registerDependency(GrantService, 'singleton', () => new GrantService(prisma, router.resolveDependency(AuthService)))

// request scope dep resolution is broken. fix later

// -----------------------------
// Route Reg
// -----------------------------
registerControllers(router, REGISTERED_ACTIONS, { switches, tg })

router.registerErrorHandler((obj) => {
  console.log('Something went wrong...', obj)
})

// -----------------------------
// Hook into Telegram messages
// -----------------------------
dp.onNewMessage((msg) => {
  try {
    const env = createEnvelope()
    env.messageText = msg.text
    env.username = msg.sender.username ?? ''
    env.userId = msg.sender.id
    env.msg = msg

    const cmd = env.messageText.split(/\s+/).at(0)
    const route = COMMAND_HANDLERS.get(cmd ?? '')

    if (!route) {
      return
    }

    eventBus$.next({
      type: 'command.dispatch',
      payload: { route, env }
    })
  } catch (err) {
    console.error('Failed to push update:', err)
  }
})

// -----------------------------
// Start Telegram client
// -----------------------------
const self = await tg.start()
if (!process.env.ADMIN_USER_ID?.trim()) {
  console.warn(`ADMIN_USER_ID is not set, so nobody is the admin. The account that sprentor is signed in to has the ID ${self.id}`)
}

// -----------------------------
// Run the commands
// -----------------------------
commandQueue(router, eventBus$).subscribe()

// -----------------------------
// Clear old downloads
// -----------------------------
startVideoCleanup()
