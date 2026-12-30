import type { TelegramClient } from '@mtcute/bun'
import type { CommandSwitchService } from '../services/command_switch.service'
import { react } from './react'
import type { createRouter } from './router'
import type { TelegramAction } from './types'

// Constructor type with static slug & meta
export type TelegramActionConstructor = {
  new (...args: any[]): TelegramAction
  slug: `v${number}.${string}`
  meta?: Record<string, any>
}

export type ControllerEntry = {
  cls: TelegramActionConstructor
  deps: any[]
}

export type Killswitch = { switches: CommandSwitchService; tg: TelegramClient }

export function registerControllers(router: ReturnType<typeof createRouter>, controllers: ControllerEntry[], { switches, tg }: Killswitch) {
  for (const { cls: ControllerClass, deps: depTokens } of controllers) {
    const resolvedDeps = depTokens.map((token) => router.resolveDependency(token))

    router.registerRoute(
      ControllerClass.slug,
      depTokens,
      async ({ envelope, deps }) => {
        const controller = new ControllerClass(...resolvedDeps)
        const isAuthorized = (await controller.authorize?.(envelope)) ?? true

        if (!isAuthorized) {
          envelope.isAuthorized = false
          throw new Error('Unauthorized')
        }

        // After authorize, so that only people who could otherwise use the command get an answer.
        if (await switches.isBlocked(ControllerClass.slug, envelope)) {
          if (envelope.msg) await react(tg, envelope.msg, '👎')
          return
        }

        await controller.handle(envelope)
      },
      [],
      [],
      ControllerClass.meta
    )
  }
}
