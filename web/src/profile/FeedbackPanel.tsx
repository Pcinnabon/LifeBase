import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ErrorCode, FeedbackKind, useSendFeedback } from '@/api/generated'
import { ApiError } from '@/api/http'
import { useCurrentUser } from '@/auth/session'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { LeaveGuard } from '@/components/LeaveGuard'
import { NoteField } from '@/components/NoteField'
import { PhotoPicker, type PickedPhoto } from '@/components/PhotoPicker'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { describeDevice } from '@/lib/device'
import { shrinkPhoto } from '@/lib/photo'
import { useOnline } from '@/pwa/online'
import {
  clearFeedbackDraft,
  loadFeedbackDraft,
  saveFeedbackDraft,
} from './feedbackDraft'
import { FEEDBACK_MAX_LENGTH, FEEDBACK_MAX_PHOTOS } from './limits'
import type { PanelProps } from './panel'

interface Photo extends PickedPhoto {
  file: Blob
}

/** A message to the people who run this server: a problem or an idea, with photos. */
export function FeedbackPanel({ heading }: PanelProps) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const online = useOnline()
  const navigate = useNavigate()
  const send = useSendFeedback()
  const { id: userId } = useCurrentUser()
  const [draft] = useState(() => loadFeedbackDraft(userId))
  const [kind, setKind] = useState<FeedbackKind>(
    draft?.kind ?? FeedbackKind.problem,
  )
  const [text, setText] = useState(draft?.text ?? '')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [problem, setProblem] = useState('')
  const [reading, setReading] = useState(false)
  const [done, setDone] = useState(false)
  const lastId = useRef(0)
  // Thumbnails live in memory until they are given back.
  const urls = useRef(new Set<string>())
  useEffect(() => {
    const open = urls.current
    return () => {
      for (const url of open) URL.revokeObjectURL(url)
      open.clear()
    }
  }, [])
  // The guard has to see that nothing is unsent before the page is left.
  useEffect(() => {
    if (done) void navigate('/profile', { replace: true })
  }, [done, navigate])

  const written = text.trim() !== ''
  const canSend = online && written && !reading
  const enough =
    send.error instanceof ApiError && send.error.code === ErrorCode.rate_limited
  // Nothing more can be sent today: from then on the words are kept on the device, and
  // the page is left without a question.
  const [kept, setKept] = useState(draft !== null)
  if (enough && !kept) setKept(true)
  useEffect(() => {
    if (!kept) return
    if (written && !done) saveFeedbackDraft(userId, { kind, text })
    else clearFeedbackDraft()
  }, [kept, written, done, userId, kind, text])
  const changed = !done && !kept && (written || photos.length > 0)

  async function submit() {
    await send.mutateAsync({
      data: {
        kind,
        text,
        app_version: APP_VERSION,
        device: await describeDevice(),
        photos: photos.map(({ file }) => file),
      },
    })
    showToast({ text: s('feedback.sent') })
  }
  async function add(files: File[]) {
    const room = FEEDBACK_MAX_PHOTOS - photos.length
    setProblem(
      files.length > room
        ? s('feedback.photoLimit', { max: FEEDBACK_MAX_PHOTOS })
        : '',
    )
    setReading(true)
    // One after another: several camera photos at once are a lot of memory for a phone.
    for (const chosen of files.slice(0, room)) {
      try {
        const file = await shrinkPhoto(chosen)
        const url = URL.createObjectURL(file)
        urls.current.add(url)
        const id = ++lastId.current
        setPhotos((current) => [...current, { id, url, file }])
      } catch {
        setProblem(t('errors.unsupported_image'))
      }
    }
    setReading(false)
  }
  function remove(id: number) {
    const photo = photos.find((one) => one.id === id)
    if (!photo) return
    URL.revokeObjectURL(photo.url)
    urls.current.delete(photo.url)
    setPhotos((current) => current.filter((one) => one.id !== id))
    setProblem('')
  }
  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSend || send.isPending) return
    setProblem('')
    void submit().then(
      () => setDone(true),
      // The page shows what went wrong.
      () => undefined,
    )
  }

  return (
    <Block heading={heading}>
      <LeaveGuard
        changed={changed}
        title={s('feedback.leaveTitle')}
        text={s('feedback.leaveText')}
        save={s('feedback.send')}
        discard={s('feedback.leaveDiscard')}
        canSave={canSend}
        onSave={submit}
      />
      <form className="grid gap-3.5" onSubmit={onSubmit}>
        <Choices
          label={s('feedback.kind')}
          value={kind}
          disabled={send.isPending}
          onChange={setKind}
          options={[
            { value: FeedbackKind.problem, label: s('feedback.problem') },
            { value: FeedbackKind.idea, label: s('feedback.idea') },
          ]}
        />
        <NoteField
          label={s(`feedback.${kind}Label`)}
          hint={s(`feedback.${kind}Hint`)}
          className="min-h-36 pt-7 pb-3"
          maxLength={FEEDBACK_MAX_LENGTH}
          readOnly={send.isPending}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <PhotoPicker
          photos={photos}
          max={FEEDBACK_MAX_PHOTOS}
          addLabel={s('feedback.addPhoto')}
          removeLabel={(number) => s('feedback.removePhoto', { number })}
          reading={reading}
          disabled={send.isPending}
          onAdd={(files) => void add(files)}
          onRemove={remove}
        />
        {problem ? <Wrong text={problem} /> : null}
        <p className="text-sm/5 text-muted-foreground">{s('feedback.also')}</p>
        {send.error ? (
          <Wrong text={s(enough ? 'feedback.limit' : 'feedback.failed')} />
        ) : null}
        <Button
          type="submit"
          className="md:min-w-44 md:justify-self-start"
          disabled={!canSend}
          pending={send.isPending}
        >
          {s('feedback.send')}
        </Button>
      </form>
    </Block>
  )
}

function Wrong({ text }: { text: string }) {
  return (
    <p role="alert" className="text-sm/5 text-destructive">
      {text}
    </p>
  )
}
