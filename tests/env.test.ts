import { expect, test } from 'bun:test'
import { parseEnv } from '../lib/env'

const required = { TELEGRAM_API_ID: '123', TELEGRAM_API_HASH: 'abc', DATABASE_URL: 'file:./dev.db', DOWNLOADS_PATH: '/downloads' }
const problems = (source: Record<string, string | undefined>) => {
  try {
    parseEnv(source)
  } catch (error) {
    return (error as Error).message.split('\n').slice(1)
  }
  return []
}

test('only the required settings are needed, and an empty one counts as not set', () => {
  const expected: any = { ...required, TELEGRAM_API_ID: 123, TELEGRAM_SESSION_PATH: './data/session/client.session' }
  expect(parseEnv(required)).toEqual(expected)
  const empty = { TELEGRAM_SESSION_PATH: '', ADMIN_USER_ID: '', IMGBB_API_KEY: ' ', STORY_EVENTS_URL: '', STORY_EVENTS_TOKEN: '' }
  expect(parseEnv({ ...required, ...empty })).toEqual(expected)
})

test('all missing settings are named at once', () => {
  const missing = Object.keys(required).map((name) => `- ${name} is not set`)
  expect(problems({})).toEqual(missing)
  expect(problems(Object.fromEntries(Object.keys(required).map((name) => [name, ' '])))).toEqual(missing)
})

test('a wrong value is refused, also for an optional setting, and is not shown', () => {
  const wrong = { TELEGRAM_API_ID: 'secret', ADMIN_USER_ID: '@secret', DATABASE_URL: 'secret.db', STORY_EVENTS_URL: 'secret' }
  const found = problems({ ...required, ...wrong })
  expect(found.map((line) => line.split(' ')[1]).sort()).toEqual(Object.keys(wrong).sort())
  expect(found.join()).not.toContain('secret')
})

test('real values are accepted', () => {
  const source = { ...required, ADMIN_USER_ID: ' 7123456789 ', IMGBB_API_KEY: 'k', STORY_EVENTS_URL: 'libsql://x.turso.io', STORY_EVENTS_TOKEN: 't' }
  expect(parseEnv(source)).toMatchObject({ ADMIN_USER_ID: '7123456789', STORY_EVENTS_URL: 'libsql://x.turso.io' })
})
