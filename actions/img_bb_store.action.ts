import type { Photo, TelegramClient } from '@mtcute/bun'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import { tryCatch } from '../lib/try_catch'
import type { TelegramAction } from '../lib/types'
import type { AuthService } from '../services/auth.service'
import type { PrismaClient } from '../lib/generated/prisma/client'
import { getTelegramMsgPolicyData } from '../lib/helpers'

/** Commands run one at a time, so a stuck upload must not hold up the others. */
const UPLOAD_TIMEOUT = 60_000

export class ImgBBStoreAction implements TelegramAction {
  public static readonly slug = 'v1.img_bb_store'
  public static readonly command = ['.imgbb', '.steal', '.yoink']
  public static readonly meta = { description: 'Upload a picture to imgbb. Hahahaha' }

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
          action_slug: ImgBBStoreAction.slug,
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
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')

    const replyTo = await msg.getReplyTo()
    // An album is several messages, of which the reply names only one.
    const messages = replyTo?.groupedId ? await this.tg.getMessageGroup({ chatId: replyTo.chat.id, message: replyTo.id }) : [replyTo]
    const pictures = messages.map((message) => message?.media).filter((media): media is Photo => media?.type === 'photo')

    if (!pictures.length) {
      await react(this.tg, msg, '👎')
      return
    }

    await react(this.tg, msg, '👀')

    let failed = 0
    for (const picture of pictures) {
      const { error } = await tryCatch(this.upload(picture))
      if (error) {
        failed++
        // Only the message: the rest of the error can hold the address, which has the API key in it.
        console.error('Could not upload a picture to imgbb:', error.message)
      }
    }

    await react(this.tg, msg, failed ? '👎' : '👍')
  }

  /** Goes through memory, so no file is left behind. */
  private async upload(picture: Photo) {
    const key = process.env.IMGBB_API_KEY
    if (!key) throw new Error('IMGBB_API_KEY is not set')

    const data = await this.tg.downloadAsBuffer(picture)
    const form = new FormData()
    form.append('image', new Blob([data as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }), `${picture.fileId}.jpg`)

    const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT)
    })
    // Don't log all of it: it has the link that deletes the picture.
    const body = (await res.json().catch(() => null)) as { success?: boolean; error?: { message?: string } } | null
    if (!res.ok || !body?.success) throw new Error(`imgbb answered ${res.status}: ${body?.error?.message ?? 'no reason given'}`)
  }
}
