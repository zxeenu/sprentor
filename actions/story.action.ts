import type { TelegramClient } from '@mtcute/bun'
import type { PrismaClient } from '../lib/generated/prisma/client'
import { getTelegramMsgPolicyData } from '../lib/helpers'
import type { Envelope } from '../lib/router'
import { LIMITS, requestStory, storyText, type Outcome } from '../lib/story_events'
import { tryCatch } from '../lib/try_catch'
import type { TelegramAction } from '../lib/types'
import type { AuthService } from '../services/auth.service'

// Never start these with a dot: sprentor sees its own messages too.
const REPLIES: Partial<Record<Outcome, string>> = {
  'person-limit': `🤖 That's ${LIMITS.perPerson} stories from you today. Try again tomorrow.`,
  'total-limit': `🤖 That's ${LIMITS.total} stories today, which is all I can make. Try again tomorrow.`
}

/** Writes the request down and returns at once. Story studio makes the video and posts it. */
export class StoryAction implements TelegramAction {
  public static readonly slug = 'v1.request_story'
  public static readonly command = ['.story']
  public static readonly meta = { description: 'Turn an idea, or the message you reply to, into a story video' }

  constructor(
    private readonly tg: TelegramClient,
    private readonly auth: AuthService,
    private readonly prisma: PrismaClient
  ) {}

  async authorize(envelope: Envelope) {
    if (!envelope.msg) throw new Error('No msg found')

    const payload = getTelegramMsgPolicyData(envelope.msg)
    if (payload) {
      const grant = await this.prisma.chatAccessGrant.findFirst({
        where: {
          granted_chat_id: String(payload.chatId),
          granted_user_id: String(payload.userId),
          action_slug: StoryAction.slug,
          deleted_at: null
        }
      })

      if (grant) {
        return true
      }
    }

    return await this.auth.isAuthenticated(envelope)
  }

  async handle(envelope: Envelope) {
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')
    const react = (emoji: string) => tryCatch(this.tg.sendReaction({ message: msg.id, chatId: msg.chat.id, emoji }))

    const replyTo = await msg.getReplyTo()
    const text = storyText(msg.text ?? '', replyTo?.text ?? '')
    if (!text) {
      await react('👎')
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
        await this.auth.isAuthenticated(envelope)
      )
    )
    if (error) {
      await react('👎')
      throw error
    }

    const reply = REPLIES[data]
    if (reply) {
      await tryCatch(this.tg.sendText(msg.chat.id, reply, { replyTo: msg.id }))
      return
    }
    await react('👀')
  }
}
