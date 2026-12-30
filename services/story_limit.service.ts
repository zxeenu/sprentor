import type { PrismaClient } from '../lib/generated/prisma/client'

/** Stands for everyone in the chat. Can't clash with a real ID, since those are numbers. */
const EVERYONE = '*'

/**
 * Remembers when the story limits were reset. The requests themselves belong to Story studio, so they are never
 * deleted: after a reset, the older ones just don't count anymore.
 */
export class StoryLimitService {
  constructor(private readonly prisma: PrismaClient) {}

  /** Without a user, it's for everyone in the chat. */
  async reset(chatId: number, userId: number | null, byUserId: number, now = Date.now()) {
    const key = { chat_id: String(chatId), user_id: userId === null ? EVERYONE : String(userId) }
    const data = { reset_at: new Date(now), reset_by_user_id: String(byUserId) }
    await this.prisma.storyLimitReset.upsert({ where: { chat_id_user_id: key }, create: { ...key, ...data }, update: data })
  }

  /** The last reset that counts for this person in this chat, in milliseconds. 0 if there was none. */
  async lastReset(chatId: number, userId: number) {
    const { _max } = await this.prisma.storyLimitReset.aggregate({
      where: { chat_id: String(chatId), user_id: { in: [String(userId), EVERYONE] } },
      _max: { reset_at: true }
    })
    return _max.reset_at?.getTime() ?? 0
  }
}
