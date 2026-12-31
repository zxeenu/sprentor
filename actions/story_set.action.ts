import { TelegramClient } from '@mtcute/bun'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import { requestSettings } from '../lib/story_events'
import { tryCatch } from '../lib/try_catch'
import type { TelegramAction } from '../lib/types'
import { AuthService } from '../services/auth.service'

/** Passes on what was typed. Story studio knows its settings, so it checks them and answers. */
export class StorySetAction implements TelegramAction {
  public static readonly slug = 'v1.set_story_settings'
  public static readonly command = ['.story-set']
  public static readonly meta = { description: 'Show or change the settings for story videos, such as .story-set length 1:30', adminOnly: true }
  public static readonly inject = [TelegramClient, AuthService] as const

  constructor(
    private readonly tg: TelegramClient,
    private readonly auth: AuthService
  ) {}

  async authorize(envelope: Envelope) {
    return await this.auth.isAuthenticated(envelope)
  }

  async handle(envelope: Envelope) {
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')

    const { error } = await tryCatch(requestSettings(msg.chat.id, msg.id, msg.text.replace(/^\S+\s*/, '').trim()))
    await react(this.tg, msg, error ? '👎' : '👀')
    if (error) throw error
  }
}
