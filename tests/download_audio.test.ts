import { afterEach, beforeEach, expect, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { DownloadAudioAction } from '../actions/download_audio.action'
import { hashString } from '../lib/helpers'

const LINK = 'https://example.com/a'
const HASH = hashString(LINK)
const before = { PATH: process.env.PATH, DOWNLOADS_PATH: process.env.DOWNLOADS_PATH }
let dir: string
let folder: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sprentor-dla-'))
  folder = join(dir, 'audio', HASH)
  process.env.PATH = `${dir}:${before.PATH}`
  process.env.DOWNLOADS_PATH = dir
})
afterEach(() => {
  process.env.PATH = before.PATH
  if (before.DOWNLOADS_PATH === undefined) delete process.env.DOWNLOADS_PATH
  else process.env.DOWNLOADS_PATH = before.DOWNLOADS_PATH
  rmSync(dir, { recursive: true, force: true })
})

/** Stands in for yt-dlp. */
function ytDlp(script: string) {
  writeFileSync(join(dir, 'yt-dlp'), `#!/bin/sh\n${script}\n`)
  chmodSync(join(dir, 'yt-dlp'), 0o755)
}

async function dla() {
  const reactions: string[] = []
  const sent: any[] = []
  const tg: any = { sendReaction: async (r: any) => reactions.push(r.emoji), sendMedia: async (_: number, media: any) => sent.push(media) }
  // The link comes from the message it replies to.
  await new DownloadAudioAction(tg, {} as any).handle({
    msg: { id: 1, text: '.dla', chat: { id: -5 }, sender: { id: 9, username: 'ann' }, getReplyTo: async () => ({ text: `${LINK} nice song` }) }
  } as any)
  return { reactions, sent }
}

test('the audio is sent as a track with its title, and not one that still has to be converted', async () => {
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, `${HASH}.webm`), 'left from a crash')
  writeFileSync(join(dir, 'info'), JSON.stringify({ title: 'AC/DC live', uploader: 'Ann', duration: 61.7 }))
  ytDlp(`: > "${folder}/${HASH}.m4a"; cat "${dir}/info" >> "${folder}/info.jsonl"`)

  const { reactions, sent } = await dla()
  expect(reactions).toEqual(['👀', '👍'])
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({
    type: 'audio',
    file: `file://${folder}/${HASH}.m4a`,
    title: 'AC/DC live',
    performer: 'Ann',
    duration: 62,
    fileName: 'AC_DC live.m4a',
    caption: '🤖 @ann asked for this'
  })
})

test('without a title it is sent all the same', async () => {
  ytDlp(`: > "${folder}/${HASH}.m4a"`)
  expect((await dla()).sent[0]).toMatchObject({ fileName: 'audio.m4a' })
})

test('a failed download gets a 👎, and leaves nothing behind', async () => {
  ytDlp('exit 1')
  expect(await dla()).toEqual({ reactions: ['👀', '👎'], sent: [] })
  expect(existsSync(folder)).toBe(false)
})
