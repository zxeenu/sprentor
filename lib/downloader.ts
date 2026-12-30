import { spawn } from 'child_process'
import { mkdirSync, readdirSync, unlinkSync } from 'fs'
import { join } from 'path'

type DownloadOptions = {
  dir: string
  filename: string
  type?: 'audio' | 'video'
  withExtension?: boolean
}

/** YouTube needs one. yt-dlp looks for Deno by itself, and prefers it. Bun is for machines without Deno. */
const JS_RUNTIMES = ['--js-runtimes', 'bun']
/** Commands run one at a time, so a stuck download must not hold up the others. */
const TIMEOUT = 10 * 60 * 1000
/** The most that Telegram takes from an account without Premium. */
const MAX_SIZE = '2000M'

export class DownloadTimeout extends Error {}

/** Runs yt-dlp, and stops it when it takes too long. What it complains about goes to the log. */
function runYtDlp(args: string[], timeout: number) {
  return new Promise<void>((resolve, reject) => {
    // In a process group of its own, so that the ffmpeg it starts is stopped too.
    const child = spawn('yt-dlp', args, { detached: true, env: process.env, stdio: ['ignore', 'ignore', 'inherit'] })
    let late = false
    const timer = setTimeout(() => {
      late = true
      try {
        process.kill(-child.pid!, 'SIGKILL')
      } catch {} // just finished
    }, timeout)

    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (late) reject(new DownloadTimeout(`yt-dlp was stopped after ${timeout / 1000} seconds`))
      else if (code !== 0) reject(new Error(`yt-dlp failed with exit code ${code}`))
      else resolve()
    })
  })
}

/**
 * The finished download in a folder, or null. While yt-dlp is busy, or after it failed, there are only files with more
 * in their name, like `<name>.mp4.part`, `<name>.f137.mp4` and `<name>.temp.mp4`.
 */
export function finishedFile(dir: string, filename: string) {
  let files: string[]
  try {
    files = readdirSync(dir)
  } catch {
    return null // nothing was downloaded here yet
  }
  const file = files.find((f) => f.startsWith(`${filename}.`) && /^[a-z0-9]+$/i.test(f.slice(filename.length + 1)) && !/\.(part|ytdl)$/i.test(f))
  return file ? join(dir, file) : null
}

export async function downloadMediaObject(url: string, options: DownloadOptions, timeout = TIMEOUT) {
  const { dir, filename, type = 'audio', withExtension = true } = options

  mkdirSync(dir, { recursive: true })

  const outTemplate = join(dir, `${filename}.%(ext)s`)

  const format = type === 'audio' ? 'worstaudio[ext=m4a]/worstaudio' : 'bv*[ext=mp4]+ba/bestvideo+bestaudio/best'

  await runYtDlp(
    ['--quiet', ...JS_RUNTIMES, '--max-filesize', MAX_SIZE, '-f', format, '--merge-output-format', 'mp4', '-o', outTemplate, '--', url],
    timeout
  )

  const fullPath = finishedFile(dir, filename)
  if (!fullPath) throw new Error(`yt-dlp downloaded nothing. The file may be larger than ${MAX_SIZE}`)

  if (withExtension) return fullPath

  // remove temp files if needed
  for (const f of readdirSync(dir)) {
    const path = join(dir, f)
    if (f.startsWith(filename) && path !== fullPath) {
      try {
        unlinkSync(path)
      } catch {}
    }
  }

  return fullPath
}

// export async function downloadMediaObject(url: string, options: DownloadOptions) {
//   const { dir, filename, type = 'audio', withExtension = true } = options

//   const ytDlpPath = (await $`which yt-dlp`).text().trim()

//   mkdirSync(dir, { recursive: true })

//   const outTemplate = join(dir, `${filename}.%(ext)s`)

//   const format = type === 'audio' ? 'worstaudio[ext=m4a]/worstaudio' : 'bv*[height<=144]+ba/bestvideo+bestaudio/best'

//   const result = await $`
//     ${ytDlpPath} \
//       --quiet \
//       --js-runtimes node \
//       -f ${format} \
//       -o ${outTemplate} \
//       ${url}
//   `

//   if (result.exitCode !== 0) {
//     throw new Error(`yt-dlp failed: ${result.stderr}`)
//   }

//   const files = readdirSync(dir)
//   const file = files.find((f) => f.startsWith(filename))

//   if (!file) throw new Error('No file was downloaded by yt-dlp')

//   const fullPath = join(dir, file)

//   if (withExtension) {
//     return fullPath
//   }

//   const finalFile = join(dir, file) // the merged file

//   // remove all other files that start with filename but are not finalFile
//   for (const f of readdirSync(dir)) {
//     const path = join(dir, f)
//     if (f.startsWith(filename) && path !== finalFile) {
//       try {
//         unlinkSync(path)
//       } catch {} // remove temp file
//     }
//   }

//   // const ext = extname(file)
//   // return join(dir, file.slice(0, -ext.length))
//   return join(dir, file)
// }

export async function downloadMedia(url: string, outPath: string, type: 'audio' | 'video' = 'audio') {
  const dir = outPath.substring(0, outPath.lastIndexOf('/'))
  mkdirSync(dir, { recursive: true }) // ensure directory exists

  // Pick worst-quality streams
  const format = type === 'audio' ? 'worstaudio[ext=m4a]/worstaudio' : 'bv*[height<=144]+ba/bestvideo+bestaudio/best'
  // const format = type === 'audio' ? 'worstaudio' : 'worst[height<=144]'

  await runYtDlp(['--quiet', ...JS_RUNTIMES, '-f', format, '-o', outPath, '--', url], TIMEOUT)

  const basePattern = outPath.substring(outPath.lastIndexOf('/') + 1).replace('%(ext)s', '')
  const files = readdirSync(dir)
  const file = files.find((f) => f.startsWith(basePattern))

  if (!file) throw new Error('No file was downloaded by yt-dlp')

  return `${dir}/${file}`
}
