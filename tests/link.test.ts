import { expect, test } from 'bun:test'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { DownloadVideoAction } from '../actions/download_video.action'
import { downloadMediaObject } from '../lib/downloader'
import { parseLink } from '../lib/link'

test('only http(s) links are accepted', () => {
  expect(parseLink('https://youtu.be/abc?t=1')).toBe('https://youtu.be/abc?t=1')
  expect(parseLink('http://example.com/v')).toBe('http://example.com/v')
  expect(parseLink('youtu.be/abc')).toBe('https://youtu.be/abc')
  for (const bad of [undefined, '', 'hello', '--update-to=someone/repo@tag', '-a.b/c', 'file:///etc/passwd', 'ytsearch:cats', 'https://']) {
    expect(parseLink(bad)).toBeNull()
  }
})

test('.dlv turns down an option, typed or in the reply', async () => {
  const sent: string[] = []
  const action = new DownloadVideoAction({ sendReaction: async (r: any) => sent.push(r.emoji) } as any, {} as any, {} as any)
  const env = (text: string, reply: string | null): any => ({ msg: { id: 1, text, chat: { id: -5 }, getReplyTo: async () => (reply ? { id: 2, text: reply } : null) } })
  await action.handle(env('.dlv --update-to=someone/repo@tag', null))
  await action.handle(env('.dlv', '--update-to=someone/repo@tag'))
  expect(sent).toEqual(['👎', '👎'])
})

test('yt-dlp gets the link after --, so it is never read as an option', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sprentor-link-'))
  const path = process.env.PATH
  try {
    // Stands in for yt-dlp, and writes down what it was given.
    writeFileSync(join(dir, 'yt-dlp'), `#!/bin/sh\nprintf '%s\\n' "$@" > "${dir}/args"\n: > "${dir}/out.mp4"\n`)
    chmodSync(join(dir, 'yt-dlp'), 0o755)
    process.env.PATH = `${dir}:${path}`
    await downloadMediaObject('--version', { dir, filename: 'out', type: 'video' })
    expect(readFileSync(join(dir, 'args'), 'utf8').trim().split('\n').slice(-2)).toEqual(['--', '--version'])
  } finally {
    process.env.PATH = path
    rmSync(dir, { recursive: true, force: true })
  }
})
