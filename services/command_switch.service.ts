import type { PrismaClient } from '../lib/generated/prisma/client'
import type { Envelope } from '../lib/router'
import type { AuthService } from './auth.service'

/** Stands for every command. Can't clash with a real slug, since those start with a version. */
export const ALL_COMMANDS = '*'

/** Switches commands off for everyone but the admin, in every chat. Kept in the database, so a restart changes nothing. */
export class CommandSwitchService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  async isBlocked(slug: string, envelope: Envelope) {
    if (await this.auth.isAuthenticated(envelope)) return false
    return (await this.prisma.disabledCommand.count({ where: { action_slug: { in: [slug, ALL_COMMANDS] } } })) > 0
  }

  async disable(slug: string, byUserId: number) {
    const by = { disabled_by_user_id: String(byUserId) }
    await this.prisma.disabledCommand.upsert({ where: { action_slug: slug }, create: { action_slug: slug, ...by }, update: {} })
  }

  async enable(slug: string) {
    await this.prisma.disabledCommand.deleteMany({ where: { action_slug: slug } })
  }

  /** Slugs that are switched off, with ALL_COMMANDS among them if everything is. */
  async disabled() {
    const rows = await this.prisma.disabledCommand.findMany()
    return new Set(rows.map((row) => row.action_slug))
  }
}
