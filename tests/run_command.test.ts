import { expect, test } from 'bun:test'
import { createEnvelope } from '../lib/envelope'
import { createRouter } from '../lib/router'
import { runCommand } from '../lib/run_command'

test('a command that throws counts as failed, and one that does not as succeeded', async () => {
  const router = createRouter()
  const boom = new Error('boom')
  router.registerRoute('v1.good', [], async () => {})
  router.registerRoute('v1.bad', [], async () => {
    throw boom
  })
  const run = (route: 'v1.good' | 'v1.bad') => runCommand(router, { type: 'command.dispatch', payload: { route, env: createEnvelope() } })

  expect((await run('v1.good')).type).toBe('command.succeeded')
  expect(await run('v1.bad')).toMatchObject({ type: 'command.failed', payload: { error: boom } })
})
