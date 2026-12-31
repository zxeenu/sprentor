import type { TelegramClient } from '@mtcute/bun'
import type { CommandSwitchService } from '../services/command_switch.service'
import { react } from './react'
import type { createRouter } from './router'
import type { TelegramAction, Token } from './types'

/** For each constructor argument, the class that the router finds it by. */
type TokensOf<Args extends any[]> = { readonly [K in keyof Args]: Token<Args[K]> }

/** An action class. `inject` has to be what its constructor takes, in the same order. */
export type ActionClass<Args extends any[] = any[]> = Pick<typeof TelegramAction, 'slug' | 'command' | 'meta'> & {
  new (...args: Args): TelegramAction
  inject: NoInfer<TokensOf<Args>>
}

/** Collects what sprentor can do, one call after the other. Only actions for now. */
export class Registry {
  readonly actions: ActionClass[] = []

  /** Doesn't compile when the action's `inject` doesn't fit its constructor. */
  action<Args extends any[]>(cls: ActionClass<Args>) {
    this.actions.push(cls as unknown as ActionClass)
    return this
  }
}

export type Killswitch = { switches: CommandSwitchService; tg: TelegramClient }

export function registerControllers(router: ReturnType<typeof createRouter>, actions: ActionClass[], { switches, tg }: Killswitch) {
  for (const ControllerClass of actions) {
    const depTokens = [...ControllerClass.inject]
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
