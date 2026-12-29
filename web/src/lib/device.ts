/** DEVICE_MAX_LENGTH in the backend. */
const MAX_LENGTH = 500

interface Brand {
  brand: string
  version: string
}

/** What Chromium browsers tell instead of a full user agent string. Not in the
 * TypeScript library yet. */
interface UserAgentData {
  getHighEntropyValues: (hints: string[]) => Promise<{
    platform?: string
    platformVersion?: string
    model?: string
    fullVersionList?: Brand[]
  }>
}

declare global {
  interface Navigator {
    readonly userAgentData?: UserAgentData
  }
}

/** Windows 11 calls itself 13 and higher here, Windows 10 less. */
function system(platform = '', version = ''): string {
  if (platform !== 'Windows') return `${platform} ${version}`.trim()
  return Number.parseInt(version, 10) >= 13 ? 'Windows 11' : 'Windows 10'
}

/** "Google Chrome 150.0.1.2, Android 16.0.0, Pixel 9". Without the exact data, the
 * browser's own user agent string. */
async function browser(): Promise<string> {
  try {
    const data = await navigator.userAgentData?.getHighEntropyValues([
      'platformVersion',
      'model',
      'fullVersionList',
    ])
    // Browsers add a made-up brand ("Not A;Brand") and the engine to the list.
    const brands = data?.fullVersionList?.filter(
      ({ brand }) => !/not.*brand/i.test(brand),
    )
    const known =
      brands?.find(({ brand }) => brand !== 'Chromium') ?? brands?.[0]
    if (data && known) {
      return [
        `${known.brand} ${known.version}`,
        system(data.platform, data.platformVersion),
        data.model,
      ]
        .filter(Boolean)
        .join(', ')
    }
  } catch {
    // The browser keeps the exact data to itself.
  }
  return navigator.userAgent
}

/** The device as a report about a problem names it: browser, system, model, screen and
 * whether LifeBase runs as an installed app. */
export async function describeDevice(): Promise<string> {
  const screenSize = `${screen.width}×${screen.height}`
  const windowSize = `${window.innerWidth}×${window.innerHeight}`
  return [
    await browser(),
    `screen ${screenSize} @${Math.round(devicePixelRatio * 100) / 100}`,
    `window ${windowSize}`,
    window.matchMedia('(display-mode: standalone)').matches
      ? 'installed app'
      : 'browser tab',
  ]
    .join(', ')
    .slice(0, MAX_LENGTH)
}
