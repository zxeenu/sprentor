import { expect, test } from 'bun:test'
import { TelegramClient } from '@mtcute/bun'
import { HelpAction } from '../actions/help.action'
import { QuoteAction } from '../actions/quote.action'
import { Registry } from '../lib/register_controller'
import { GrantService } from '../services/grant.service'
import { QuoteService } from '../services/quote.service'

class Base {
  static slug = 'v1.test' as const
  static command = ['.test']
  static meta = { description: '' }
  constructor(
    readonly tg: TelegramClient,
    readonly grants: GrantService
  ) {}
  handle() {}
}
class Right extends Base {
  static inject = [TelegramClient, GrantService] as const
}
class WrongOrder extends Base {
  static inject = [GrantService, TelegramClient] as const
}
class OneMissing extends Base {
  static inject = [TelegramClient] as const
}
class OneTooMany extends Base {
  static inject = [TelegramClient, GrantService, QuoteService] as const
}

test('actions are kept in order, and have to inject what their constructor takes', () => {
  const registry = new Registry().action(HelpAction).action(QuoteAction).action(Right)
  expect(registry.actions.map((cls) => cls.slug)).toEqual([HelpAction.slug, QuoteAction.slug, 'v1.test'])

  // The typecheck fails if one of these compiles.
  // @ts-expect-error
  registry.action(WrongOrder)
  // @ts-expect-error
  registry.action(OneMissing)
  // @ts-expect-error
  registry.action(OneTooMany)
  // @ts-expect-error says nothing about what to inject
  registry.action(Base)
  // @ts-expect-error not an action
  registry.action(QuoteService)
})
