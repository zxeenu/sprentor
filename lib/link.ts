/** The http(s) link in what someone typed, or null. `youtu.be/abc` is fine too, and gets https:// in front. */
export function parseLink(input: string | undefined) {
  if (!input) return null
  const link = /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]|$)/i.test(input) && !input.startsWith('-') ? `https://${input}` : input
  if (!/^https?:\/\//i.test(link)) return null
  return URL.canParse(link) ? link : null
}
