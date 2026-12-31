import { InputMedia, TelegramClient } from '@mtcute/bun'
import { dirname } from 'path'
import { audioInfo } from '../lib/downloader'
import { askedBy, getMedia, requestedLink } from '../lib/media_request'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import { tryCatch } from '../lib/try_catch'
import type { TelegramAction } from '../lib/types'
import { GrantService } from '../services/grant.service'

/** Like .dlv, but sends only the sound, as a track that Telegram can play. */
export class DownloadAudioAction implements TelegramAction {
  public static readonly slug = 'v1.download_audio'
  public static readonly command = ['.dla']
  public static readonly meta = { description: 'Download only the audio from a link, or from the link you reply to' }
  public static readonly inject = [TelegramClient, GrantService] as const

  constructor(
    private readonly tg: TelegramClient,
    private readonly grants: GrantService
  ) {}

  async authorize(envelope: Envelope) {
    return await this.grants.mayUse(DownloadAudioAction.slug, envelope)
  }

  async handle(envelope: Envelope) {
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')

    const link = await requestedLink(msg)
    if (!link) {
      await react(this.tg, msg, '👎')
      return
    }

    await react(this.tg, msg, '👀')

    const file = await getMedia(link, 'audio')
    if (!file) {
      await react(this.tg, msg, '👎')
      return
    }

    const { title, performer, duration } = audioInfo(dirname(file))
    const { error } = await tryCatch(
      this.tg.sendMedia(
        msg.chat.id,
        InputMedia.audio(`file://${file}`, {
          title,
          performer,
          duration,
          fileName: `${(title ?? 'audio').replace(/[/\\\p{Cc}]/gu, '_').slice(0, 100)}.m4a`,
          fileMime: 'audio/mp4',
          caption: askedBy(msg.sender)
        })
      )
    )
    if (error) console.error(`Could not send ${file}:`, error)
    await react(this.tg, msg, error ? '👎' : '👍')
  }
}
