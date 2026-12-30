import type { Message, TelegramClient } from '@mtcute/bun'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import type { TelegramAction } from '../lib/types'
import type { AuthService } from '../services/auth.service'
import type { StoryLimitService } from '../services/story_limit.service'

export class StoryResetAction implements TelegramAction {
  public static readonly slug = 'v1.reset_story_limits'
  public static readonly command = ['.story-reset']
  public static readonly meta = { description: 'Let everyone here ask for stories again, or only the person you reply to', adminOnly: true }

  constructor(
    private readonly tg: TelegramClient,
    private readonly auth: AuthService,
    private readonly limits: StoryLimitService
  ) {}

  async authorize(envelope: Envelope) {
    return await this.auth.isAuthenticated(envelope)
  }

  async handle(envelope: Envelope) {
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')

    let userId: number | null = null
    const reply = msg.replyToMessage
    // In a forum, every message that isn't a reply counts as one to the start of its topic.
    if (reply && !(reply.isForumTopic && reply.id === reply.threadId)) {
      let target: Message | null = await msg.getReplyTo()
      // Sprentor's own "try again tomorrow" is about whoever it answers.
      if (target?.sender.type === 'user' && target.sender.isSelf && target.text.startsWith('🤖')) target = await this.tg.getReplyTo(target)
      // Deleted, for example. Don't take that for a reset for everyone.
      if (!target) {
        await react(this.tg, msg, '👎')
        return
      }
      userId = target.sender.id
    }

    await this.limits.reset(msg.chat.id, userId, msg.sender.id)
    await react(this.tg, msg, '👍')
  }
}
