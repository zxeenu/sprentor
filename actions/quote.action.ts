import { TelegramClient } from '@mtcute/bun'
import { react } from '../lib/react'
import { isReply } from '../lib/reply'
import type { Envelope } from '../lib/router'
import type { TelegramAction } from '../lib/types'
import { GrantService } from '../services/grant.service'
import { QuoteService } from '../services/quote.service'

/** Leaves room for the name and the date: Telegram takes 4096 characters. */
const MAX_LENGTH = 3500
const MARK = '💬'

/** Saves the message it replies to, or shows a random one that was saved in this chat. */
export class QuoteAction implements TelegramAction {
  public static readonly slug = 'v1.quote'
  public static readonly command = ['.quote']
  public static readonly meta = { description: 'Save the message you reply to, or show a random one that was saved here' }
  public static readonly inject = [TelegramClient, GrantService, QuoteService] as const

  constructor(
    private readonly tg: TelegramClient,
    private readonly grants: GrantService,
    private readonly quotes: QuoteService
  ) {}

  async authorize(envelope: Envelope) {
    return await this.grants.mayUse(QuoteAction.slug, envelope)
  }

  async handle(envelope: Envelope) {
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')

    if (isReply(msg)) {
      const target = await msg.getReplyTo()
      const text = target?.text.trim()
      // Deleted, without text, or a quote that sprentor showed.
      if (!target || !text || (target.sender.type === 'user' && target.sender.isSelf && text.startsWith(MARK))) {
        await react(this.tg, msg, '👎')
        return
      }
      // A forwarded message is a quote of whoever wrote it.
      const said = target.forward ?? target
      await this.quotes.save({
        chatId: msg.chat.id,
        messageId: target.id,
        author: said.sender.displayName,
        text: text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, '')}…` : text,
        saidAt: said.date,
        savedBy: msg.sender.id
      })
      await react(this.tg, msg, '👍')
      return
    }

    const quote = await this.quotes.random(msg.chat.id)
    // Never start these with a dot: sprentor sees its own messages too.
    const reply = quote
      ? `${MARK} ${quote.text}\n\n— ${quote.author_name}, ${quote.said_at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`
      : '🤖 No quotes here yet. Reply to a message with .quote to save it.'
    // Silent, because an old quote can mention people.
    await this.tg.sendText(msg.chat.id, reply, { replyTo: msg.id, disableWebPreview: true, silent: true })
  }
}
