import type { Envelope } from '../lib/router'

export class AuthService {
  /** Goes by ID, because usernames can be changed, given up and taken by someone else. No ID set means no admin. */
  async isAuthenticated(data: Envelope) {
    const adminId = process.env.ADMIN_USER_ID?.trim()
    if (!adminId || !data.userId) return false

    return String(data.userId) === adminId
  }
}
