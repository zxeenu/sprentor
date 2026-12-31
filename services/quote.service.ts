import type { PrismaClient, Quote } from '../lib/generated/prisma/client'

/** Keeps the quotes of each chat. A chat never sees those of another. */
export class QuoteService {
  /** The last quote shown in each chat, so that the next one is another. */
  private readonly last = new Map<string, number>()

  constructor(private readonly prisma: PrismaClient) {}

  /** A message that was saved before stays as it was. */
  async save(quote: { chatId: number; messageId: number; author: string; text: string; saidAt: Date; savedBy: number }) {
    const key = { chat_id: String(quote.chatId), message_id: quote.messageId }
    await this.prisma.quote.upsert({
      where: { chat_id_message_id: key },
      create: { ...key, author_name: quote.author, text: quote.text, said_at: quote.saidAt, saved_by_user_id: String(quote.savedBy) },
      update: {}
    })
  }

  /** Null if the chat has none. */
  async random(chatId: number): Promise<Quote | null> {
    const chat_id = String(chatId)
    const total = await this.prisma.quote.count({ where: { chat_id } })
    if (!total) return null

    const where = total > 1 ? { chat_id, id: { not: this.last.get(chat_id) ?? 0 } } : { chat_id }
    const skip = Math.floor(Math.random() * (await this.prisma.quote.count({ where })))
    const quote = await this.prisma.quote.findFirst({ where, orderBy: { id: 'asc' }, skip })
    if (quote) this.last.set(chat_id, quote.id)
    return quote
  }
}
