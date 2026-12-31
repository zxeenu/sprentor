import type { Envelope } from './router'

/** Whether someone replied to a message. In a forum, every other message counts as a reply to the start of its topic. */
export function isReply(msg: NonNullable<Envelope['msg']>) {
  const reply = msg.replyToMessage
  return !!reply && !(reply.isForumTopic && reply.id === reply.threadId)
}
