import { createClient, type Client } from '@libsql/client'

/**
 * Hands story requests to Story studio through a Turso database that both can reach. Sprentor only writes down
 * what was asked for. The studio picks it up when it's on, and does the rest. It also makes the tables and changes
 * them when needed, so without one a request fails, and .story says so. What the studio has to say comes back through
 * the `updates` table: see story_updates.ts.
 */
export type StoryRequest = {
  chatId: number
  /** The message to answer, and the chat's name for it. */
  messageId: number
  chatTitle: string
  fromId: number
  fromName: string
  text: string
}

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
/** After this the joke is old: the studio doesn't start on it, or post it. */
export const STALE_AFTER = 12 * HOUR
/** A setting that changes much later, when the studio is turned on again, would come as a surprise. */
export const SETTINGS_STALE_AFTER = HOUR
const TIMEOUT = 10_000
export const LIMITS = { perPerson: 3, total: 10, length: 2000 }
export type Outcome = 'added' | 'already' | 'person-limit' | 'total-limit'

let client: Client | null = null
let clientUrl = ''

export function connect() {
  const url = process.env.STORY_EVENTS_URL
  if (!url) throw new Error('STORY_EVENTS_URL is not set, so .story is off')
  if (!client || clientUrl !== url) {
    client = createClient({ url, authToken: process.env.STORY_EVENTS_TOKEN || undefined })
    clientUrl = url
  }
  return client
}

/** Commands run one at a time, so a slow database must not hold up the others. */
export function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The story database did not answer in time')), TIMEOUT)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

async function add(request: StoryRequest, unlimited: boolean, now: number, since: number): Promise<Outcome> {
  const db = connect()
  const id = `telegram:${request.chatId}:${request.messageId}`
  const { rows } = await db.execute({
    sql: `select count(*) as total,
            coalesce(sum(json_extract(payload, '$.fromId') = ?), 0) as own,
            coalesce(sum(id = ?), 0) as same
          from events where type = 'story.requested' and at > ?`,
    args: [request.fromId, id, Math.max(now - DAY, since)]
  })
  const counts = rows[0]!
  if (Number(counts.same)) return 'already'
  if (!unlimited && Number(counts.own) >= LIMITS.perPerson) return 'person-limit'
  if (!unlimited && Number(counts.total) >= LIMITS.total) return 'total-limit'

  const { rowsAffected } = await db.execute({
    sql: "insert into events (id, type, at, stale_at, payload) values (?, 'story.requested', ?, ?, ?) on conflict (id) do nothing",
    args: [id, now, now + STALE_AFTER, JSON.stringify(request)]
  })
  return rowsAffected ? 'added' : 'already'
}

/** Requests from before `since` don't count for the limits. */
export const requestStory = (request: StoryRequest, unlimited = false, now = Date.now(), since = 0) => inTime(add(request, unlimited, now, since))

/** Asks the studio to change its settings for story requests, or to show them. It answers in `updates`. */
export const requestSettings = (chatId: number, messageId: number, text: string, now = Date.now()) =>
  inTime(
    (async () =>
      await connect().execute({
        sql: "insert into events (id, type, at, stale_at, payload) values (?, 'settings.requested', ?, ?, ?) on conflict (id) do nothing",
        args: [`telegram:${chatId}:${messageId}`, now, now + SETTINGS_STALE_AFTER, JSON.stringify({ chatId, messageId, text: text.slice(0, 200) })]
      }))()
  )

/** What to turn into a story: the words after the command, then the message it replies to. */
export function storyText(message: string, reply: string) {
  const own = message.replace(/^\S+\s*/, '').trim()
  return [own, reply.trim()].filter(Boolean).join('\n\n').slice(0, LIMITS.length)
}
