import { readdir, rm, stat } from 'fs/promises'
import { join } from 'path'
import { getPath } from './path'
import { tryCatch } from './try_catch'

const HOUR = 60 * 60 * 1000
export const MAX_AGE = 24 * HOUR
const INTERVAL = 6 * HOUR

/**
 * Deletes downloaded videos and audio older than a day. Each one has a folder named after the hash of its link, and nothing else
 * is touched. The folder's date is used, because yt-dlp can give the file the date that the video was published.
 */
export async function clearOldVideos(dir: string, now = Date.now()) {
  const { data: entries, error } = await tryCatch(readdir(dir, { withFileTypes: true }))
  if (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0 // nothing downloaded yet
    throw error
  }

  let cleared = 0
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^[0-9a-f]{64}$/.test(entry.name)) continue

    const path = join(dir, entry.name)
    const result = await tryCatch(
      (async () => {
        if (now - (await stat(path)).mtimeMs <= MAX_AGE) return
        await rm(path, { recursive: true, force: true })
        cleared++
      })()
    )
    if (result.error) console.warn(`Could not clear ${path}:`, result.error)
  }
  return cleared
}

/** Clears old downloads now, and every 6 hours from here on. */
export function startVideoCleanup() {
  const run = async () => {
    for (const type of ['video', 'audio']) {
      const { data, error } = await tryCatch((async () => clearOldVideos(join(getPath().downloads, type)))())
      if (error) console.error(`Cleanup of ${type} failed:`, error)
      else if (data) console.log(`Cleared ${data} old ${type} download(s)`)
    }
  }
  void run()
  return setInterval(run, INTERVAL)
}
