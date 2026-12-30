import { expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { hashString } from '../lib/helpers'
import { clearOldVideos, MAX_AGE } from '../lib/video_cleanup'

test('only video folders older than a day are cleared', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sprentor-cleanup-'))
  try {
    const now = Date.now()
    const add = (name: string, age: number) => {
      const path = join(dir, name)
      mkdirSync(path)
      writeFileSync(join(path, 'video.mp4'), 'x')
      utimesSync(join(path, 'video.mp4'), new Date(0), new Date(0)) // published long ago
      utimesSync(path, new Date(now - age), new Date(now - age))
      return path
    }
    const old = add(hashString('old'), MAX_AGE + 60_000)
    const recent = add(hashString('recent'), MAX_AGE - 60_000)
    const other = add('something-else', MAX_AGE * 10)

    expect(await clearOldVideos(dir, now)).toBe(1)
    expect([old, recent, other].map(existsSync)).toEqual([false, true, true])
    expect(await clearOldVideos(join(dir, 'missing'), now)).toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
