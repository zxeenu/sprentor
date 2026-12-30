import { createClient } from '@libsql/client'
import { PrismaLibSql } from '@prisma/adapter-libsql'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { PrismaClient } from '../lib/generated/prisma/client'

/** Runs with a real database made by the real migrations: a mock would accept values that Prisma refuses. */
export async function withDatabase(run: (prisma: PrismaClient) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'sprentor-test-'))
  const url = `file:${join(dir, 'test.db')}`
  try {
    const db = createClient({ url })
    const migrations = join(import.meta.dir, '../prisma/migrations')
    for (const name of readdirSync(migrations).sort()) {
      if (name.endsWith('.toml')) continue
      await db.executeMultiple(readFileSync(join(migrations, name, 'migration.sql'), 'utf8'))
    }
    db.close()

    const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url }) })
    try {
      await run(prisma)
    } finally {
      await prisma.$disconnect()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
