import { expect, test } from 'bun:test'
import { TelegramClient } from '@mtcute/bun'
import { SwitchAction } from '../actions/switch.action'
import { createEnvelope } from '../lib/envelope'
import { registerControllers } from '../lib/register_controller'
import { createRouter } from '../lib/router'
import { AuthService } from '../services/auth.service'
import { CommandSwitchService } from '../services/command_switch.service'
import { ConfigService } from '../services/config.service'
import { withDatabase } from './test_db'

const ADMIN = 1
const ANN = 9
const STRANGER = 10

test('.disable and .enable, for one command and for all of them', () =>
  withDatabase(async (prisma) => {
    const ran: string[] = []
    const reactions: string[] = []
    const tg: any = { sendReaction: async (r: any) => reactions.push(r.emoji) }
    const auth = { isAuthenticated: async (e: any) => e.userId === ADMIN } as AuthService
    const switches = new CommandSwitchService(prisma, auth)

    const fake = (slug: 'v1.dl' | 'v1.pic') =>
      class {
        static slug = slug
        authorize = async (e: any) => e.userId !== STRANGER
        handle = async () => void ran.push(slug)
      }
    const config = new ConfigService()
    config.setCommands([
      { slug: 'v1.dl', names: ['.dlv'], description: '', adminOnly: false },
      { slug: 'v1.pic', names: ['.imgbb', '.yoink'], description: '', adminOnly: false },
      { slug: 'v1.grant', names: ['.grant'], description: '', adminOnly: true }
    ])

    const router = createRouter()
    router.registerSingleton(AuthService, () => auth)
    router.registerSingleton(ConfigService, () => config)
    router.registerSingleton(CommandSwitchService, () => switches)
    router.registerSingleton(TelegramClient, () => tg)
    registerControllers(
      router,
      [
        { cls: fake('v1.dl'), deps: [] },
        { cls: fake('v1.pic'), deps: [] },
        { cls: SwitchAction, deps: [ConfigService, AuthService, CommandSwitchService, TelegramClient] }
      ],
      { switches, tg }
    )

    const send = async (slug: any, userId: number, text = '') => {
      ran.length = reactions.length = 0
      const env = createEnvelope()
      env.userId = userId
      env.msg = { id: 1, text, chat: { id: -5 }, sender: { id: userId } } as any
      const { success } = await router.dispatch(slug, env)
      return { success, ran: ran.length > 0, reactions: [...reactions] }
    }
    const flip = async (text: string, userId = ADMIN) => (await send(SwitchAction.slug, userId, text)).reactions
    const works = async (slug: string, userId = ANN) => (await send(slug, userId)).ran

    // One command. Any of its names will do, and the others keep working.
    expect(await flip('.disable .yoink')).toEqual(['👍'])
    expect(await flip('.disable .yoink')).toEqual(['👍'])
    expect(await send('v1.pic', ANN)).toEqual({ success: true, ran: false, reactions: ['👎'] })
    expect(await works('v1.pic', ADMIN)).toBe(true)
    expect(await works('v1.dl')).toBe(true)

    // All of them. Someone without access gets no answer, as before.
    expect(await flip('.disable all')).toEqual(['👍'])
    expect(await works('v1.dl')).toBe(false)
    expect(await works('v1.dl', ADMIN)).toBe(true)
    expect(await send('v1.dl', STRANGER)).toEqual({ success: false, ran: false, reactions: [] })

    // Back on, except for what was switched off by name.
    expect(await flip('.enable all')).toEqual(['👍'])
    expect(await works('v1.dl')).toBe(true)
    expect(await works('v1.pic')).toBe(false)
    expect(await flip('.enable .imgbb')).toEqual(['👍'])
    expect(await works('v1.pic')).toBe(true)

    // Things it doesn't do.
    for (const text of ['.disable', '.disable .nope', '.disable .grant', '.disable constructor']) expect(await flip(text)).toEqual(['👎'])
    expect(await flip('.disable all', ANN)).toEqual([])
    expect(await prisma.disabledCommand.count()).toBe(0)
  }))
