import { Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { DefaultAvatar, useUploadAvatar } from '@/api/generated'
import { useCurrentUser, useSaveProfile, useStoreProfile } from '@/auth/session'
import { Block } from '@/components/Block'
import { LeaveGuard } from '@/components/LeaveGuard'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { BarSave } from '@/layout/BarSave'
import { PICTURE_TYPES } from '@/lib/photo'
import { useOnline } from '@/pwa/online'
import { defaultAvatarSrc } from './avatars'
import { AVATAR_MAX_BYTES } from './limits'
import { InBar, type PanelProps } from './panel'
import { UserAvatar } from './UserAvatar'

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

/** The photo in a dark square: the circle is what the avatar shows. Dragging moves the
 * photo, the slider zooms it; the photo always covers the circle. */
function Cropper({
  image,
  frame,
  onChange,
}: {
  image: HTMLImageElement
  frame: Frame
  onChange: (frame: Frame) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const drag = useRef<{ x: number; y: number } | undefined>(undefined)
  const circle = useRef<HTMLDivElement>(null)
  const box = geometry(image, frame)
  const size = () => circle.current?.clientWidth || 1
  return (
    <div className="mx-auto grid w-full max-w-75 gap-1.5">
      <div
        className="relative aspect-square cursor-grab touch-none overflow-hidden rounded-xl bg-black active:cursor-grabbing"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = {
            x: event.clientX - box.x * size(),
            y: event.clientY - box.y * size(),
          }
        }}
        onPointerMove={(event) => {
          const start = drag.current
          if (!start) return
          const { x, y } = geometry(image, {
            ...frame,
            x: (event.clientX - start.x) / size(),
            y: (event.clientY - start.y) / size(),
          })
          onChange({ x, y, zoom: frame.zoom })
        }}
        onLostPointerCapture={() => {
          drag.current = undefined
        }}
      >
        <div ref={circle} className="pointer-events-none absolute inset-[6%]">
          <img
            draggable={false}
            alt={t('profile.avatar')}
            src={image.src}
            className="absolute max-w-none select-none"
            style={{
              width: `${box.width * 100}%`,
              height: `${box.height * 100}%`,
              left: `${((1 - box.width) / 2 + box.x) * 100}%`,
              top: `${((1 - box.height) / 2 + box.y) * 100}%`,
            }}
          />
          <div className="absolute inset-0 rounded-full shadow-[0_0_0_100vw_rgb(0_0_0/0.55)]" />
        </div>
      </div>
      <input
        type="range"
        aria-label={s('zoom')}
        className="h-12 w-full accent-tone"
        min={1}
        max={4}
        step={0.05}
        value={frame.zoom}
        onChange={(event) => {
          const zoom = Number(event.target.value)
          const { x, y } = geometry(image, { ...frame, zoom })
          onChange({ x, y, zoom })
        }}
      />
    </div>
  )
}

/** The member's picture: a photo of their own or one of the default ones. The check in
 * the bar saves the choice and leads back. */
export function AvatarPanel({ heading, bar }: PanelProps) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const user = useCurrentUser()
  const current = user.default_avatar
  const save = useSaveProfile()
  const store = useStoreProfile()
  const upload = useUploadAvatar({ mutation: { onSuccess: store } })
  const online = useOnline()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const parent = pathname.slice(0, pathname.lastIndexOf('/'))
  const [selected, setSelected] = useState(current)
  const [image, setImage] = useState<HTMLImageElement>()
  const [frame, setFrame] = useState(center)
  const [problem, setProblem] = useState('')
  const [reading, setReading] = useState(false)
  const [done, setDone] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // Only the file chosen last counts, and none after the page is left.
  const generation = useRef(0)
  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  // The guard has to see that nothing is unsaved before the page is left.
  useEffect(() => {
    if (done) void navigate(parent, { replace: true })
  }, [done, navigate, parent])

  const changed = !done && (image !== undefined || selected !== current)
  const pending = upload.isPending || save.isPending
  const error = save.error ?? upload.error

  async function send() {
    setProblem('')
    if (image) {
      const file = await crop(image, frame).catch((reason: unknown) => {
        setProblem(t('errors.unsupported_image'))
        throw reason
      })
      await upload.mutateAsync({ data: { file } })
    } else if (selected) {
      await save.mutateAsync({ data: { default_avatar: selected } })
    }
  }
  function pick(code: DefaultAvatar) {
    generation.current++
    setReading(false)
    setProblem('')
    setSelected(code)
  }
  async function load(file: File) {
    const id = ++generation.current
    setReading(false)
    if (file.size > AVATAR_MAX_BYTES) {
      setProblem(t('errors.file_too_large'))
      return
    }
    if (!PICTURE_TYPES.split(',').includes(file.type)) {
      setProblem(t('errors.unsupported_image'))
      return
    }
    const reader = new FileReader()
    const photo = new Image()
    setReading(true)
    setProblem('')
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
      setFrame(center)
      setImage(photo)
    } catch {
      if (id === generation.current) setProblem(t('errors.unsupported_image'))
    } finally {
      if (id === generation.current) setReading(false)
    }
  }

  const message = problem || (error ? errorMessage(t, error) : '')
  const wrong = message ? (
    <p role="alert" className="text-sm/5 text-destructive">
      {message}
    </p>
  ) : null
  return (
    <>
      <InBar bar={bar}>
        <BarSave
          changed={changed}
          pending={pending}
          onSave={() =>
            void send().then(
              () => setDone(true),
              // The page shows what went wrong.
              () => undefined,
            )
          }
        />
      </InBar>
      <LeaveGuard changed={changed} text={s('avatarUnsaved')} onSave={send} />
      {image ? (
        <Block heading={heading}>
          <Cropper image={image} frame={frame} onChange={setFrame} />
          <p className="text-sm/5 text-muted-foreground">{s('crop')}</p>
          {wrong}
        </Block>
      ) : (
        <>
          <Block heading={heading}>
            {selected ? (
              <img
                alt={t('profile.avatar')}
                className="mx-auto size-36 rounded-full"
                src={defaultAvatarSrc(selected)}
              />
            ) : (
              <UserAvatar user={user} className="mx-auto size-36 text-4xl" />
            )}
            <input
              data-testid="avatar-file"
              hidden
              ref={input}
              type="file"
              accept={PICTURE_TYPES}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void load(file)
              }}
            />
            <Button
              variant={changed ? 'secondary' : 'default'}
              className="md:min-w-44 md:justify-self-start"
              disabled={!online || pending}
              pending={reading}
              onClick={() => input.current?.click()}
            >
              {s('upload')}
            </Button>
            {user.avatar_url && !changed ? (
              <Button
                variant="secondary"
                className="md:min-w-44 md:justify-self-start"
                disabled={!online}
                onClick={() => pick(DefaultAvatar.avatar_01)}
              >
                {s('remove')}
              </Button>
            ) : null}
            {wrong}
          </Block>
          <Block title={s('standard')}>
            <div className="grid grid-cols-4 justify-items-center gap-x-1.5 gap-y-3.5 md:grid-cols-3 lg:grid-cols-6">
              {pictures.map((code, index) => (
                <button
                  key={code}
                  type="button"
                  aria-label={t('profile.avatarOption', { number: index + 1 })}
                  aria-pressed={selected === code}
                  disabled={pending}
                  className="relative size-14 rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
                  onClick={() => pick(code)}
                >
                  <img
                    src={defaultAvatarSrc(code)}
                    className="size-full rounded-full"
                    alt=""
                  />
                  {selected === code ? (
                    <Check
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 size-6 rounded-full bg-tone-container p-0.75 text-on-tone-container"
                    />
                  ) : null}
                </button>
              ))}
            </div>
          </Block>
        </>
      )}
    </>
  )
}
