import type { TelegramClient } from '@mtcute/bun'
import { react } from './react'
import { connect, inTime } from './story_events'
import { tryCatch } from './try_catch'

const HOUR = 60 * 60 * 1000
const INTERVAL = 10_000
/** Nobody is waiting for these any more. */
const TOO_OLD = 12 * HOUR

/** For each type that the studio writes. Others are for a newer sprentor. */
const EMOJI: Record<string, string> = {
  'story.posted': '👍',
  'story.failed': '👎',
  'settings.answered': '👍',
  'settings.refused': '👎'
}

/**
 * Shows what Story studio wrote down since the last look: how a request ended, or the answer to .story-set. An update is
 * marked before it's shown, so it can get lost when sprentor stops right then, but is never shown twice.
 */
export async function showUpdates(tg: TelegramClient, selfId: number, now = Date.now()) {
  const db = connect()
  const { rows } = await inTime(
    db.execute({
      sql: 'select id, type, chat_id, message_id, text from updates where seen_at is null and at > ? order by at limit 20',
      args: [now - TOO_OLD]
    })
  )
  for (const row of rows) {
    const emoji = EMOJI[String(row.type)]
    if (!emoji) continue
    const { rowsAffected } = await inTime(db.execute({ sql: 'update updates set seen_at = ? where id = ? and seen_at is null', args: [now, row.id!] }))
    if (!rowsAffected) continue

    const chatId = Number(row.chat_id)
    const id = Number(row.message_id)
    await react(tg, { id, chat: { id: chatId, isSelf: chatId === selfId } } as Parameters<typeof react>[1], emoji)
    if (!row.text) continue
    // Never starts with a dot: sprentor sees its own messages too.
    const { error } = await tryCatch(tg.sendText(chatId, `🤖 ${row.text}`, { replyTo: id }))
    if (error) console.warn(`Could not post an answer from Story studio in chat ${chatId}:`, error)
  }
}

/** Looks now, and 10 seconds after each look. Trouble is logged once, until it changes or is over. */
export function startStoryUpdates(tg: TelegramClient, selfId: number) {
  let problem = ''
  const look = async () => {
    const { error } = await tryCatch((async () => await showUpdates(tg, selfId))())
    const now = error ? (error as Error).message : ''
    if (now && now !== problem) console.warn('Could not look for updates from Story studio:', now)
    problem = now
    setTimeout(look, INTERVAL)
  }
  void look()
}
