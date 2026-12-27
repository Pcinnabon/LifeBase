/**
 * An assistant sent a visitor here who has to sign in first. Google brings them back to
 * Today, in the same tab, so the request waits in the memory of the tab, for as long as an
 * assistant usually waits itself.
 */
const KEY = 'lifebase:connect'
const WAITS_MS = 10 * 60_000

export const CONNECT = '/connect'

export function rememberRequest(search: string): void {
  sessionStorage.setItem(KEY, JSON.stringify({ search, at: Date.now() }))
}

/** The address to go on with, or null. */
export function waitingRequest(): string | null {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (
      typeof kept === 'object' &&
      kept !== null &&
      'search' in kept &&
      'at' in kept &&
      typeof kept.search === 'string' &&
      typeof kept.at === 'number' &&
      Date.now() - kept.at < WAITS_MS
    ) {
      return CONNECT + kept.search
    }
  } catch {
    // Not ours, or broken: there is nothing to go on with.
  }
  return null
}

export function forgetRequest(): void {
  sessionStorage.removeItem(KEY)
}
