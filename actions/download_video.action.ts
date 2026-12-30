import { InputMedia, type TelegramClient } from '@mtcute/bun'
import { getTelegramMsgPolicyData, hashString } from '../lib/helpers'
import { DownloadTimeout, downloadMediaObject, finishedFile } from '../lib/downloader'
import { parseLink } from '../lib/link'
import { getPath } from '../lib/path'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import { rm, utimes } from 'fs/promises'
import { join } from 'path'
import type { TelegramAction } from '../lib/types'
import type { AuthService } from '../services/auth.service'
import { tryCatch } from '../lib/try_catch'
import type { PrismaClient } from '../lib/generated/prisma/client'
import { sleep } from 'bun'

export class DownloadVideoAction implements TelegramAction {
  public static readonly slug = 'v1.download_stream_video'
  public static readonly command = ['.dlv']
  public static readonly meta = { description: 'Download a video from a link, or from the link you reply to' }

  constructor(
    private readonly tg: TelegramClient,
    private readonly auth: AuthService,
    private readonly prisma: PrismaClient
  ) {}

  async authorize(envelope: Envelope) {
    if (!envelope.msg) throw new Error('No msg found')

    const payload = getTelegramMsgPolicyData(envelope.msg)
    if (payload) {
      const grant = await this.prisma.chatAccessGrant.findFirst({
        where: {
          granted_chat_id: String(payload.chatId),
          granted_user_id: String(payload.userId),
          action_slug: DownloadVideoAction.slug,
          deleted_at: null
        }
      })

      if (grant) {
        return true
      }
    }

    return await this.auth.isAuthenticated(envelope)
  }

  async handle(envelope: Envelope) {
    if (!envelope.msg) throw new Error('No msg found')

    const text = envelope.msg.text ?? ''
    const replyTo = await envelope.msg.getReplyTo()
    const replyText = replyTo?.text ?? ''

    const downloadLink = (() => {
      const textSeg = text.split(/\s+/)
      const replySeg = replyText.trim().split(/\s+/)
      const linkSeg = textSeg.at(1)
      if (linkSeg) {
        const link = parseLink(linkSeg)
        return link ? { link, msgId: envelope.msg.id } : null
      }
      const replyLink = parseLink(replySeg.at(0))
      if (replyLink) return { link: replyLink, msgId: replyTo?.id! }
      return null
    })()

    if (!downloadLink) {
      await react(this.tg, envelope.msg, '👎')
      return
    }

    await react(this.tg, envelope.msg, '👀')

    const linkHash = hashString(downloadLink.link)
    const path = join(getPath().downloads, 'video', linkHash)

    // --- use the video from last time, if there is one ---
    let file = finishedFile(path, linkHash)
    if (file) {
      await tryCatch(utimes(path, new Date(), new Date())) // in use again, so the cleanup leaves it for another day
    }

    // --- otherwise download it ---
    if (!file) {
      const RETRY_LIMIT = 3
      for (let i = 1; i <= RETRY_LIMIT; i++) {
        console.log(`Attempt download ${i} | Link: ${downloadLink.link}`)
        const result = await tryCatch(
          downloadMediaObject(downloadLink.link, {
            dir: path,
            filename: linkHash,
            type: 'video',
            withExtension: false
          })
        )

        if (!result.error) {
          file = result.data

          break
        }

        console.warn(`Failed download ${i} of ${RETRY_LIMIT} | Link: ${downloadLink.link}`)
        console.warn(result.error)
        if (result.error instanceof DownloadTimeout) break // others are waiting
        if (i < RETRY_LIMIT) await sleep(1000)
      }
    }

    if (!file) {
      await tryCatch(rm(path, { recursive: true, force: true })) // leave no half downloads behind
      await react(this.tg, envelope.msg, '👎')
      return
    }

    console.log(file)

    const { error } = await tryCatch(
      this.tg.sendMedia(envelope.msg.chat.id, InputMedia.video(`file://${file}`, { supportsStreaming: true, caption: 'Here you go' }), {
        // replyTo: downloadLink.msgId,
        // mustReply: false
      })
    )

    if (error) {
      console.error(`Could not send ${file}:`, error)
      await react(this.tg, envelope.msg, '👎')
      return
    }

    await react(this.tg, envelope.msg, '👍')
    return
  }
}
