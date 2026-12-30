import { createClient } from '@libsql/client'
import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { StoryAction } from '../actions/story.action'
import { StoryResetAction } from '../actions/story_reset.action'
import { LIMITS } from '../lib/story_events'
import { StoryLimitService } from '../services/story_limit.service'
import { withDatabase } from './test_db'

const ADMIN = 1
const ANN = 9
const BOB = 10
const HERE = -5
const ELSEWHERE = -6

/** Always a new file, never the database from the settings: that one is the studio's. */
async function withStoryDatabase(run: (count: () => Promise<number>) => Promise<void>) {
  const before = process.env.STORY_EVENTS_URL
  const dir = mkdtempSync(join(tmpdir(), 'sprentor-story-reset-'))
  const url = `file:${join(dir, 'events.db')}`
  process.env.STORY_EVENTS_URL = url
  const db = createClient({ url })
  try {
    await db.execute(
      'create table events (id text primary key not null, type text not null, at integer not null, stale_at integer not null, payload text not null)'
    )
    await run(async () => Number((await db.execute('select count(*) as n from events')).rows[0]!.n))
  } finally {
    if (before === undefined) delete process.env.STORY_EVENTS_URL
    else process.env.STORY_EVENTS_URL = before
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

test('.story-reset, for everyone in a chat and for one person', () =>
  withStoryDatabase((saved) =>
    withDatabase(async (prisma) => {
      const sent: string[] = []
      const answers = new Map<any, any>()
      const tg: any = {
        sendReaction: async (r: any) => sent.push(r.emoji),
        sendText: async (_: number, text: string) => sent.push(text),
        getReplyTo: async (msg: any) => answers.get(msg) ?? null
      }
      const auth: any = { isAuthenticated: async (e: any) => e.userId === ADMIN }
      const limits = new StoryLimitService(prisma)
      const story = new StoryAction(tg, auth, {} as any, limits)
      const reset = new StoryResetAction(tg, auth, limits)

      let id = 0
      const from = (userId: number, text = '', isSelf = false) => ({ id: ++id, text, sender: { type: 'user', id: userId, displayName: 'x', isSelf } })
      const NO_REPLY = {}
      const run = async (action: StoryAction | StoryResetAction, userId: number, chatId: number, reply: any = NO_REPLY, info: any = {}) => {
        sent.length = 0
        const msg = {
          ...from(userId, '.story x'),
          chat: { id: chatId, displayName: 'Chat' },
          replyToMessage: reply === NO_REPLY ? null : { isForumTopic: false, id: 1, threadId: null, ...info },
          getReplyTo: async () => (reply === NO_REPLY ? null : reply)
        }
        await action.handle({ userId, msg } as any)
        await Bun.sleep(2) // so that a request and a reset never have the same time
        return sent.join()
      }
      const ask = async (userId: number, chatId = HERE) => (await run(story, userId, chatId)) === '👀'
      const clear = (reply?: any, info?: any) => run(reset, ADMIN, HERE, reply, info)
      const useUp = async (userId: number) => {
        for (let i = 0; i < LIMITS.perPerson; i++) expect(await ask(userId)).toBe(true)
        expect(await ask(userId)).toBe(false)
      }

      expect(await reset.authorize({ userId: ANN } as any)).toBe(false)
      expect(await reset.authorize({ userId: ADMIN } as any)).toBe(true)

      // One person: not for others, and not in another chat.
      await useUp(ANN)
      await useUp(BOB)
      expect(await clear(from(ANN))).toBe('👍')
      expect(await ask(BOB)).toBe(false)
      expect(await ask(ANN, ELSEWHERE)).toBe(false)
      await useUp(ANN)

      // Everyone, also when the total was used up, and partly elsewhere.
      expect(await ask(20, ELSEWHERE)).toBe(true)
      expect(await ask(21)).toBe(false)
      expect(await clear()).toBe('👍')
      expect(await ask(21, ELSEWHERE)).toBe(false)
      await useUp(BOB)
      await useUp(ANN)

      // A reply to sprentor's own message is about whoever that one answers.
      const tryAgain = from(ADMIN, "🤖 That's 3 stories from you today.", true)
      answers.set(tryAgain, from(BOB))
      expect(await clear(tryAgain)).toBe('👍')
      expect(await ask(ANN)).toBe(false)
      await useUp(BOB)

      // A reply to something deleted resets nothing.
      expect(await clear(null)).toBe('👎')
      expect(await ask(ANN)).toBe(false)

      // In a forum topic, a message that isn't a reply looks like one.
      expect(await clear(from(30), { isForumTopic: true, id: 4, threadId: 4 })).toBe('👍')
      expect(await ask(ANN)).toBe(true)

      // Everything that was asked for is still there for the studio.
      expect(await saved()).toBe(20)
    })
  ))
