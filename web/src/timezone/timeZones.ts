/**
 * Time zones on the website. The profile stores an IANA name ("Europe/Berlin"); the
 * backend dates workouts, practice check-ins and body weights by it. The browser
 * knows the device's zone, so the website fills an empty profile from it and asks
 * before replacing a different one (the member may be travelling).
 */

/** The device's time zone, or undefined if the browser does not tell. */
export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
  } catch {
    return undefined
  }
}

/**
 * Zones to choose from: the browser's list, plus UTC and the given current ones
 * (some browsers list neither UTC nor older aliases they report themselves).
 */
export function timeZoneChoices(
  ...current: (string | null | undefined)[]
): string[] {
  const listed =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : []
  const extra = current.filter((zone): zone is string => Boolean(zone))
  return [...new Set([...listed, 'UTC', ...extra])].sort((a, b) =>
    a.localeCompare(b),
  )
}

/** The zone's offset now: "UTC+2"; empty for a name this browser does not know. */
export function zoneOffset(zone: string, now = new Date()): string {
  try {
    const offset = new Intl.DateTimeFormat('en', {
      timeZone: zone,
      timeZoneName: 'shortOffset',
    })
      .formatToParts(now)
      .find((part) => part.type === 'timeZoneName')?.value
    // Some browsers say "GMT", others "GMT+0".
    return offset?.replace('GMT', 'UTC').replace(/[+-]0$/, '') ?? ''
  } catch {
    return ''
  }
}

/** The time in the zone now: "15:30"; empty for a name this browser does not know. */
export function zoneTime(
  language: string,
  zone: string,
  now = new Date(),
): string {
  try {
    return new Intl.DateTimeFormat(language, {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
    }).format(now)
  } catch {
    return ''
  }
}

export const TIMEZONE_PROMPT_STORAGE_KEY = 'lifebase-timezone-prompt-dismissed'

/** The device zone for which the member answered "Not now". */
export function dismissedTimeZone(storage: Storage | undefined): string | null {
  return storage?.getItem(TIMEZONE_PROMPT_STORAGE_KEY) ?? null
}

export function dismissTimeZone(
  storage: Storage | undefined,
  zone: string,
): void {
  storage?.setItem(TIMEZONE_PROMPT_STORAGE_KEY, zone)
}
