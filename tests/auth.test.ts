import { afterEach, expect, test } from 'bun:test'
import { AuthService } from '../services/auth.service'

const before = { id: process.env.ADMIN_USER_ID, name: process.env.ADMIN_USER_NAME }
const restore = (key: string, value: string | undefined) => {
  if (value === undefined) delete process.env[key]
  else process.env[key] = value
}
afterEach(() => {
  restore('ADMIN_USER_ID', before.id)
  restore('ADMIN_USER_NAME', before.name)
})
const isAdmin = (userId: number | null, username = '') => new AuthService().isAuthenticated({ userId, username } as any)

test('the admin is known by ID, not by username', async () => {
  process.env.ADMIN_USER_ID = '42'
  process.env.ADMIN_USER_NAME = 'boss'
  expect(await isAdmin(42)).toBe(true)
  expect(await isAdmin(43, 'boss')).toBe(false)
  expect(await isAdmin(null)).toBe(false)
})

test('without an admin ID, nobody is the admin', async () => {
  process.env.ADMIN_USER_NAME = ''
  process.env.ADMIN_USER_ID = ''
  expect(await isAdmin(42)).toBe(false)
  expect(await isAdmin(null)).toBe(false)
  delete process.env.ADMIN_USER_ID
  expect(await isAdmin(42)).toBe(false)
})
