import { expect, test } from 'bun:test'
import { GrantAction } from '../actions/grant.action'
import { GrantToGroupAction } from '../actions/grant_to_group.action'
import { RevokeAction } from '../actions/revoke.action'
import { ConfigService } from '../services/config.service'
import { withDatabase } from './test_db'

test('words that every object has, like constructor, are not commands', () =>
  withDatabase(async (prisma) => {
    const sent: string[] = []
    const tg: any = {
      sendReaction: async (r: any) => sent.push(r.emoji),
      getChatMembers: async () => [{ user: { id: 9, username: 'ann', isSelf: false, isBot: false } }]
    }
    const config = new ConfigService()
    config.setCommandHandlers(new Map([['.dlv', 'v1.dl']]))
    const env = (text: string): any => ({
      msg: { id: 1, text, chat: { id: -5 }, sender: { id: 7 }, getReplyTo: async () => ({ sender: { id: 9, username: 'ann' } }) }
    })

    for (const word of ['constructor', 'toString', '__proto__']) {
      expect(config.commandHandlers.get(word)).toBeUndefined()
      await new GrantAction(config, {} as any, prisma, tg).handle(env(`.grant ${word}`))
      await new GrantToGroupAction(config, {} as any, prisma, tg).handle(env(`.grant_to_group ${word}`))
      await new RevokeAction(config, {} as any, prisma, tg).handle(env(`.revoke ${word}`))
    }

    expect(sent).toEqual(Array(9).fill('👎'))
    expect(await prisma.chatAccessGrant.count()).toBe(0)
  }))
