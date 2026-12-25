import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'

/** Between two looks at the picture: often enough for a hand, seldom enough for a battery. */
const PAUSE_MS = 150

/** The camera looks for a QR code by itself. The picture stays on the device: nothing is
 * recorded or sent, and the camera is off once the window closes. */
export function QrScanner({
  onFound,
  onPhoto,
  onClose,
}: {
  onFound: (text: string) => void
  /** Another way, when there is no camera. */
  onPhoto: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const view = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState<'denied' | 'noCamera' | null>(null)
  const found = useEffectEvent(onFound)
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
        const { scanFrame } = await import('./scanQr')
        if (closed) return
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        })
        const video = view.current
        // The window may close while the browser asks for the permission.
        if (closed || !video) return turnOff()
        // Another app can take the camera away: a black square would not say so.
        for (const track of stream.getTracks()) {
          track.addEventListener('ended', () => {
            window.clearTimeout(timer)
            setFailed('noCamera')
          })
        }
        video.srcObject = stream
        await video.play()
        const canvas = document.createElement('canvas')
        const look = () => {
          if (closed) return
          const text = scanFrame(video, canvas)
          if (text === null) timer = window.setTimeout(look, PAUSE_MS)
          else found(text)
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
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent sheet>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <DialogTitle>{s('receipt.scan')}</DialogTitle>
          <DialogDescription role={failed ? 'alert' : undefined}>
            {s(failed ? `receipt.${failed}` : 'receipt.aim')}
          </DialogDescription>
          {failed ? null : (
            <video
              ref={view}
              muted
              playsInline
              aria-label={s('receipt.camera')}
              className="aspect-square w-full rounded-md bg-muted object-cover"
            />
          )}
          <DialogFooter>
            {failed ? (
              <Button onClick={onPhoto}>{s('receipt.photo')}</Button>
            ) : null}
            <DialogClose asChild>
              <Button variant="ghost">{t('common.cancel')}</Button>
            </DialogClose>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
