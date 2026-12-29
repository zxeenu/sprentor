import type { TelegramClient } from '@mtcute/bun'
import type { Envelope } from '../lib/router'
import type { TelegramAction } from '../lib/types'
import type { AuthService } from '../services/auth.service'
import type { ConfigService } from '../services/config.service'
import type { PrismaClient } from '../lib/generated/prisma/client'

export class RevokeAction implements TelegramAction {
  public static readonly slug = 'v1.revoke_access'
  public static readonly command = ['.revoke']
  public static readonly meta = { description: 'Take a command away: reply to them with .revoke .dlv', adminOnly: true }

  constructor(
    private readonly config: ConfigService,
    private readonly auth: AuthService,
    private readonly prisma: PrismaClient,
    private readonly tg: TelegramClient
  ) {}

  async authorize(envelope: Envelope) {
    return await this.auth.isAuthenticated(envelope)
  }

  async handle(envelope: Envelope) {
    if (!envelope.msg) throw new Error('No msg found')

    // console.log(envelope.msg)
    const chatId = envelope.msg.chat.id
    const replyTo = await envelope.msg.getReplyTo()
    const userName = replyTo?.sender.username
    const userId = replyTo?.sender.id

    const senderId = envelope.msg.sender.id

    const actionCommandSeg = envelope.msg.text.split(' ')
    const actionCommandSlug = actionCommandSeg.at(1)
    if (!actionCommandSlug) {
      this.tg.sendReaction({ message: envelope.msg.id, chatId: envelope.msg.chat.id, emoji: '👎' })
      return
    }

    if (!userId) {
      this.tg.sendReaction({ message: envelope.msg.id, chatId: envelope.msg.chat.id, emoji: '👎' })
      return
    }

    if (!userName) {
      this.tg.sendReaction({ message: envelope.msg.id, chatId: envelope.msg.chat.id, emoji: '👎' })
      return
    }

    const actionSlug = this.config.commandHandlers?.[actionCommandSlug]
    if (!actionSlug) {
      this.tg.sendReaction({ message: envelope.msg.id, chatId: envelope.msg.chat.id, emoji: '👎' })
      return
    }

    await this.prisma.chatAccessGrant.updateMany({
      where: {
        action_slug: actionSlug,
        granted_user_id: String(userId),
        granted_chat_id: String(chatId),
        deleted_at: null
      },
      data: {
        deleted_at: new Date(),
        deleted_by_user_id: String(senderId)
      }
    })

    this.tg.sendReaction({ message: envelope.msg.id, chatId: envelope.msg.chat.id, emoji: '👍' })
    return
  }
}
