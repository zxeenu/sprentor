import { z } from 'zod'

/** `NAME=` in an env file counts as not set, and so do spaces. */
const setting = <T extends z.ZodType>(schema: T) => z.preprocess((value) => (typeof value === 'string' ? value.trim() || undefined : value), schema)
const text = z.string({ error: 'is not set' })
const id = text.regex(/^[1-9]\d*$/, 'has to be a number')
const database = text.regex(/^(file|libsql|https?|wss?):/, 'has to start with file:, libsql: or https:')

/** Only what sprentor can't start without is required. The rest switches something off when it's missing. */
const schema = z.object({
  TELEGRAM_API_ID: setting(id.transform(Number)),
  TELEGRAM_API_HASH: setting(text),
  TELEGRAM_SESSION_PATH: setting(text.default('./data/session/client.session')),
  DATABASE_URL: setting(database),
  DOWNLOADS_PATH: setting(text),
  /** Without it, nobody is the admin. */
  ADMIN_USER_ID: setting(id.optional()),
  /** Without it, .imgbb fails. */
  IMGBB_API_KEY: setting(text.optional()),
  /** Without it, .story is off. */
  STORY_EVENTS_URL: setting(database.optional()),
  /** A database in a file has no token. */
  STORY_EVENTS_TOKEN: setting(text.optional())
})

export type Env = z.infer<typeof schema>

/** Names everything that's wrong at once, but never shows a value: most of them are secret. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source)
  if (result.success) return result.data
  const problems = result.error.issues.map((issue) => `- ${issue.path.join('.')} ${issue.message}`)
  throw new Error(`Sprentor can't start, because of these settings:\n${problems.join('\n')}`)
}

/** Checks the settings before anything else happens, and stops sprentor when they're wrong. */
export function loadEnv(): Env {
  try {
    return parseEnv(process.env)
  } catch (error) {
    console.error((error as Error).message)
    process.exit(1)
  }
}
