import { expect, test } from 'bun:test'
import { GrantToGroupAction } from '../actions/grant_to_group.action'
import { RevokeAction } from '../actions/revoke.action'
import { AuthService } from '../services/auth.service'
import { ConfigService } from '../services/config.service'
import { GrantService } from '../services/grant.service'
import { withDatabase } from './test_db'

const ADMIN = 1
const ANN = 9
const BOB = 10
const BOT = 11
const LATER = 12
const CHAT = -5

test('.grant_to_group gives a command to everyone who is there, in that chat only', () =>
  withDatabase(async (prisma) => {
    const reactions: string[] = []
    const member = (id: number, username: string | null, isBot = false) => ({ user: { id, username, isBot, isSelf: id === ADMIN } })
    const tg: any = {
      sendReaction: async (r: any) => reactions.push(r.emoji),
      getChatMembers: async () => [member(ADMIN, 'boss'), member(ANN, 'ann'), member(BOB, null), member(BOT, 'bot', true)]
    }
    const auth = { isAuthenticated: async (e: any) => e.userId === ADMIN } as AuthService
    const config = new ConfigService()
    config.setCommandHandlers(new Map([['.dlv', 'v1.dl']]))
    const grants = new GrantService(prisma, auth)
    const env = (userId: number, text = '', chatId = CHAT): any => ({
      userId,
      msg: { id: 1, text, chat: { id: chatId }, sender: { id: userId, username: null }, getReplyTo: async () => ({ sender: { id: ANN, username: 'ann' } }) }
    })
    const mayUse = (userId: number, slug = 'v1.dl', chatId = CHAT) => grants.mayUse(slug, env(userId, '', chatId))

    expect(await mayUse(ANN)).toBe(false)
    expect(await mayUse(ADMIN)).toBe(true)

    // Doing it twice adds nothing.
    const action = new GrantToGroupAction(config, auth, prisma, tg)
    for (let i = 0; i < 2; i++) await action.handle(env(ADMIN, '.grant_to_group .dlv'))
    expect(await prisma.chatAccessGrant.count()).toBe(2)

    expect(await mayUse(ANN)).toBe(true)
    expect(await mayUse(BOB)).toBe(true)
    expect(await mayUse(BOT)).toBe(false)
    expect(await mayUse(LATER)).toBe(false)
    expect(await mayUse(ANN, 'v1.story')).toBe(false)
    expect(await mayUse(ANN, 'v1.dl', -6)).toBe(false)

    // Only the admin gets to do this.
    expect(await action.authorize(env(ADMIN))).toBe(true)
    expect(await action.authorize(env(ANN))).toBe(false)

    await new RevokeAction(config, auth, prisma, tg).handle(env(ADMIN, '.revoke .dlv'))
    expect(await mayUse(ANN)).toBe(false)
    expect(await mayUse(BOB)).toBe(true)
    expect(reactions).toEqual(['👍', '👍', '👍'])
  }))
