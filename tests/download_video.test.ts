import { afterEach, beforeEach, expect, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { DownloadVideoAction } from '../actions/download_video.action'
import { DownloadTimeout, downloadMediaObject, finishedFile } from '../lib/downloader'
import { hashString } from '../lib/helpers'

const LINK = 'https://example.com/v'
const HASH = hashString(LINK)
const before = { PATH: process.env.PATH, DOWNLOADS_PATH: process.env.DOWNLOADS_PATH }
let dir: string
let folder: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sprentor-dlv-'))
  folder = join(dir, 'video', HASH)
  process.env.PATH = `${dir}:${before.PATH}`
  process.env.DOWNLOADS_PATH = dir
})
afterEach(() => {
  process.env.PATH = before.PATH
  if (before.DOWNLOADS_PATH === undefined) delete process.env.DOWNLOADS_PATH
  else process.env.DOWNLOADS_PATH = before.DOWNLOADS_PATH
  rmSync(dir, { recursive: true, force: true })
})

/** Stands in for yt-dlp, and counts how often it runs. */
function ytDlp(script: string) {
  writeFileSync(join(dir, 'yt-dlp'), `#!/bin/sh\necho run >> "${dir}/runs"\n${script}\n`)
  chmodSync(join(dir, 'yt-dlp'), 0o755)
}
const runs = () => (existsSync(join(dir, 'runs')) ? readFileSync(join(dir, 'runs'), 'utf8').trim().split('\n').length : 0)

async function dlv(upload: () => Promise<void> = async () => {}, username: string | null = 'ann') {
  const reactions: string[] = []
  const sent: string[] = []
  const captions: string[] = []
  const tg: any = {
    sendReaction: async (r: any) => reactions.push(r.emoji),
    sendMedia: async (_: number, media: any) => (sent.push(media.file), captions.push(media.caption), upload())
  }
  await new DownloadVideoAction(tg, {} as any).handle({
    msg: { id: 1, text: `.dlv ${LINK}`, chat: { id: -5 }, sender: { id: 9, username }, getReplyTo: async () => null }
  } as any)
  return { reactions, sent, captions }
}

test('a half download from before is not sent, but finished', async () => {
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, `${HASH}.f137.mp4`), 'half')
  writeFileSync(join(folder, `${HASH}.mp4.part`), 'half')
  ytDlp(`: > "${folder}/${HASH}.mp4"`)

  const video = `file://${folder}/${HASH}.mp4`
  expect(await dlv()).toMatchObject({ reactions: ['👀', '👍'], sent: [video] })
  // The second time it's already there.
  expect((await dlv()).sent).toEqual([video])
  expect(runs()).toBe(1)
})

test('the caption says who asked, by ID without a username', async () => {
  ytDlp(`: > "${folder}/${HASH}.mp4"`)
  expect((await dlv()).captions).toEqual(['🤖 @ann asked for this'])
  expect((await dlv(undefined, null)).captions).toEqual(['🤖 9 asked for this'])
})

test('a failed upload gets a 👎', async () => {
  ytDlp(`: > "${folder}/${HASH}.mp4"`)
  const { reactions } = await dlv(async () => {
    throw new Error('too large')
  })
  expect(reactions).toEqual(['👀', '👎'])
})

test('a failed download is tried 3 times, and leaves nothing behind', async () => {
  ytDlp(`: > "${folder}/${HASH}.mp4.part"; exit 1`)
  expect(await dlv()).toMatchObject({ reactions: ['👀', '👎'], sent: [] })
  expect(runs()).toBe(3)
  expect(existsSync(folder)).toBe(false)
})

test('a download that takes too long is stopped, with whatever it started', async () => {
  ytDlp(`(sleep 2; : > "${dir}/survived") & wait`)
  const started = Date.now()
  const download = downloadMediaObject(LINK, { dir: folder, filename: HASH, type: 'video' }, 300)
  expect(await download.catch((error) => error)).toBeInstanceOf(DownloadTimeout)
  expect(Date.now() - started).toBeLessThan(1800)
  await Bun.sleep(2200)
  expect(existsSync(join(dir, 'survived'))).toBe(false)
})

test('only finished files count', () => {
  mkdirSync(folder, { recursive: true })
  for (const name of ['mp4.part', 'f137.mp4', 'temp.mp4', 'mp4.ytdl', 'part']) writeFileSync(join(folder, `${HASH}.${name}`), '')
  expect(finishedFile(folder, HASH)).toBeNull()
  writeFileSync(join(folder, `${HASH}.webm`), '')
  expect(finishedFile(folder, HASH)).toBe(join(folder, `${HASH}.webm`))
  expect(finishedFile(join(dir, 'missing'), HASH)).toBeNull()
})
