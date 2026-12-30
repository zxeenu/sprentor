import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import { ImgBBStoreAction } from '../actions/img_bb_store.action'

const KEY = 'secret-key'
const before = { fetch: globalThis.fetch, key: process.env.IMGBB_API_KEY }
let uploads: File[] = []
let answers: (() => Response)[] = []
let logged: ReturnType<typeof spyOn>[] = []

const accepted = () => Response.json({ success: true, status: 200, data: { delete_url: 'https://ibb.co/x/delete-me' } })
const refused = () => Response.json({ status_code: 400, error: { message: 'Invalid API v1 key.' } }, { status: 400 })

beforeEach(() => {
  uploads = []
  answers = []
  process.env.IMGBB_API_KEY = KEY
  logged = [spyOn(console, 'log').mockImplementation(() => {}), spyOn(console, 'error').mockImplementation(() => {})]
  globalThis.fetch = (async (_: string, init: any) => {
    uploads.push(init.body.get('image'))
    return (answers.shift() ?? accepted)()
  }) as any
})
afterEach(() => {
  globalThis.fetch = before.fetch
  if (before.key === undefined) delete process.env.IMGBB_API_KEY
  else process.env.IMGBB_API_KEY = before.key
  for (const spy of logged) spy.mockRestore()
})
const log = () => Bun.inspect(logged.flatMap((spy) => spy.mock.calls))

const photo = (fileId: string) => ({ media: { type: 'photo', fileId } })
async function steal(replyTo: any, album: any[] = []) {
  const reactions: string[] = []
  const tg: any = {
    sendReaction: async (r: any) => reactions.push(r.emoji),
    downloadAsBuffer: async (media: any) => new TextEncoder().encode(media.fileId),
    getMessageGroup: async () => album
  }
  await new ImgBBStoreAction(tg, {} as any, {} as any).handle({ msg: { id: 1, chat: { id: -5 }, getReplyTo: async () => replyTo } } as any)
  return reactions
}

test('a picture is uploaded, and the link to delete it is not logged', async () => {
  expect(await steal(photo('a'))).toEqual(['👀', '👍'])
  expect(uploads.map((file) => file.name)).toEqual(['a.jpg'])
  expect(await uploads[0]!.text()).toBe('a')
  expect(log()).not.toContain('delete-me')
})

test('without a picture there is a 👎', async () => {
  expect(await steal(null)).toEqual(['👎'])
  expect(await steal({ media: null })).toEqual(['👎'])
  expect(await steal({ media: { type: 'video' } })).toEqual(['👎'])
  expect(uploads).toEqual([])
})

test('a refused picture gets a 👎, and the reason is logged', async () => {
  answers = [refused, () => new Response('<html>', { status: 502 }), () => Response.json({ success: false })]
  for (let i = 0; i < 3; i++) expect(await steal(photo('a'))).toEqual(['👀', '👎'])
  expect(log()).toContain('Invalid API v1 key.')
})

test('a failed connection gets a 👎, and the API key is not logged', async () => {
  answers = [
    () => {
      throw Object.assign(new Error('Unable to connect'), { path: `https://api.imgbb.com/1/upload?key=${KEY}` })
    }
  ]
  expect(await steal(photo('a'))).toEqual(['👀', '👎'])
  expect(log()).toContain('Unable to connect')
  expect(log()).not.toContain(KEY)
})

test('an album is uploaded whole, also when one of its pictures fails', async () => {
  const reply = { ...photo('a'), id: 2, chat: { id: -5 }, groupedId: 'g' }
  const album = [photo('a'), { media: { type: 'video' } }, photo('b'), photo('c')]
  expect(await steal(reply, album)).toEqual(['👀', '👍'])
  expect(uploads.map((file) => file.name)).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])

  uploads = []
  answers = [accepted, refused]
  expect(await steal(reply, album)).toEqual(['👀', '👎'])
  expect(uploads.length).toBe(3)
})

test('without an API key nothing is sent', async () => {
  delete process.env.IMGBB_API_KEY
  expect(await steal(photo('a'))).toEqual(['👀', '👎'])
  expect(uploads).toEqual([])
})
