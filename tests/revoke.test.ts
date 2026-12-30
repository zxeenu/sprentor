import { expect, test } from 'bun:test'
import { GrantAction } from '../actions/grant.action'
import { RevokeAction } from '../actions/revoke.action'
import { withDatabase } from './test_db'

test('.revoke takes away what .grant gave, also from someone without a username', () =>
  withDatabase(async (prisma) => {
    const sent: string[] = []
    const tg: any = { sendReaction: async (r: any) => sent.push(r.emoji) }
    const config: any = { commandHandlers: new Map([['.dlv', 'v1.dl']]) }
    const env = (text: string, username: string | null, id: number): any => ({
      msg: { id: 1, text, chat: { id: -5 }, sender: { id: 7123456789 }, getReplyTo: async () => ({ sender: { id, username } }) }
    })
    const grant = new GrantAction(config, {} as any, prisma, tg)
    const revoke = new RevokeAction(config, {} as any, prisma, tg)

    await grant.handle(env('.grant .dlv', 'ann', 9))
    await grant.handle(env('.grant .dlv', null, 10))
    const active = () => prisma.chatAccessGrant.count({ where: { deleted_at: null } })
    expect(await active()).toBe(2)

    await revoke.handle(env('.revoke .dlv', 'ann', 9))
    expect(await active()).toBe(1)
    await revoke.handle(env('.revoke .dlv', null, 10))
    expect(await active()).toBe(0)

    expect(sent).toEqual(['👍', '👍', '👍', '👍'])
    expect((await prisma.chatAccessGrant.findFirst())!.deleted_by_user_id).toBe('7123456789')
  }))
