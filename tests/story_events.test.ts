import { createClient } from '@libsql/client'
import { expect, test } from 'bun:test'
import { rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { StoryAction } from '../actions/story.action'
import { requestStory, STALE_AFTER, storyText, type StoryRequest } from '../lib/story_events'
import { GrantService } from '../services/grant.service'

const file = join(tmpdir(), `story-events-${process.pid}.db`)
rmSync(file, { force: true })
process.env.STORY_EVENTS_URL = `file:${file}`
const ask = (messageId: number, fromId: number): StoryRequest => ({ chatId: -100, messageId, chatTitle: 'Group', fromId, fromName: 'Dave', text: 'airlock' })
const DAY = 24 * 60 * 60 * 1000

test('story text comes from the command, the reply, or both', () => {
  expect(storyText('.story the airlock', '')).toBe('the airlock')
  expect(storyText('.story', 'Dave got stuck')).toBe('Dave got stuck')
  expect(storyText('.story\nas a horror', 'Dave got stuck')).toBe('as a horror\n\nDave got stuck')
  expect(storyText('.story  ', '')).toBe('')
})

test('without the table that the studio makes, a request fails', async () => {
  expect(requestStory(ask(1, 7))).rejects.toThrow('no such table')
  await createClient({ url: `file:${file}` }).execute(
    'create table events (id text primary key not null, type text not null, at integer not null, stale_at integer not null, payload text not null)'
  )
})

test('requests are saved once, and limited per person and per day', async () => {
  const now = Date.now()
  expect(await requestStory(ask(1, 7), false, now - 2 * DAY)).toBe('added')
  expect(await requestStory(ask(2, 7), false, now)).toBe('added')
  expect(await requestStory(ask(2, 7), false, now)).toBe('already')
  await requestStory(ask(3, 7), false, now)
  await requestStory(ask(4, 7), false, now)
  expect(await requestStory(ask(5, 7), false, now)).toBe('person-limit')
  expect(await requestStory(ask(5, 7), true, now)).toBe('added')
  for (let i = 0; i < 6; i++) expect(await requestStory(ask(10 + i, 20 + i), false, now)).toBe('added')
  expect(await requestStory(ask(30, 40), false, now)).toBe('total-limit')

  const { rows } = await createClient({ url: `file:${file}` }).execute("select type, at, stale_at, payload from events where id = 'telegram:-100:2'")
  expect(rows[0]!.type).toBe('story.requested')
  expect(Number(rows[0]!.at)).toBe(now)
  expect(Number(rows[0]!.stale_at)).toBe(now + STALE_AFTER)
  expect(JSON.parse(String(rows[0]!.payload))).toEqual(ask(2, 7))
})

test('.story needs a grant, reacts, and answers when a limit is reached', async () => {
  const sent: string[] = []
  const tg: any = { sendReaction: async (r: any) => sent.push(r.emoji), sendText: async (_: number, t: string) => sent.push(t) }
  let grants: unknown[] = []
  const auth: any = { isAuthenticated: async () => false }
  const action = new StoryAction(tg, auth, new GrantService({ chatAccessGrant: { findMany: async () => grants } } as any, auth), {
    lastReset: async () => 0
  } as any)
  const env = (id: number, text: string, from = 99, replyTo: unknown = null): any => ({
    msg: { id, text, chat: { id: -200, displayName: 'Group' }, sender: { id: from, displayName: 'Ann', username: null }, getReplyTo: async () => replyTo }
  })
  expect(await action.authorize(env(1, '.story x'))).toBe(false)
  grants = [{ action_slug: StoryAction.slug }]
  expect(await action.authorize(env(1, '.story x'))).toBe(true)
  // A picture without words says nothing to go on. On its own, the studio thinks of something.
  await action.handle(env(1, '.story', 99, { text: '' }))
  const db = createClient({ url: `file:${file}` })
  await db.execute('delete from events')
  await action.handle(env(2, '.story'))
  expect(sent).toEqual(['👎', '👀'])
  const { rows } = await db.execute('select payload from events')
  expect(JSON.parse(String(rows[0]!.payload)).text).toBe('')
  for (let i = 3; i < 6; i++) await action.handle(env(i, '.story hello'))
  expect(sent.at(-1)).toContain('Try again tomorrow')
  expect(sent.at(-1)!.startsWith('.')).toBe(false)
  rmSync(file, { force: true })
})
