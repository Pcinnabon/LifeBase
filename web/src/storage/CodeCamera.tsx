import { useTranslation } from 'react-i18next'
import { useCamera, type FrameReader } from '@/camera/useCamera'

/** A code that left the picture for this long is another package when it comes back. */
const GONE_MS = 1200
/** Every so many looks the QR code of a receipt is looked for too. */
const RECEIPT_EVERY = 4

/** Every package once: a code is told when it comes into sight, not while it stays there. */
async function loadReader(): Promise<FrameReader> {
  const { scanFrame } = await import('./scanCode')
  let looks = 0
  let last = ''
  let taken = ''
  let seenAt = 0
  return (video, canvas) => {
    looks += 1
    const now = performance.now()
    const code = scanFrame(video, canvas, looks % RECEIPT_EVERY === 0)
    if (taken && now - seenAt > GONE_MS) taken = ''
    if (code === null) return null
    // Bars are read twice before they are believed.
    const isSure = code === last || !/^\d+$/.test(code)
    last = code
    if (code !== taken && !isSure) return null
    seenAt = now
    if (code === taken) return null
    taken = code
    return code
  }
}

/** The camera reads bar codes one after another by itself. The picture stays on the
 * device: nothing is recorded or sent, and the camera is off once the page closes. */
export function CodeCamera({
  paused,
  onCode,
}: {
  /** A window is open over the page. */
  paused: boolean
  onCode: (code: string) => void
}) {
  const { t } = useTranslation('storage')
  const { view, failed } = useCamera({
    load: loadReader,
    pause: 120,
    onCode: (code) => {
      if (!paused) onCode(code)
    },
  })
  if (failed) {
    return (
      <p role="alert" className="text-muted-foreground">
        {t(`scan.${failed}`)}
      </p>
    )
  }
  return (
    <div className="grid gap-2">
      <video
        ref={view}
        muted
        playsInline
        aria-label={t('scan.camera')}
        className="aspect-4/3 w-full rounded-md bg-muted object-cover"
      />
      <p className="text-sm/5 text-muted-foreground">{t('scan.aim')}</p>
    </div>
  )
}
