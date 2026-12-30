import type { TelegramClient } from '@mtcute/bun'
import type { Envelope } from './router'
import { tryCatch } from './try_catch'

type Msg = NonNullable<Envelope['msg']>

/** The status reply already sent for a command, so that the next status edits it. */
const statusReplies = new WeakMap<Msg, number>()

/**
 * Shows how a command is going, as a reaction. Saved Messages only allows reactions with Telegram Premium, so there
 * the emoji is sent as a reply instead. Never throws: a status that can't be shown must not stop the command or the bot.
 */
export async function react(tg: TelegramClient, msg: Msg, emoji: string) {
  const chatId = msg.chat.id
  const { error } = await tryCatch(
    (async () => {
      const isSavedMessages = 'isSelf' in msg.chat && msg.chat.isSelf
      if (!isSavedMessages) {
        await tg.sendReaction({ message: msg.id, chatId, emoji })
        return
      }

      const statusId = statusReplies.get(msg)
      if (statusId) {
        await tg.editMessage({ message: statusId, chatId, text: emoji })
        return
      }
      const sent = await tg.sendText(chatId, emoji, { replyTo: msg.id })
      statusReplies.set(msg, sent.id)
    })()
  )
  if (error) console.warn(`Could not show ${emoji} in chat ${chatId}:`, error)
}
