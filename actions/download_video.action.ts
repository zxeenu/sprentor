import { InputMedia, TelegramClient } from '@mtcute/bun'
import { askedBy, getMedia, requestedLink } from '../lib/media_request'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import { tryCatch } from '../lib/try_catch'
import type { TelegramAction } from '../lib/types'
import { GrantService } from '../services/grant.service'

export class DownloadVideoAction implements TelegramAction {
  public static readonly slug = 'v1.download_stream_video'
  public static readonly command = ['.dlv']
  public static readonly meta = { description: 'Download a video from a link, or from the link you reply to' }
  public static readonly inject = [TelegramClient, GrantService] as const

  constructor(
    private readonly tg: TelegramClient,
    private readonly grants: GrantService
  ) {}

  async authorize(envelope: Envelope) {
    return await this.grants.mayUse(DownloadVideoAction.slug, envelope)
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

    const file = await getMedia(link, 'video')
    if (!file) {
      await react(this.tg, msg, '👎')
      return
    }

    const { error } = await tryCatch(
      this.tg.sendMedia(msg.chat.id, InputMedia.video(`file://${file}`, { supportsStreaming: true, caption: askedBy(msg.sender) }))
    )
    if (error) console.error(`Could not send ${file}:`, error)
    await react(this.tg, msg, error ? '👎' : '👍')
  }
}
