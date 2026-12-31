import { sleep } from 'bun'
import { rm, utimes } from 'fs/promises'
import { join } from 'path'
import { DownloadTimeout, downloadMediaObject, finishedFile } from './downloader'
import { hashString } from './helpers'
import { parseLink } from './link'
import { getPath } from './path'
import type { Envelope } from './router'
import { tryCatch } from './try_catch'

const RETRY_LIMIT = 3

/** The link after the command, or otherwise the one that the message it replies to starts with. */
export async function requestedLink(msg: NonNullable<Envelope['msg']>) {
  const typed = (msg.text ?? '').split(/\s+/).at(1)
  if (typed) return parseLink(typed)
  const replyTo = await msg.getReplyTo()
  return parseLink((replyTo?.text ?? '').trim().split(/\s+/).at(0))
}

/** The downloaded file, or null when that failed. A file from last time is used again. */
export async function getMedia(link: string, type: 'audio' | 'video') {
  const linkHash = hashString(link)
  const path = join(getPath().downloads, type, linkHash)

  const existing = finishedFile(path, linkHash, type)
  if (existing) {
    await tryCatch(utimes(path, new Date(), new Date())) // in use again, so the cleanup leaves it for another day
    return existing
  }

  for (let i = 1; i <= RETRY_LIMIT; i++) {
    console.log(`Attempt ${type} download ${i} | Link: ${link}`)
    const result = await tryCatch(downloadMediaObject(link, { dir: path, filename: linkHash, type, withExtension: false }))
    if (!result.error) return result.data

    console.warn(`Failed download ${i} of ${RETRY_LIMIT} | Link: ${link}`)
    console.warn(result.error)
    if (result.error instanceof DownloadTimeout) break // others are waiting
    if (i < RETRY_LIMIT) await sleep(1000)
  }

  await tryCatch(rm(path, { recursive: true, force: true })) // leave no half downloads behind
  return null
}

/** Says who asked. Never start this with a dot: sprentor sees its own messages too. */
export function askedBy({ username, id }: { username?: string | null; id: number }) {
  return `🤖 ${username ? `@${username}` : id} asked for this`
}
