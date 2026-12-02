const GMAIL_SEARCH_BASE_URL = 'https://mail.google.com/mail/u/0/#search/'
const EMAIL_PATTERN = /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi

export function collectEmailAddresses(values: Array<string | null | undefined>): string[] {
  const addresses = new Set<string>()

  for (const value of values) {
    if (!value) continue

    const matches = value.match(EMAIL_PATTERN) ?? []
    for (const match of matches) addresses.add(match.toLowerCase())
  }

  return [...addresses]
}

export function buildGmailSearchQuery(values: Array<string | null | undefined>): string | null {
  const addresses = collectEmailAddresses(values)
  if (addresses.length === 0) return null

  const terms = addresses.flatMap((address) => [
    `from:${address}`,
    `to:${address}`,
    `cc:${address}`,
    `bcc:${address}`,
  ])

  return `{${terms.join(' ')}}`
}

export function buildGmailSearchUrl(values: Array<string | null | undefined>): string | null {
  const query = buildGmailSearchQuery(values)
  return query ? `${GMAIL_SEARCH_BASE_URL}${encodeURIComponent(query)}` : null
}
