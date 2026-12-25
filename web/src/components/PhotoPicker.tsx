import { ImagePlus, LoaderCircle, X } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { PICTURE_TYPES } from '@/lib/photo'

export interface PickedPhoto {
  id: number
  /** What the thumbnail shows. */
  url: string
}

/** Photos that go with a form: small squares with a cross, and a tile that adds more
 * while there is room. The empty picker is a button with words. */
export function PhotoPicker({
  photos,
  max,
  addLabel,
  removeLabel,
  reading,
  disabled,
  onAdd,
  onRemove,
}: {
  photos: readonly PickedPhoto[]
  max: number
  addLabel: string
  /** Names the photo by its number, from 1. */
  removeLabel: (number: number) => string
  /** The chosen files are being prepared. */
  reading?: boolean
  disabled?: boolean
  onAdd: (files: File[]) => void
  onRemove: (id: number) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const choose = () => input.current?.click()
  return (
    <div className="flex flex-wrap gap-2.5">
      <input
        data-testid="photo-files"
        hidden
        ref={input}
        type="file"
        multiple
        accept={PICTURE_TYPES}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          // The same file can be chosen again after it was removed.
          event.target.value = ''
          if (files.length > 0) onAdd(files)
        }}
      />
      {photos.map(({ id, url }, index) => (
        <div key={id} className="relative size-21">
          <img
            src={url}
            alt=""
            className="size-full rounded-md object-cover outline-1 -outline-offset-1 outline-(--outline-variant)"
          />
          <button
            type="button"
            aria-label={removeLabel(index + 1)}
            disabled={disabled}
            className="group/remove absolute top-0 right-0 grid size-10 place-items-center outline-none disabled:pointer-events-none"
            onClick={() => onRemove(id)}
          >
            <span className="grid size-6.5 place-items-center rounded-full bg-black/62 text-white group-focus-visible/remove:outline-2 group-focus-visible/remove:outline-offset-1 group-focus-visible/remove:outline-focus">
              <X aria-hidden="true" className="size-4" />
            </span>
          </button>
        </div>
      ))}
      {photos.length === 0 ? (
        <Button
          type="button"
          variant="secondary"
          disabled={disabled}
          pending={reading}
          onClick={choose}
        >
          <ImagePlus />
          {addLabel}
        </Button>
      ) : photos.length < max ? (
        <button
          type="button"
          aria-label={addLabel}
          aria-busy={reading || undefined}
          disabled={disabled || reading}
          className="grid size-21 place-items-center rounded-md bg-tone-container text-on-tone-container transition-[scale,filter] duration-(--duration-press) ease-standard outline-none hover:brightness-[0.96] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus active:scale-[0.96] disabled:pointer-events-none"
          onClick={choose}
        >
          {reading ? (
            <LoaderCircle aria-hidden="true" className="size-6 animate-spin" />
          ) : (
            <ImagePlus aria-hidden="true" className="size-6" />
          )}
        </button>
      ) : null}
    </div>
  )
}
