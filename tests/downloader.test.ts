import { expect, test } from 'bun:test'
import { $ } from 'bun'
import { downloadMedia } from '../lib/downloader'

// These download from YouTube, so they are skipped where yt-dlp isn't installed, like before a deploy.
const online = test.skipIf(!Bun.which('yt-dlp'))

online('yt-dlp is available', async () => {
  const version = await $`yt-dlp --version`
  expect(version.stdout.toString()).toMatch(/\d+/)
})

online(
  'yt-dlp audio download',
  async () => {
    const file = await downloadMedia('https://youtube.com/watch?v=dQw4w9WgXcQ', '/tmp/downloads/yt-audio.%(ext)s', 'audio')
    const info = Bun.file(file)
    expect(info.size).toBeGreaterThan(0)
  },
  {
    'timeout': 20000
  }
)

online(
  'yt-dlp video download',
  async () => {
    const file = await downloadMedia('https://youtube.com/watch?v=dQw4w9WgXcQ', '/tmp/downloads/yt-video.%(ext)s', 'video')
    const info = Bun.file(file)
    expect(info.size).toBeGreaterThan(0)
  },
  {
    'timeout': 20000
  }
)
