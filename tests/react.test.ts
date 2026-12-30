import { expect, test } from 'bun:test'
import { react } from '../lib/react'

function fake() {
  const calls: any[] = []
  const tg: any = {
    sendReaction: async (r: any) => calls.push(['react', r.emoji]),
    sendText: async (_: number, text: string, o: any) => (calls.push(['send', text, o.replyTo]), { id: 77 }),
    editMessage: async (e: any) => calls.push(['edit', e.text, e.message])
  }
  return { calls, tg }
}

test('in Saved Messages the status is a reply, which is then edited', async () => {
  const { calls, tg } = fake()
  const msg: any = { id: 1, chat: { id: 5, isSelf: true } }
  await react(tg, msg, '👀')
  await react(tg, msg, '👍')
  expect(calls).toEqual([
    ['send', '👀', 1],
    ['edit', '👍', 77]
  ])
})

test('elsewhere it is a reaction', async () => {
  const { calls, tg } = fake()
  await react(tg, { id: 1, chat: { id: 6, isSelf: false } } as any, '👍')
  await react(tg, { id: 1, chat: { id: -5 } } as any, '👎')
  expect(calls).toEqual([
    ['react', '👍'],
    ['react', '👎']
  ])
})

test('a status that fails does not throw', async () => {
  const fail = async () => {
    throw new Error('REACTION_INVALID')
  }
  await react({ sendReaction: fail } as any, { id: 1, chat: { id: -5 } } as any, '👍')
  await react({ sendText: fail } as any, { id: 1, chat: { id: 5, isSelf: true } } as any, '👍')
})
