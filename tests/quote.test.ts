import { expect, test } from 'bun:test'
import { QuoteAction } from '../actions/quote.action'
import { QuoteService } from '../services/quote.service'
import { withDatabase } from './test_db'

const HERE = -5
const ELSEWHERE = -6
const date = new Date('2026-12-31T12:00:00Z')

test('.quote saves a message, and shows a random one from the same chat', () =>
  withDatabase(async (prisma) => {
    const sent: string[] = []
    const tg: any = {
      sendReaction: async (r: any) => sent.push(r.emoji),
      sendText: async (_: number, text: string) => sent.push(text)
    }
    const action = new QuoteAction(tg, {} as any, new QuoteService(prisma))
    const said = (id: number, text: string, more: any = {}) => ({
      id,
      text,
      date,
      forward: null,
      sender: { type: 'user', id: 9, displayName: 'Ann', isSelf: false },
      ...more
    })
    const show = async (chatId = HERE, replyToMessage: any = null, target: any = null) => {
      sent.length = 0
      await action.handle({ msg: { id: 99, text: '.quote', chat: { id: chatId }, sender: { id: 7 }, replyToMessage, getReplyTo: async () => target } } as any)
      return sent.join()
    }
    const save = (target: any, chatId = HERE) => show(chatId, { isForumTopic: false, id: 1, threadId: null }, target)

    expect(await show()).toStartWith('🤖 No quotes here yet')

    // Saving twice keeps one. Commands that were quoted must not run again.
    expect(await save(said(1, '.dlv is my life'))).toBe('👍')
    expect(await save(said(1, '.dlv is my life'))).toBe('👍')
    expect(await prisma.quote.count()).toBe(1)
    const first = '💬 .dlv is my life\n\n— Ann, 31 December 2026'
    expect(await show()).toBe(first)
    expect(await show()).toBe(first)
    expect(await show(ELSEWHERE)).toStartWith('🤖 No quotes here yet')
    // In a forum topic, a message that isn't a reply looks like one.
    expect(await show(HERE, { isForumTopic: true, id: 4, threadId: 4 }, said(4, 'topic'))).toBe(first)

    // Deleted, without text, and a quote that sprentor showed.
    expect(await save(null)).toBe('👎')
    expect(await save(said(2, ''))).toBe('👎')
    expect(await save(said(3, first, { sender: { type: 'user', isSelf: true, displayName: 'Bot' } }))).toBe('👎')

    // Forwarded: from whoever wrote it. With more than one, never the same twice in a row.
    expect(await save(said(5, 'hello', { forward: { date: new Date('2020-02-01T00:00:00Z'), sender: { type: 'anonymous', displayName: 'Bob' } } }))).toBe('👍')
    const second = '💬 hello\n\n— Bob, 1 February 2020'
    for (let i = 0; i < 5; i++) {
      expect(await show()).toBe(second)
      expect(await show()).toBe(first)
    }

    // Too long for one message.
    expect(await save(said(6, '😀'.repeat(2048)), ELSEWHERE)).toBe('👍')
    const long = await show(ELSEWHERE)
    expect(long.length).toBeLessThan(4096)
    expect(long.isWellFormed()).toBe(true)
  }))
