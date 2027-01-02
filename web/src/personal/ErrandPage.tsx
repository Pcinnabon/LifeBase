import {
  LayoutTemplate,
  Pencil,
  Plus,
  SkipForward,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'
import {
  useCreateErrandTemplate,
  useDeclineErrand,
  useDeleteErrand,
  useGetErrand,
  useListErrandTemplates,
  useReopenErrand,
  useTickErrandStep,
  useUpdateErrand,
  useUpdateErrandTemplate,
  type ErrandDetails,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { hideToastAbout, showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/i18n/errors'
import { openedFrom, openerOf, useLeaveTo } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { UserAvatar } from '@/profile/UserAvatar'
import { useOnline } from '@/pwa/online'
import { dayMonthText, sentence, todayIn } from '@/workouts/format'
import { editAddress, HOME } from './addresses'
import {
  contentOf,
  draftOf,
  MAX_STEPS,
  newStep,
  updateOf,
  type Draft,
  type DraftChange,
} from './draft'
import { ErrandRows } from './ErrandRows'
import { Answer } from './GivenPage'
import { LabelView, NEW_LABEL } from './LabelView'
import { MoreMenu } from './MoreMenu'
import { REPEAT, RepeatView } from './RepeatView'
import { InnerPage } from './SectionPage'
import { STEP_MAX } from './StepsEditor'
import { useFinish } from './useFinish'
import { useRefreshErrands } from './useRefreshErrands'
import { useSheet } from './useSheet'
import { useView } from './useView'
import { dayIn, whenText } from './words'

/** One errand: a big tick, its checklist, and everything about it to look at and change. */
export function ErrandPage() {
  const { t } = useTranslation('personal')
  const { errandId = '' } = useParams()
  const location = useLocation()
  const errand = useGetErrand(errandId)
  if (errand.data) return <Errand key={errandId} errand={errand.data} />
  return (
    <InnerPage title={t('errand.title')} back={openerOf(location, HOME)}>
      {errand.isError ? (
        <LoadFailed
          error={errand.error}
          onRetry={() => void errand.refetch()}
        />
      ) : (
        <PageLoading shape="cards" />
      )}
    </InnerPage>
  )
}

function Errand({ errand }: { errand: ErrandDetails }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const location = useLocation()
  const today = todayIn(useCurrentUser().timezone)
  const refresh = useRefreshErrands()
  const leave = useLeaveTo()
  const view = useView()
  const sheet = useSheet()
  const [back] = useState(() => openerOf(location, HOME))
  const update = useUpdateErrand({ mutation: { onSuccess: refresh } })
  // What was just chosen shows at once; the answer of the server confirms it.
  const [chosen, setChosen] = useState<Partial<Draft> | null>(null)
  const saved = draftOf(errand)
  const draft = chosen && update.isPending ? { ...saved, ...chosen } : saved
  const open = errand.status === 'open'
  const editable = errand.can_edit && online
  const change = async ({ forSeries, ...next }: DraftChange) => {
    setChosen(next)
    await update.mutateAsync({
      errandId: errand.id,
      data: {
        ...updateOf(saved, { ...saved, ...next }),
        // Another day is only for this time; the rest is for the next ones too, and about
        // the hours the member is asked.
        for_series: !!errand.repeat && (forSeries ?? !('date' in next)),
      },
    })
  }
  const quietly = (next: DraftChange) =>
    void change(next).catch(() => undefined)
  if (editable && view.view === REPEAT) {
    return (
      <RepeatView
        repeat={saved.repeat}
        day={saved.date || today}
        back={view.base}
        pending={update.isPending}
        onSave={(repeat) =>
          void change({ repeat }).then(view.close, view.close)
        }
      />
    )
  }
  if (editable && view.view === NEW_LABEL) {
    return (
      <LabelView
        onSaved={(label) =>
          quietly({ labelIds: [...draft.labelIds, label.id] })
        }
      />
    )
  }
  const asked = open && errand.owner !== null && !errand.accepted
  return (
    <InnerPage
      title={s('errand.title')}
      back={back}
      tools={<ErrandMenu errand={errand} back={back} />}
    >
      {update.error ? (
        <Block>
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, update.error)}
          </p>
        </Block>
      ) : null}
      <Block>
        <Head errand={errand} today={today} back={back} />
        {asked ? (
          <Answer errandId={errand.id} onDeclined={() => leave(back)} />
        ) : null}
      </Block>
      <Steps
        errand={errand}
        editable={editable}
        onAdd={(text) => change({ steps: [...saved.steps, newStep(text)] })}
      />
      <ErrandRows
        draft={draft}
        today={today}
        sheet={sheet}
        view={view}
        once={errand.repeat !== null}
        person={errand.person}
        // Labels and friends are the owner's own.
        only={
          errand.owner ? (['when', 'repeat', 'importance'] as const) : undefined
        }
        onChange={editable ? quietly : undefined}
      >
        <Note errand={errand} editable={editable} />
      </ErrandRows>
    </InnerPage>
  )
}

/** Its hours have passed: nobody has done it, and there is no mark to take back. */
const isOver = ({ busy, status }: ErrandDetails) => busy && status === 'done'

/** The tick, the name, the day, and who else is concerned. */
function Head({
  errand,
  today,
  back,
}: {
  errand: ErrandDetails
  today: string
  back: string
}) {
  const { t, i18n } = useTranslation('personal')
  const { language } = i18n
  const { timezone } = useCurrentUser()
  const online = useOnline()
  const leave = useLeaveTo()
  // The errand stays among the done ones; the page it was opened from has the next one.
  const { finish, dialog, pendingId } = useFinish({
    onClosed: () => leave(back),
  })
  const { owner, person, status, declined_by: declined, closed_by: by } = errand
  const open = status === 'open'
  const lines = [
    owner ? t('errand.from', { name: owner.display_name }) : null,
    open && person && !owner
      ? t(errand.accepted ? 'errand.accepted' : 'errand.waiting', {
          name: person.display_name,
        })
      : null,
    open && declined
      ? t('errand.declined', { name: declined.display_name })
      : null,
    errand.closed_at && !isOver(errand)
      ? t(
          by && status === 'done'
            ? 'errand.doneBy'
            : `errand.${open ? 'done' : status}`,
          {
            name: by?.display_name,
            day: dayMonthText(dayIn(errand.closed_at, timezone), language),
          },
        )
      : null,
  ].filter(Boolean)
  return (
    <div className="flex items-start gap-4">
      {errand.busy ? null : errand.can_close || !open ? (
        <Checkbox
          aria-label={t('errand.finish')}
          className="mt-0.5 size-8 rounded-lg"
          checked={status === 'done' || pendingId === errand.id}
          disabled={!online || !open || pendingId === errand.id}
          onCheckedChange={() => finish(errand)}
        />
      ) : person ? (
        <UserAvatar user={person} className="size-8 text-sm" />
      ) : null}
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-lg/6 font-bold wrap-anywhere">
          {errand.title}
        </h2>
        <p
          className={cn(
            'mt-0.5 text-sm/5',
            errand.late
              ? 'font-semibold text-destructive'
              : 'text-muted-foreground',
          )}
        >
          {sentence(whenText(errand, today, language, t, true), language)}
        </p>
        {lines.map((line) => (
          <p key={line} className="text-sm/5 text-muted-foreground">
            {line}
          </p>
        ))}
      </div>
      {dialog}
    </div>
  )
}

/** The checklist right under the name; its last line adds one more. */
function Steps({
  errand,
  editable,
  onAdd,
}: {
  errand: ErrandDetails
  editable: boolean
  onAdd: (text: string) => Promise<void>
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const refresh = useRefreshErrands()
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const tick = useTickErrandStep({ mutation: { onSuccess: refresh } })
  const sent = tick.isPending ? tick.variables : null
  const canAdd = editable && errand.steps.length < MAX_STEPS
  if (errand.steps.length === 0 && !canAdd) return null
  const add = async () => {
    const line = text.trim()
    if (!line || saving) return
    setSaving(true)
    try {
      await onAdd(line)
      setText('')
    } catch {
      // The page says why; the line stays in the field.
    } finally {
      setSaving(false)
    }
  }
  return (
    <Block rows>
      {tick.error ? (
        <p role="alert" className="py-2 text-sm text-destructive">
          {errorMessage(t, tick.error)}
        </p>
      ) : null}
      {errand.steps.map((step) => {
        // The tap shows at once, the answer confirms it.
        const done = sent?.stepId === step.id ? sent.data.done : step.done
        return (
          <label
            key={step.id}
            className="flex min-h-13 cursor-pointer items-center gap-4 py-2"
          >
            <Checkbox
              checked={done}
              disabled={!online || errand.status !== 'open'}
              onCheckedChange={(value) =>
                tick.mutate({
                  errandId: errand.id,
                  stepId: step.id,
                  data: { done: value === true },
                })
              }
            />
            <span
              className={cn(
                'min-w-0 font-medium wrap-anywhere',
                done && 'text-muted-foreground line-through',
              )}
            >
              {step.text}
            </span>
          </label>
        )
      })}
      {canAdd && adding ? (
        <form
          noValidate
          className="flex min-h-15 items-center gap-2 py-1.5"
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <Input
            autoFocus
            aria-label={s('steps.new')}
            placeholder={s('steps.new')}
            value={text}
            maxLength={STEP_MAX}
            autoComplete="off"
            onChange={({ target }) => setText(target.value)}
            onKeyDown={({ key }) => {
              if (key === 'Escape') setAdding(false)
            }}
          />
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            aria-label={s('steps.add')}
            disabled={!text.trim()}
            pending={saving}
          >
            <Plus />
          </Button>
        </form>
      ) : canAdd ? (
        <RowButton
          plain
          icon={Plus}
          end={null}
          // Its words stand under those of the lines, its sign under their ticks.
          className={cn(errand.steps.length > 0 && 'gap-5.5 pl-0.5')}
          title={s(errand.steps.length > 0 ? 'steps.one' : 'steps.title')}
          onClick={() => setAdding(true)}
        />
      ) : null}
    </Block>
  )
}

/** The last row: a tap leads to where it is written. */
function Note({
  errand,
  editable,
}: {
  errand: ErrandDetails
  editable: boolean
}) {
  const { t } = useTranslation('personal')
  const location = useLocation()
  const navigate = useNavigate()
  if (!errand.notes && !editable) return null
  const text = errand.notes ? (
    <span className="wrap-anywhere whitespace-pre-line">{errand.notes}</span>
  ) : null
  return editable ? (
    <RowButton
      plain
      title={t('fields.notes')}
      detail={text}
      value={text ? null : t('fields.noNotes')}
      onClick={() =>
        void navigate(editAddress(errand.id), {
          state: openedFrom(location),
        })
      }
    />
  ) : (
    <p className="py-4 wrap-anywhere">{text}</p>
  )
}

/** What is done rarely: the words, a template of it, skipping, giving back, deleting. */
function ErrandMenu({ errand, back }: { errand: ErrandDetails; back: string }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const location = useLocation()
  const navigate = useNavigate()
  const refresh = useRefreshErrands()
  const leave = useLeaveTo()
  const [deleting, setDeleting] = useState(false)
  const { skip } = useFinish({ onClosed: () => leave(back) })
  const failed = (error: unknown) =>
    showToast({
      text: errorMessage(t, error),
      section: 'personal',
      failed: true,
    })
  const reopen = useReopenErrand({
    mutation: {
      onMutate: ({ errandId }) => hideToastAbout(errandId),
      onSuccess: refresh,
      onError: failed,
    },
  })
  const gone = {
    onSuccess: () => {
      leave(back)
      return refresh()
    },
  }
  // It goes back to its owner and out of the member's sight.
  const decline = useDeclineErrand({ mutation: { ...gone, onError: failed } })
  const remove = useDeleteErrand({ mutation: gone })
  const keep = useKeepTemplate(errand, failed)
  if (!online) return null
  const errandId = errand.id
  const { status } = errand
  const open = status === 'open'
  const given = errand.owner !== null
  // What was given is taken back by whoever has done it.
  const reopens =
    (status === 'done' || status === 'skipped') &&
    (!errand.person || given) &&
    !isOver(errand)
  return (
    <>
      <MoreMenu
        label={s('errand.menu')}
        title={errand.title}
        actions={[
          errand.can_edit && {
            icon: Pencil,
            title: s('errand.edit'),
            onSelect: () =>
              void navigate(editAddress(errandId), {
                state: openedFrom(location),
              }),
          },
          reopens && {
            icon: Undo2,
            title: s('errand.reopen'),
            onSelect: () => reopen.mutate({ errandId }),
          },
          !given && {
            icon: LayoutTemplate,
            title: s('templates.keep'),
            onSelect: keep,
          },
          errand.can_close &&
            errand.repeat && {
              icon: SkipForward,
              title: s('errand.skip'),
              onSelect: () => skip(errand),
            },
          open &&
            given &&
            errand.accepted && {
              icon: Undo2,
              title: s('errand.giveBack'),
              onSelect: () => decline.mutate({ errandId }),
            },
          !given && {
            icon: Trash2,
            title: s('errand.delete'),
            onSelect: () => setDeleting(true),
          },
        ].filter((action) => !!action)}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={s('errand.deleteTitle')}
        text={s(
          open && errand.repeat ? 'errand.deleteSeries' : 'errand.deleteText',
        )}
        confirm={s('errand.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ errandId })}
      />
    </>
  )
}

/** Keeps the errand as a template; one of the same name is replaced. */
function useKeepTemplate(
  errand: ErrandDetails,
  onError: (error: unknown) => void,
): () => void {
  const { t } = useTranslation('personal')
  const refresh = useRefreshErrands()
  const templates = useListErrandTemplates({ limit: 100 })
  const mutation = {
    onError,
    onSuccess: () => {
      showToast({ text: t('templates.kept'), section: 'personal' })
      return refresh()
    },
  }
  const create = useCreateErrandTemplate({ mutation })
  const update = useUpdateErrandTemplate({ mutation })
  return () => {
    const data = { name: errand.title, content: contentOf(draftOf(errand)) }
    const same = templates.data?.items.find(({ name }) => name === data.name)
    if (same) update.mutate({ templateId: same.id, data })
    else create.mutate({ data })
  }
}
