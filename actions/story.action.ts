import { TelegramClient } from '@mtcute/bun'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import { LIMITS, requestStory, storyText, type Outcome } from '../lib/story_events'
import { tryCatch } from '../lib/try_catch'
import type { TelegramAction } from '../lib/types'
import { AuthService } from '../services/auth.service'
import { GrantService } from '../services/grant.service'
import { StoryLimitService } from '../services/story_limit.service'

// Never start these with a dot: sprentor sees its own messages too.
const REPLIES: Partial<Record<Outcome, string>> = {
  'person-limit': `🤖 That's ${LIMITS.perPerson} stories from you today. Try again tomorrow.`,
  'total-limit': `🤖 That's ${LIMITS.total} stories today, which is all I can make. Try again tomorrow.`
}

/** Writes the request down and returns at once. Story studio makes the video and posts it. */
export class StoryAction implements TelegramAction {
  public static readonly slug = 'v1.request_story'
  public static readonly command = ['.story']
  public static readonly meta = { description: 'Turn an idea, or the message you reply to, into a story video. On its own, it makes something up' }
  public static readonly inject = [TelegramClient, AuthService, GrantService, StoryLimitService] as const

  constructor(
    private readonly tg: TelegramClient,
    private readonly auth: AuthService,
    private readonly grants: GrantService,
    private readonly limits: StoryLimitService
  ) {}

  async authorize(envelope: Envelope) {
    return await this.grants.mayUse(StoryAction.slug, envelope)
  }

  async handle(envelope: Envelope) {
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')
    const show = (emoji: string) => react(this.tg, msg, emoji)

    const replyTo = await msg.getReplyTo()
    const text = storyText(msg.text ?? '', replyTo?.text ?? '')
    // On its own, the studio comes up with an idea. As a reply to a picture, that would only surprise people.
    if (!text && replyTo) {
      await show('👎')
      return
    }

    const { data, error } = await tryCatch(
      requestStory(
        {
          chatId: msg.chat.id,
          messageId: msg.id,
          chatTitle: msg.chat.displayName,
          fromId: msg.sender.id,
          fromName: msg.sender.displayName,
          text
        },
        await this.auth.isAuthenticated(envelope),
        Date.now(),
        await this.limits.lastReset(msg.chat.id, msg.sender.id)
      )
    )
    if (error) {
      await show('👎')
      throw error
    }

    const reply = REPLIES[data]
    if (reply) {
      await tryCatch(this.tg.sendText(msg.chat.id, reply, { replyTo: msg.id }))
      return
    }
    await show('👀')
  }
}
