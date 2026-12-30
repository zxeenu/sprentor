import { expect, test } from 'bun:test'
import { HelpAction } from '../actions/help.action'
import { ConfigService } from '../services/config.service'
import { GrantService } from '../services/grant.service'

const config = new ConfigService()
config.setCommands([
  { slug: 'v1.dl', names: ['.dlv'], description: 'Download', adminOnly: false },
  { slug: 'v1.story', names: ['.story'], description: 'Story', adminOnly: false },
  { slug: HelpAction.slug, names: HelpAction.command, description: 'Help', adminOnly: false },
  { slug: 'v1.grant', names: ['.grant'], description: 'Grant', adminOnly: true }
])

async function ask(granted: string[], admin = false, disabled: string[] = []) {
  let sent = ''
  let where: any
  const prisma: any = { chatAccessGrant: { findMany: async (q: any) => ((where = q.where), granted.map((action_slug) => ({ action_slug }))) } }
  const auth: any = { isAuthenticated: async () => admin }
  const action = new HelpAction({ sendText: async (_: number, text: string) => (sent = text) } as any, auth, new GrantService(prisma, auth), config, {
    disabled: async () => new Set(disabled)
  } as any)
  const envelope: any = { msg: { id: 1, chat: { id: -5 }, sender: { id: 9, username: 'ann' } } }
  const allowed = await action.authorize(envelope)
  if (allowed) await action.handle(envelope)
  return { allowed, sent, where }
}

test('.help needs a grant of its own, in this chat', async () => {
  const { allowed, where } = await ask(['v1.dl'])
  expect(allowed).toBe(false)
  expect(where).toEqual({ granted_chat_id: '-5', granted_user_id: '9', deleted_at: null })
})

test('.help lists only what was granted, never admin commands', async () => {
  const { sent } = await ask([HelpAction.slug, 'v1.dl', 'v1.grant'])
  expect(sent).toBe('🤖 You can use these here:\n.dlv: Download\n.help or .commands: Help')
})

test('the admin sees everything', async () => {
  const { sent } = await ask([], true)
  expect(sent).toContain('.story: Story')
  expect(sent).toContain('Only for the admin:\n.grant: Grant')
})

test('.help says what is switched off', async () => {
  const { sent } = await ask([HelpAction.slug, 'v1.dl'], false, ['v1.dl', 'v1.story'])
  expect(sent).toBe('🤖 You can use these here:\n⛔ (switched off) .dlv: Download\n.help or .commands: Help')
  expect((await ask([], true, ['*'])).sent).toStartWith('⛔ Everything is switched off for everyone but you.')
})
