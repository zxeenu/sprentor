import { TelegramClient } from '@mtcute/bun'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import type { TelegramAction } from '../lib/types'
import { AuthService } from '../services/auth.service'
import { ConfigService } from '../services/config.service'
import { PrismaClient } from '../lib/generated/prisma/client'

export class RevokeAction implements TelegramAction {
  public static readonly slug = 'v1.revoke_access'
  public static readonly command = ['.revoke']
  public static readonly meta = { description: 'Take a command away: reply to them with .revoke .dlv', adminOnly: true }
  public static readonly inject = [ConfigService, AuthService, PrismaClient, TelegramClient] as const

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
    const userId = replyTo?.sender.id

    const senderId = envelope.msg.sender.id

    const actionCommandSeg = envelope.msg.text.split(' ')
    const actionCommandSlug = actionCommandSeg.at(1)
    if (!actionCommandSlug) {
      await react(this.tg, envelope.msg, '👎')
      return
    }

    if (!userId) {
      await react(this.tg, envelope.msg, '👎')
      return
    }

    const actionSlug = this.config.commandHandlers.get(actionCommandSlug)
    if (!actionSlug) {
      await react(this.tg, envelope.msg, '👎')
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

    await react(this.tg, envelope.msg, '👍')
    return
  }
}
