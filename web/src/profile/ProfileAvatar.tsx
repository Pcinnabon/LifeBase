import { useState, useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DefaultAvatar } from '@/api/generated'
import { AVATAR_TYPES, AVATAR_MAX_BYTES } from '@/profile/limits'
import { defaultAvatarSrc } from './avatars'
import { UserAvatar } from './UserAvatar'
import { useCurrentUser, useSaveProfile, useStoreProfile } from '@/auth/session'
import { useUploadAvatar } from '@/api/generated'
import { errorMessage } from '@/i18n/errors'

const pictures = Object.values(DefaultAvatar)
const center = { x: 0, y: 0, zoom: 1 }
type Frame = typeof center

// Positions are fractions of the square, independent of the preview's CSS size.
function geometry(image: HTMLImageElement, frame: Frame) {
  const scale = frame.zoom / Math.min(image.naturalWidth, image.naturalHeight)
  const width = image.naturalWidth * scale,
    height = image.naturalHeight * scale
  const limit = (value: number, size: number) =>
    Math.max((1 - size) / 2, Math.min((size - 1) / 2, value))
  return { width, height, x: limit(frame.x, width), y: limit(frame.y, height) }
}
function crop(image: HTMLImageElement, frame: Frame) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const { width, height, x, y } = geometry(image, frame)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  context.drawImage(
    image,
    512 * ((1 - width) / 2 + x),
    512 * ((1 - height) / 2 + y),
    512 * width,
    512 * height,
  )
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))),
      'image/png',
    ),
  )
}

export function ProfileAvatar({ cancel }: { cancel: () => void }) {
  const user = useCurrentUser()
  const current = user.default_avatar
  const save = useSaveProfile()
  const store = useStoreProfile()
  const upload = useUploadAvatar({ mutation: { onSuccess: store } })
  const pending = upload.isPending || save.isPending
  async function commit() {
    if (image) {
      setBusy(true)
      try {
        const file = await crop(image, frame)
        upload.mutate({ data: { file } }, { onSuccess: cancel })
      } catch {
        warn(t('errors.unsupported_image'))
      } finally {
        setBusy(false)
      }
    } else if (selected) {
      save.mutate({ data: { default_avatar: selected } }, { onSuccess: cancel })
    }
  }
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const [selected, select] = useState(current)
  const [image, setImage] = useState<HTMLImageElement>()
  const [frame, move] = useState(center)
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const drag = useRef<{ x: number; y: number } | undefined>(undefined)
  const input = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  function pick(src: DefaultAvatar) {
    generation.current++
    setBusy(false)
    warn('')
    setImage(undefined)
    select(src)
  }
  async function load(file: File) {
    setBusy(false)
    const id = ++generation.current
    if (file.size > AVATAR_MAX_BYTES) {
      warn(t('errors.file_too_large'))
      return
    }
    if (!AVATAR_TYPES.split(',').includes(file.type)) {
      warn(t('errors.unsupported_image'))
      return
    }
    const reader = new FileReader()
    const photo = new Image()
    setBusy(true)
    warn('')
    try {
      photo.src = await new Promise<string>((resolve, reject) => {
        reader.onload = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Invalid file'))
        reader.onerror = () => reject(new Error('File unavailable'))
        reader.readAsDataURL(file)
      })
      await photo.decode()
      if (id !== generation.current) return
      move(center)
      setImage(photo)
    } catch {
      if (id === generation.current) warn(t('errors.unsupported_image'))
    } finally {
      if (id === generation.current) setBusy(false)
    }
  }
  const box = image ? geometry(image, frame) : null
  const uploaded = Boolean(user.avatar_url)
  return (
    <fieldset disabled={pending} className="grid min-w-0 gap-5">
      {image && box ? (
        <div className="grid gap-3">
          <div
            className="relative mx-auto aspect-square w-full max-w-60 touch-none overflow-hidden rounded-full bg-muted cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = {
                x: e.clientX - box.x * e.currentTarget.clientWidth,
                y: e.clientY - box.y * e.currentTarget.clientHeight,
              }
            }}
            onPointerMove={(e) => {
              const start = drag.current
              if (!start) return
              const next = geometry(image, {
                ...frame,
                x: (e.clientX - start.x) / e.currentTarget.clientWidth,
                y: (e.clientY - start.y) / e.currentTarget.clientHeight,
              })
              move({ x: next.x, y: next.y, zoom: frame.zoom })
            }}
            onLostPointerCapture={() => {
              drag.current = undefined
            }}
          >
            <img
              draggable={false}
              alt={t('profile.avatar')}
              src={image.src}
              className="pointer-events-none absolute max-w-none select-none"
              style={{
                width: box.width * 100 + '%',
                height: box.height * 100 + '%',
                left: ((1 - box.width) / 2 + box.x) * 100 + '%',
                top: ((1 - box.height) / 2 + box.y) * 100 + '%',
              }}
            />
          </div>
          <input
            type="range"
            aria-label={s('zoom')}
            className="w-full accent-tone"
            min={1}
            max={4}
            step={0.05}
            value={frame.zoom}
            onChange={(e) => {
              const zoom = Number(e.target.value)
              const { x, y } = geometry(image, { ...frame, zoom })
              move({ x, y, zoom })
            }}
          />
          <p className="text-sm text-muted-foreground">{s('crop')}</p>
        </div>
      ) : selected ? (
        <img
          alt={t('profile.avatar')}
          className="mx-auto size-32 rounded-full"
          src={defaultAvatarSrc(selected)}
        />
      ) : (
        <UserAvatar user={user} className="mx-auto size-32 text-4xl" />
      )}
      <input
        data-testid="avatar-file"
        hidden
        ref={input}
        type="file"
        accept={AVATAR_TYPES}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void load(file)
        }}
      />
      <div className="grid gap-2">
        <Button
          className="h-11"
          variant="secondary"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload />
          {busy ? t('common.loading') : t('profile.uploadAvatar')}
        </Button>
        {uploaded && selected === current && !image && (
          <Button variant="ghost" onClick={() => pick(DefaultAvatar.avatar_01)}>
            {t('profile.removeAvatar')}
          </Button>
        )}
        <p className="text-sm text-muted-foreground">
          {uploaded && selected !== current && !image
            ? s('chooseDefault')
            : t('profile.avatarHint')}
        </p>
        {error && (
          <p className="text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
      <div>
        <h3 className="mb-3 font-medium">{s('standard')}</h3>
        <div className="grid grid-cols-4 gap-3 @2xl:grid-cols-6">
          {pictures.map((code, i) => {
            const src = defaultAvatarSrc(code),
              chosen = !image && selected === code
            return (
              <button
                key={code}
                aria-label={t('profile.avatarOption', { number: i + 1 })}
                aria-pressed={chosen}
                className="relative aspect-square rounded-full p-1"
                onClick={() => pick(code)}
              >
                <img src={src} className="size-full rounded-full" alt="" />
                {chosen && (
                  <Check className="absolute bottom-0 right-0 size-5 rounded-full bg-tone p-0.5 text-on-tone" />
                )}
              </button>
            )
          })}
        </div>
      </div>
      <div className="sticky bottom-0 flex gap-2 bg-card py-3">
        <Button variant="ghost" className="h-11" onClick={cancel}>
          {t('common.cancel')}
        </Button>
        <Button
          className="h-11 flex-1"
          disabled={busy || (!image && selected === current)}
          onClick={() => void commit()}
        >
          {t('common.save')}
        </Button>
      </div>
      {(save.error || upload.error) && (
        <p role="alert" className="text-destructive">
          {errorMessage(t, save.error ?? upload.error)}
        </p>
      )}
    </fieldset>
  )
}
