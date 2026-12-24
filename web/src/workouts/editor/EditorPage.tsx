import { CircleAlert, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'
import { useGetProgram, useUpdateProgram } from '@/api/generated'
import { Block } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadFailed } from '@/components/LoadFailed'
import { NoteField } from '@/components/NoteField'
import { PageLoading } from '@/components/PageLoading'
import { SortableList } from '@/components/SortableList'
import { moved } from '@/components/sortable'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { BarSave } from '@/layout/BarSave'
import { BarStrip } from '@/layout/BarStrip'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom, openerOf, useLeaveTo } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { cn } from '@/lib/utils'
import { programAddress, PROGRAMS } from '../addresses'
import { useRefreshWorkouts } from '../cache'
import {
  DESCRIPTION_LENGTH,
  MAX_TOTAL,
  MAX_WORKOUTS,
  NAME_LENGTH,
  SHORT_NAME_LENGTH,
} from '../limits'
import { handoverOf } from '../programs/handover'
import { NewScheduleSheet } from '../programs/NewScheduleSheet'
import { workoutText } from '../programs/words'
import {
  documentOf,
  draftOf,
  emptyDraft,
  emptyWorkout,
  type ProgramDraft,
  type WorkoutDraft,
} from './draft'
import { isTotalValid, problemOf } from './problems'
import type { OpenPart } from './VariantEditor'
import { WorkoutEditor } from './WorkoutEditor'

/** An activity from scratch, from a sample, or from a file that needs corrections. */
export function NewEditorPage() {
  const { t } = useTranslation('workouts')
  const { document, check, programId } = handoverOf(useLocation().state)
  const source = document ?? check?.document ?? check?.data
  const [first] = useState(() => {
    const draft = source ? draftOf(source) : emptyDraft()
    return draft.workouts.length > 0
      ? draft
      : { ...draft, workouts: emptyDraft().workouts }
  })
  return (
    <Editor
      title={t(programId ? 'document.newVersion' : 'editor.newTitle')}
      first={first}
      ready={!!source}
      checked={!!check?.problem}
      programId={programId}
      startsOver={!!programId}
      back={programId ? programAddress(programId) : PROGRAMS}
    />
  )
}

/** Changing a program that is in use. */
export function EditorPage() {
  const { t } = useTranslation('workouts')
  const { programId = '' } = useParams()
  const close = useCloseTarget()
  const program = useGetProgram(programId)
  // The program as it was when the page opened: a refetch does not touch the draft.
  const [first, setFirst] = useState<ProgramDraft | null>(null)
  const back = programAddress(programId)
  if (program.data && !first) setFirst(draftOf(program.data.document))
  if (first) {
    return (
      <Editor
        title={t('editor.title')}
        first={first}
        programId={programId}
        back={back}
      />
    )
  }
  return (
    <Page
      title={t('editor.title')}
      section="workouts"
      back={back}
      close={close}
    >
      {program.isError ? (
        <LoadFailed
          error={program.error}
          onRetry={() => void program.refetch()}
        />
      ) : (
        <PageLoading shape="cards" />
      )}
    </Page>
  )
}

/** Everything the member could change, as one text to compare. */
function snapshot(draft: ProgramDraft): string {
  return JSON.stringify([documentOf(draft), draft.total.trim()])
}

function Editor({
  title,
  first,
  ready = false,
  checked = false,
  programId,
  startsOver = false,
  back,
}: {
  title: string
  first: ProgramDraft
  /** It can be saved as it is: it was not made here. */
  ready?: boolean
  /** It has mistakes: the first of them is named at once. */
  checked?: boolean
  /** The program to change; without it the page makes a new one. */
  programId?: string
  /** The count of workouts begins again: a new version from an assistant. */
  startsOver?: boolean
  back: string
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const location = useLocation()
  const navigate = useNavigate()
  const close = useCloseTarget()
  const leave = useLeaveTo()
  const refresh = useRefreshWorkouts()
  const [params] = useSearchParams()
  const [draft, setDraft] = useState(first)
  const [open, setOpen] = useState<OpenPart | null>(null)
  const [tried, setTried] = useState(checked)
  const [scheduling, setScheduling] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const update = useUpdateProgram({
    mutation: { onSuccess: () => refresh() },
  })

  const several = draft.workouts.length > 1
  const place = Number(params.get('workout') ?? 0) - 1
  const workout = several ? draft.workouts[place] : undefined
  const problem = problemOf(s, draft)
  const changed = snapshot(draft) !== snapshot(first)
  const set = (changes: Partial<ProgramDraft>) =>
    setDraft((current) => ({ ...current, ...changes }))
  const setWorkout = (next: WorkoutDraft) =>
    setDraft((current) => ({
      ...current,
      workouts: current.workouts.map((item) =>
        item.key === next.key ? next : item,
      ),
    }))

  /** Rejects when nothing was saved yet: the page stays and says why. */
  async function store(): Promise<void> {
    setTried(true)
    if (problem) throw new Error('invalid')
    if (!programId) {
      setScheduling(true)
      throw new Error('its days are not chosen yet')
    }
    await update.mutateAsync({
      programId,
      data: {
        document: documentOf(draft),
        ...(startsOver ? { starts_over: true } : {}),
      },
    })
  }
  const save = () =>
    void store().then(
      () => setSaved(programId ?? null),
      () => undefined,
    )

  // The guard is gone together with the form, so nothing asks about saved changes.
  if (saved) return <Navigate to={programAddress(saved)} replace />

  const openWorkout = (index: number) =>
    void navigate(
      { search: `?workout=${index + 1}` },
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an object or nothing
      { state: { ...(location.state as object), ...openedFrom(location) } },
    )
  const failed = update.error
    ? errorMessage(t, update.error)
    : tried
      ? problem
      : null
  return (
    <Page
      title={workout ? workout.name || s('editor.newWorkout') : title}
      section="workouts"
      back={workout ? location.pathname : openerOf(location, back)}
      close={close}
      className={cn(
        !workout && draft.workouts.length > 1 && 'max-w-260 md:px-8',
      )}
      strip={
        failed ? (
          <BarStrip
            icon={CircleAlert}
            title={s('editor.notSaved')}
            text={failed}
          />
        ) : null
      }
      tools={
        <BarSave
          changed={changed || ready}
          pending={update.isPending}
          onSave={save}
        />
      }
    >
      {workout ? (
        <WorkoutPart
          key={workout.key}
          workout={workout}
          open={open}
          onOpen={setOpen}
          onChange={setWorkout}
          onDelete={() => {
            leave(location.pathname)
            set({
              workouts: draft.workouts.filter(({ key }) => key !== workout.key),
            })
          }}
        />
      ) : (
        <ProgramPart
          draft={draft}
          used={!!programId}
          open={open}
          onOpen={setOpen}
          onChange={set}
          onWorkout={setWorkout}
          onOpenWorkout={openWorkout}
        />
      )}
      {scheduling ? (
        <NewScheduleSheet
          document={documentOf(draft)}
          onCreated={({ id }) => setSaved(id)}
          onClose={() => setScheduling(false)}
        />
      ) : null}
      {/* The router asks one guard at a time: an open sheet has its own. */}
      {open ? null : (
        <LeaveGuard
          changed={changed}
          text={
            programId
              ? s('editor.unsaved', { name: first.name })
              : s('editor.unsavedNew')
          }
          canSave={!problem}
          onSave={store}
        />
      )}
    </Page>
  )
}

/** The program itself: its name, length and workouts. */
function ProgramPart({
  draft,
  used,
  open,
  onOpen,
  onChange,
  onWorkout,
  onOpenWorkout,
}: {
  draft: ProgramDraft
  used: boolean
  open: OpenPart | null
  onOpen: (part: OpenPart | null) => void
  onChange: (changes: Partial<ProgramDraft>) => void
  onWorkout: (workout: WorkoutDraft) => void
  onOpenWorkout: (index: number) => void
}) {
  const { t } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const { workouts } = draft
  const several = workouts.length > 1
  const [only] = workouts
  // A routine has one name; it is asked for twice only where a file has two.
  const [named] = useState(only.name !== '' && only.name !== draft.name)
  // Most activities need no description: the field appears where it is of use.
  const [described] = useState(draft.description !== '')
  const total = isTotalValid(draft.total)
  const logged = used ? (
    <p className="text-sm/5 text-muted-foreground">{t('editor.logged')}</p>
  ) : null

  const add = () => {
    const own = (index: number) =>
      t('editor.workoutName', { number: index + 1 })
    const [first, ...rest] = workouts
    const kept =
      !several && (first.name === '' || first.name === draft.name)
        ? { ...first, name: own(0) }
        : first
    onChange({
      workouts: [kept, ...rest, emptyWorkout(own(workouts.length))],
    })
    onOpenWorkout(workouts.length)
  }
  return (
    <div className={several ? 'split' : 'contents'}>
      <Block className="gap-6">
        <Field
          label={t('editor.name')}
          value={draft.name}
          maxLength={NAME_LENGTH}
          autoComplete="off"
          onChange={({ target }) => onChange({ name: target.value })}
        />
        {described || several ? (
          <NoteField
            label={t('editor.description')}
            value={draft.description}
            maxLength={DESCRIPTION_LENGTH}
            onChange={({ target }) => onChange({ description: target.value })}
          />
        ) : null}
        <Field
          inputMode="numeric"
          label={t('editor.total')}
          value={draft.total}
          placeholder={t('editor.noEnd')}
          hint={t('editor.totalHint')}
          error={total ? undefined : t('editor.totalWrong', { max: MAX_TOTAL })}
          autoComplete="off"
          onChange={({ target }) => onChange({ total: target.value })}
        />
      </Block>
      {several ? (
        <Block title={t('document.inTurn')}>
          <SortableList
            items={workouts}
            itemKey={({ key }) => key}
            name={({ name }) => name}
            onMove={(from, to) =>
              onChange({ workouts: moved(workouts, from, to) })
            }
          >
            {(workout) => {
              const index = workouts.indexOf(workout)
              return (
                <button
                  type="button"
                  onClick={() => onOpenWorkout(index)}
                  className="min-h-11 w-full text-left text-base/5.5 font-semibold break-words"
                >
                  {workout.name || t('editor.newWorkout')}
                  <small className="mt-0.5 block text-sm/5 font-normal text-muted-foreground">
                    {workoutText(t, day, documentOf(draft).workouts[index])}
                  </small>
                </button>
              )
            }}
          </SortableList>
          {workouts.length < MAX_WORKOUTS ? (
            <Button
              type="button"
              variant="secondary"
              className="lg:justify-self-start"
              onClick={add}
            >
              <Plus />
              {t('editor.addWorkout')}
            </Button>
          ) : null}
          {logged}
        </Block>
      ) : (
        <>
          {named ? (
            <Block>
              <WorkoutName workout={only} onChange={onWorkout} />
            </Block>
          ) : null}
          <WorkoutEditor
            key={only.key}
            workout={only}
            open={open}
            onOpen={onOpen}
            onChange={onWorkout}
          />
          <Block className="gap-3">
            <p className="text-muted-foreground">{t('editor.anotherText')}</p>
            <Button
              type="button"
              variant="secondary"
              className="lg:justify-self-start"
              onClick={add}
            >
              <Plus />
              {t('editor.another')}
            </Button>
            {logged}
          </Block>
        </>
      )}
    </div>
  )
}

function WorkoutName({
  workout,
  onChange,
}: {
  workout: WorkoutDraft
  onChange: (workout: WorkoutDraft) => void
}) {
  const { t } = useTranslation('workouts')
  return (
    <Field
      label={t('editor.nameOfWorkout')}
      value={workout.name}
      maxLength={SHORT_NAME_LENGTH}
      autoComplete="off"
      onChange={({ target }) => onChange({ ...workout, name: target.value })}
    />
  )
}

/** One of several workouts: a page of the editor, saved together with the program. */
function WorkoutPart({
  workout,
  open,
  onOpen,
  onChange,
  onDelete,
}: {
  workout: WorkoutDraft
  open: OpenPart | null
  onOpen: (part: OpenPart | null) => void
  onChange: (workout: WorkoutDraft) => void
  onDelete: () => void
}) {
  const { t } = useTranslation('workouts')
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <Block>
        <WorkoutName workout={workout} onChange={onChange} />
      </Block>
      <WorkoutEditor
        workout={workout}
        open={open}
        onOpen={onOpen}
        onChange={onChange}
      >
        <Button
          type="button"
          variant="destructive"
          onClick={() => setDeleting(true)}
        >
          {t('editor.deleteWorkout')}
        </Button>
      </WorkoutEditor>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('editor.deleteWorkoutTitle', { name: workout.name })}
        text={t('editor.deleteWorkoutText')}
        confirm={t('editor.delete')}
        pending={false}
        error={null}
        onConfirm={onDelete}
      />
    </>
  )
}
