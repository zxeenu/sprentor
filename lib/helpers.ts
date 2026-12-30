import type { Message } from '@mtcute/bun'
import { createHash } from 'crypto'

export function hashString(input: string) {
  return createHash('sha256').update(input).digest('hex')
}

export function getTelegramMsgPolicyData(msg: Message) {
  const chatId = msg.chat.id
  const userName = msg.sender.username
  const userId = msg.sender.id

  if (!userId) {
    return null
  }

  return {
    userName,
    chatId,
    userId
  }
}
