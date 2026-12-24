/**
 * Whether the server can be reached. The browser's own online and offline events miss a
 * common case: a phone that has a network that carries nothing (a weak signal in a
 * gym). So a request that fails for lack of a connection also switches the app to
 * offline: queries then wait and keep showing the saved data instead of an error, and
 * the app checks every few seconds whether the server answers again.
 */
import { onlineManager } from '@tanstack/react-query'

/** A public endpoint that answers quickly when the server is reachable. */
export const PROBE_URL = '/api/v1/health'
export const PROBE_INTERVAL = 10_000

let probe: ReturnType<typeof setInterval> | null = null

// The browser's online event also ends the checks.
onlineManager.subscribe((online) => {
  if (online) stopProbe()
})

function stopProbe(): void {
  if (probe !== null) {
    clearInterval(probe)
    probe = null
  }
}

/** Asks whether the server answers again; the app goes online if it does. */
export async function checkServer(): Promise<void> {
  try {
    const response = await fetch(PROBE_URL, { credentials: 'same-origin' })
    if (response.ok) reportConnection()
  } catch {
    // Still no connection: the next check tries again.
  }
}

/** A request could not reach the server: the app is offline until it can again. */
export function reportNoConnection(): void {
  onlineManager.setOnline(false)
  probe ??= setInterval(() => void checkServer(), PROBE_INTERVAL)
}

/** The server answered: the app is online. */
export function reportConnection(): void {
  stopProbe()
  onlineManager.setOnline(true)
}

/** Whether a failed fetch means there was no connection (not a cancelled request). */
export function isNoConnection(error: unknown): boolean {
  return error instanceof TypeError
}
