import { createClient, type Client } from '@libsql/client'

/**
 * Hands story requests to Story studio through a Turso database that both can reach. Sprentor only writes down
 * what was asked for. The studio picks it up when it's on, and does the rest.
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
const TIMEOUT = 10_000
export const LIMITS = { perPerson: 3, total: 10, length: 2000 }
export type Outcome = 'added' | 'already' | 'person-limit' | 'total-limit'

let client: Client | null = null
let ready: Promise<unknown> | null = null

function connect() {
  const url = process.env.TURSO_DATABASE_URL
  if (!url) throw new Error('TURSO_DATABASE_URL is not set, so .story is off')
  client ??= createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined })
  return client
}

/** Commands run one at a time, so a slow database must not hold up the others. */
function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The story database did not answer in time')), TIMEOUT)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

async function add(request: StoryRequest, unlimited: boolean, now: number): Promise<Outcome> {
  const db = connect()
  ready ??= db.execute('create table if not exists events (id text primary key, type text not null, at integer not null, stale_at integer not null, payload text not null)')
  await ready.catch((error) => {
    // Try again with the next request.
    ready = null
    throw error
  })

  const id = `telegram:${request.chatId}:${request.messageId}`
  const { rows } = await db.execute({
    sql: `select count(*) as total,
            coalesce(sum(json_extract(payload, '$.fromId') = ?), 0) as own,
            coalesce(sum(id = ?), 0) as same
          from events where type = 'story.requested' and at > ?`,
    args: [request.fromId, id, now - DAY]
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

export const requestStory = (request: StoryRequest, unlimited = false, now = Date.now()) => inTime(add(request, unlimited, now))

/** What to turn into a story: the words after the command, then the message it replies to. */
export function storyText(message: string, reply: string) {
  const own = message.replace(/^\S+\s*/, '').trim()
  return [own, reply.trim()].filter(Boolean).join('\n\n').slice(0, LIMITS.length)
}
