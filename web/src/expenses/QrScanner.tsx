import { useTranslation } from 'react-i18next'
import { useCamera } from '@/camera/useCamera'
import { Button } from '@/components/ui/button'
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'

const loadReader = async () => (await import('./scanQr')).scanFrame

/** In a window: the camera looks for a QR code by itself. The picture stays on the device: nothing is
 * recorded or sent, and the camera is off once the window closes. */
export function QrScanner({
  onFound,
  onPhoto,
}: {
  onFound: (text: string) => void
  /** Another way, when there is no camera. */
  onPhoto: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const { view, failed } = useCamera({
    load: loadReader,
    pause: 150,
    once: true,
    onCode: onFound,
  })
  return (
    <>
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
    </>
  )
}
