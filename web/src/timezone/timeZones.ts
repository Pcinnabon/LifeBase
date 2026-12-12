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

/** "Europe/Berlin (GMT+05:00)": the name with the zone's current offset. */
export function timeZoneLabel(
  language: string,
  zone: string,
  now = new Date(),
): string {
  try {
    const offset = new Intl.DateTimeFormat(language, {
      timeZone: zone,
      timeZoneName: 'longOffset',
    })
      .formatToParts(now)
      .find((part) => part.type === 'timeZoneName')?.value
    return offset ? `${zone.replaceAll('_', ' ')} (${offset})` : zone
  } catch {
    // A name this browser does not know: show it as it is.
    return zone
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
