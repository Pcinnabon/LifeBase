import { ImagePlus, LoaderCircle, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useDeleteStockPhoto,
  useUploadStockPhoto,
  type StockItemDetails,
} from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { errorMessage } from '@/i18n/errors'
import { PICTURE_TYPES, shrinkPhoto } from '@/lib/photo'
import { useOnline } from '@/pwa/online'
import { useRefreshStorage } from './useRefreshStorage'

/** The photo of a thing, or a quiet way to add one. */
export function PhotoBox({
  url,
  name,
  pending = false,
  disabled = false,
  onPick,
  onRemove,
}: {
  url: string | null
  name: string
  pending?: boolean
  disabled?: boolean
  /** A smaller copy of the chosen picture. */
  onPick: (photo: Blob) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const input = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = reading || pending
  const pick = async (file: File) => {
    setFailed(false)
    setReading(true)
    try {
      onPick(await shrinkPhoto(file))
    } catch {
      setFailed(true)
    }
    setReading(false)
  }
  return (
    <div className="grid justify-items-start gap-1">
      <input
        data-testid="item-photo"
        hidden
        ref={input}
        type="file"
        accept={PICTURE_TYPES}
        onChange={(event) => {
          const file = event.target.files?.[0]
          // The same file can be chosen again after it was removed.
          event.target.value = ''
          if (file) void pick(file)
        }}
      />
      {url ? (
        <div className="relative">
          <img
            src={url}
            alt={s('photo.alt', { name })}
            className="max-h-56 max-w-full rounded-lg object-contain outline-1 -outline-offset-1 outline-(--outline-variant)"
          />
          <button
            type="button"
            aria-label={s('photo.remove')}
            disabled={disabled || busy}
            className="group/remove absolute top-0 right-0 grid size-12 place-items-center outline-none disabled:hidden"
            onClick={onRemove}
          >
            <span className="grid size-7 place-items-center rounded-full bg-black/62 text-white group-focus-visible/remove:outline-2 group-focus-visible/remove:outline-offset-1 group-focus-visible/remove:outline-focus">
              <X aria-hidden="true" className="size-4" />
            </span>
          </button>
        </div>
      ) : disabled ? null : (
        <button
          type="button"
          aria-busy={busy || undefined}
          disabled={busy}
          className="-ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-md px-1 text-sm/5 text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-focus"
          onClick={() => input.current?.click()}
        >
          {busy ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin"
            />
          ) : (
            <ImagePlus aria-hidden="true" className="size-4 shrink-0" />
          )}
          {s('photo.add')}
        </button>
      )}
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {t('errors.unsupported_image')}
        </p>
      ) : null}
    </div>
  )
}

/** The same for a thing that is kept already: saved at once. */
export function ItemPhoto({ item }: { item: StockItemDetails }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [removing, setRemoving] = useState(false)
  const upload = useUploadStockPhoto({ mutation: { onSuccess: refresh } })
  const remove = useDeleteStockPhoto({
    mutation: {
      onSuccess: () => {
        setRemoving(false)
        return refresh()
      },
    },
  })
  return (
    <>
      <PhotoBox
        url={item.photo_url}
        name={item.name}
        pending={upload.isPending}
        disabled={!online}
        onPick={(file) => upload.mutate({ itemId: item.id, data: { file } })}
        onRemove={() => {
          remove.reset()
          setRemoving(true)
        }}
      />
      {upload.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, upload.error)}
        </p>
      ) : null}
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={s('photo.removeTitle')}
        text={s('photo.removeText', { name: item.name })}
        confirm={s('photo.remove')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ itemId: item.id })}
      />
    </>
  )
}
