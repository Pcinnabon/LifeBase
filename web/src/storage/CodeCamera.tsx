import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Between two looks at the picture: often enough for a hand, seldom enough for a battery. */
const PAUSE_MS = 120
/** A code that left the picture for this long is another package when it comes back. */
const GONE_MS = 1200
/** Every so many looks the QR code of a receipt is looked for too. */
const RECEIPT_EVERY = 4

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
  const view = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState<'denied' | 'noCamera' | null>(null)
  const found = useEffectEvent((code: string) => {
    if (!paused) onCode(code)
  })
  useEffect(() => {
    let closed = false
    let timer: number | undefined
    let stream: MediaStream | undefined
    const turnOff = () => {
      window.clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
    const start = async () => {
      try {
        const { scanFrame } = await import('./scanCode')
        if (closed) return
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        })
        const video = view.current
        // The page may close while the browser asks for the permission.
        if (closed || !video) return turnOff()
        // Another app can take the camera away: a black picture would not say so.
        for (const track of stream.getTracks()) {
          track.addEventListener('ended', () => {
            window.clearTimeout(timer)
            setFailed('noCamera')
          })
        }
        video.srcObject = stream
        await video.play()
        const canvas = document.createElement('canvas')
        let looks = 0
        let last = ''
        let taken = ''
        let seenAt = 0
        const look = () => {
          if (closed) return
          looks += 1
          const now = performance.now()
          const code = scanFrame(video, canvas, looks % RECEIPT_EVERY === 0)
          if (taken && now - seenAt > GONE_MS) taken = ''
          if (code !== null) {
            const isSure = code === last || !/^\d+$/.test(code)
            last = code
            if (code === taken) seenAt = now
            // Bars are read twice before they are believed.
            else if (isSure) {
              taken = code
              seenAt = now
              found(code)
            }
          }
          timer = window.setTimeout(look, PAUSE_MS)
        }
        look()
      } catch (error) {
        turnOff()
        if (closed) return
        const isDenied =
          error instanceof DOMException && error.name === 'NotAllowedError'
        setFailed(isDenied ? 'denied' : 'noCamera')
      }
    }
    void start()
    return () => {
      closed = true
      turnOff()
    }
  }, [])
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
