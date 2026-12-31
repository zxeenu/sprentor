import { TelegramClient } from '@mtcute/bun'
import { PrismaClient } from '../lib/generated/prisma/client'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import type { TelegramAction } from '../lib/types'
import { AuthService } from '../services/auth.service'
import { ConfigService } from '../services/config.service'

export class GrantAction implements TelegramAction {
  public static readonly slug = 'v1.grant_access'
  public static readonly command = ['.grant']
  public static readonly meta = { description: 'Give someone a command: reply to them with .grant .dlv', adminOnly: true }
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
    const userName = replyTo?.sender.username ?? null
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

    const existingGrant = await this.prisma.chatAccessGrant.findFirst({
      where: {
        action_slug: actionSlug,
        granted_chat_id: String(chatId),
        granted_user_id: String(userId),
        deleted_at: null
      }
    })

    if (!existingGrant) {
      await this.prisma.chatAccessGrant.create({
        data: {
          action_slug: actionSlug,
          granted_chat_id: String(chatId),
          granted_user_name: userName,
          granted_user_id: String(userId),
          action_by_user_id: String(senderId),
          action_at: new Date()
        }
      })
    }
    await react(this.tg, envelope.msg, '👍')
    return
  }
}
