import { TelegramClient } from '@mtcute/bun'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import type { TelegramAction } from '../lib/types'
import { GrantService } from '../services/grant.service'

export class ImageBBGetAction implements TelegramAction {
  public static readonly slug = 'v1.imgbb_get_link'
  public static readonly command = ['.imgbb-link']
  public static readonly meta = { description: 'Get the imgbb link' }
  public static readonly inject = [TelegramClient, GrantService] as const

  constructor(
    private readonly tg: TelegramClient,
    private readonly grants: GrantService
  ) {}

  async authorize(envelope: Envelope) {
    return await this.grants.mayUse(ImageBBGetAction.slug, envelope)
  }

  async handle(envelope: Envelope) {
    if (!envelope.msg) throw new Error('No msg found')
    await react(this.tg, envelope.msg, '👍')
    await this.tg.replyText(envelope.msg, 'https://zxeenu.imgbb.com/')
    return
  }
}
