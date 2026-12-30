import type { PrismaClient } from '../lib/generated/prisma/client'
import { getTelegramMsgPolicyData } from '../lib/helpers'
import type { Envelope } from '../lib/router'
import type { AuthService } from './auth.service'

/** Knows who may use which command. Grants are per person and per chat. */
export class GrantService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  /** Slugs that were granted to the sender in this chat. */
  async granted(envelope: Envelope) {
    if (!envelope.msg) throw new Error('No msg found')

    const payload = getTelegramMsgPolicyData(envelope.msg)
    if (!payload) return new Set<string>()

    const grants = await this.prisma.chatAccessGrant.findMany({
      where: {
        granted_chat_id: String(payload.chatId),
        granted_user_id: String(payload.userId),
        deleted_at: null
      }
    })
    return new Set(grants.map((grant) => grant.action_slug))
  }

  /** The admin doesn't need a grant. */
  async mayUse(slug: string, envelope: Envelope) {
    return (await this.granted(envelope)).has(slug) || (await this.auth.isAuthenticated(envelope))
  }
}
