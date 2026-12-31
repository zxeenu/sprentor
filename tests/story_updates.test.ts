import { createClient } from '@libsql/client'
import { afterAll, expect, test } from 'bun:test'
import { rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { StorySetAction } from '../actions/story_set.action'
import { SETTINGS_STALE_AFTER } from '../lib/story_events'
import { showUpdates } from '../lib/story_updates'

const files: string[] = []
const db = () => createClient({ url: `file:${files.at(-1)}` })
const SELF = 42

/** A file for each test, because sprentor keeps the last one open. All tests run in one process, so the address is set again too. */
async function fresh() {
  files.push(join(tmpdir(), `story-updates-${process.pid}-${files.length}.db`))
  rmSync(files.at(-1)!, { force: true })
  process.env.STORY_EVENTS_URL = `file:${files.at(-1)}`
  await db().execute(
    'create table events (id text primary key not null, type text not null, at integer not null, stale_at integer not null, payload text not null)'
  )
  await db().execute(
    'create table updates (id text primary key, type text not null, at integer not null, chat_id integer not null, message_id integer not null, text text, seen_at integer)'
  )
}
const add = (id: string, type: string, at: number, text: string | null = null, chatId = -100) =>
  db().execute({ sql: 'insert into updates (id, type, at, chat_id, message_id, text) values (?, ?, ?, ?, 5, ?)', args: [id, type, at, chatId, text] })
function telegram() {
  const shown: unknown[] = []
  const tg: any = {
    sendReaction: async (r: any) => shown.push([r.chatId, r.message, r.emoji]),
    sendText: async (chatId: number, text: string, { replyTo }: any) => (shown.push([chatId, replyTo, text]), { id: 1 })
  }
  return { tg, shown }
}

test('shows how a request ended, once', async () => {
  await fresh()
  const { tg, shown } = telegram()
  const now = Date.now()
  await add('a', 'story.posted', now - 3)
  await add('b', 'story.failed', now - 2)
  await add('c', 'settings.refused', now - 1, '.parts can not be that')
  await showUpdates(tg, SELF, now)
  await showUpdates(tg, SELF, now)
  expect(shown).toEqual([
    [-100, 5, '👍'],
    [-100, 5, '👎'],
    [-100, 5, '👎'],
    [-100, 5, '🤖 .parts can not be that']
  ])
})

test('leaves out what is too old, or meant for a newer sprentor', async () => {
  await fresh()
  const { tg, shown } = telegram()
  await add('old', 'story.posted', Date.now() - 13 * 60 * 60 * 1000)
  await add('new', 'story.sang', Date.now())
  await showUpdates(tg, SELF)
  expect(shown).toEqual([])
  const { rows } = await db().execute('select count(*) as n from updates where seen_at is null')
  expect(Number(rows[0]!.n)).toBe(2)
})

test('Saved Messages gets a reply in place of a reaction', async () => {
  await fresh()
  const { tg, shown } = telegram()
  await add('a', 'story.posted', Date.now(), null, SELF)
  await showUpdates(tg, SELF)
  expect(shown).toEqual([[SELF, 5, '👍']])
})

test('.story-set is for the admin, and passes on what was typed', async () => {
  await fresh()
  const { tg, shown } = telegram()
  const env: any = { msg: { id: 7, text: '.story-set length  1:30', chat: { id: -200 }, sender: { id: 1 } } }
  expect(await new StorySetAction(tg, { isAuthenticated: async () => false } as any).authorize(env)).toBe(false)
  const action = new StorySetAction(tg, { isAuthenticated: async () => true } as any)
  expect(await action.authorize(env)).toBe(true)
  await action.handle(env)
  expect(shown).toEqual([[-200, 7, '👀']])
  const { rows } = await db().execute('select * from events')
  expect(rows[0]!.type).toBe('settings.requested')
  expect(Number(rows[0]!.stale_at) - Number(rows[0]!.at)).toBe(SETTINGS_STALE_AFTER)
  expect(JSON.parse(String(rows[0]!.payload))).toEqual({ chatId: -200, messageId: 7, text: 'length  1:30' })
})

afterAll(() => {
  for (const file of files) rmSync(file, { force: true })
})
