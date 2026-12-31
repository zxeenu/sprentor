import { expect, test } from 'bun:test'
import { TelegramClient } from '@mtcute/bun'
import { firstValueFrom, Subject } from 'rxjs'
import { filter, timeout } from 'rxjs/operators'
import { SwitchAction } from '../actions/switch.action'
import { commandQueue } from '../lib/command_queue'
import { createEnvelope } from '../lib/envelope'
import { registerControllers, Registry } from '../lib/register_controller'
import { createRouter } from '../lib/router'
import type { SlugString } from '../lib/types'
import { AuthService } from '../services/auth.service'
import { CommandSwitchService } from '../services/command_switch.service'
import { ConfigService } from '../services/config.service'
import type { DomainEvent } from '../services/event_emitter.service'
import { withDatabase } from './test_db'

const ADMIN = 1
const ANN = 9

test('commands wait for each other, but .disable does not, and stops the ones that wait', () =>
  withDatabase(async (prisma) => {
    const log: string[] = []
    const downloads = new Map<string, () => void>()
    const tg: any = { sendReaction: async (r: any) => log.push(`${r.emoji} ${r.message}`) }
    const auth = { isAuthenticated: async (e: any) => e.userId === ADMIN } as AuthService
    const switches = new CommandSwitchService(prisma, auth)
    const config = new ConfigService()
    config.setCommands([{ slug: 'v1.dl', names: ['.dlv'], description: '', adminOnly: false }])

    /** Keeps going until the test ends it. */
    class SlowDownload {
      static slug = 'v1.dl' as const
      static command = ['.dlv']
      static meta = { description: '' }
      static inject = [] as const
      async handle({ messageText }: { messageText: string }) {
        log.push(`start ${messageText}`)
        await new Promise<void>((resolve) => downloads.set(messageText, resolve))
      }
    }

    const router = createRouter()
    router.registerSingleton(AuthService, () => auth)
    router.registerSingleton(ConfigService, () => config)
    router.registerSingleton(CommandSwitchService, () => switches)
    router.registerSingleton(TelegramClient, () => tg)
    registerControllers(router, new Registry().action(SlowDownload).action(SwitchAction).actions, {
      switches,
      tg
    })

    const bus$ = new Subject<DomainEvent>()
    const queue = commandQueue(router, bus$).subscribe()

    /** Sends a command, and gives a promise for when it's done. */
    const send = (route: SlugString, userId: number, text: string) => {
      const env = createEnvelope()
      Object.assign(env, { userId, messageText: text, msg: { id: text, text, chat: { id: -5 }, sender: { id: userId } } })
      const done = firstValueFrom(
        bus$.pipe(
          filter((e) => e.type === 'command.succeeded' && e.payload === env),
          timeout(2000)
        )
      )
      bus$.next({ type: 'command.dispatch', payload: { route, env } })
      return done
    }
    const started = async (text: string) => {
      for (let i = 0; i < 200 && !downloads.has(text); i++) await Bun.sleep(5)
      expect(downloads.has(text)).toBe(true)
    }

    try {
      const first = send('v1.dl', ANN, 'first')
      const second = send('v1.dl', ANN, 'second')
      const third = send('v1.dl', ANN, 'third')
      await started('first')
      downloads.get('first')!()
      await first
      await started('second')
      expect(log).toEqual(['start first', 'start second'])

      // The second is still busy, and the third is waiting.
      await send(SwitchAction.slug, ADMIN, '.disable .dlv')
      expect(log.slice(2)).toEqual(['👍 .disable .dlv'])

      downloads.get('second')!()
      await Promise.all([second, third])
      expect(log.slice(3)).toEqual(['👎 third'])
    } finally {
      queue.unsubscribe()
    }
  }))
