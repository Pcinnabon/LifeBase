import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import {
  useGetProgram,
  useReplaceProgramDefinition,
  type PracticeDefinition,
  type ProgramDefinition,
  type ProgramResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { useCurrentUser } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import { PageLoading } from '@/components/PageLoading'
import { BackToSection } from './BackToSection'
import { useRefreshWorkouts } from './cache'
import {
  definitionFromDraft,
  draftFromDefinition,
  issuesFromDetails,
  placeMoved,
  planPlace,
  type Issue,
  type ProgramDraft,
} from './editor/draft'
import { DraftOffer } from './editor/DraftOffer'
import { PracticeDocumentEditor } from './editor/PracticeDocumentEditor'
import {
  practiceDraftFrom,
  practiceFromDraft,
  type PracticeDocumentDraft,
} from './editor/practiceDraft'
import { ProgramEditor } from './editor/ProgramEditor'
import { SaveEditDialog, type PlanChange } from './editor/SaveEditDialog'
import {
  clearDraft,
  draftKey,
  loadDraft,
  saveDraft,
  type StoredDraft,
} from './editor/storage'
import { isProgramDefinition } from './kinds'

/**
 * Editing a running program or practice in place. Logged workouts keep what was
 * planned for them; the coming ones follow the new document. Unsaved changes to a
 * program stay as a draft in the browser.
 */
export function EditProgramPage() {
  const { t } = useTranslation()
  const { programId = '' } = useParams()
  const query = useGetProgram(programId)

  if (query.isPending) {
    return <PageLoading />
  }
  if (query.isError || query.data.status !== 'active') {
    return (
      <div className="space-y-3">
        <BackToSection />
        <p role="alert" className="text-destructive">
          {query.isError
            ? errorMessage(t, query.error)
            : t('errors.program_archived')}
        </p>
      </div>
    )
  }
  const { definition } = query.data
  return isProgramDefinition(definition) ? (
    <EditProgram program={query.data} definition={definition} />
  ) : (
    <EditPractice program={query.data} definition={definition} />
  )
}

/** Saving: the request, its problems back to the fields, then the program's page. */
function useSave(program: ProgramResponse, onSaved: () => void) {
  const navigate = useNavigate()
  const refresh = useRefreshWorkouts()
  return useReplaceProgramDefinition({
    mutation: {
      onSuccess: () => {
        onSaved()
        void refresh()
        void navigate(`/workouts/programs/${program.id}`)
      },
    },
  })
}

/** The API's own problems with the document, if it turned it down. */
function rejectedIssues(error: unknown): Issue[] | null {
  return error instanceof ApiError && error.code === 'validation_error'
    ? issuesFromDetails(error.details)
    : null
}

function EditProgram({
  program,
  definition,
}: {
  program: ProgramResponse
  definition: ProgramDefinition
}) {
  const user = useCurrentUser()
  const key = draftKey(user.id, program.id)
  const [offer, setOffer] = useState<StoredDraft | null>(() => loadDraft(key))
  const [draft, setDraft] = useState<ProgramDraft>(() =>
    draftFromDefinition(definition),
  )
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const [confirm, setConfirm] = useState<{
    definition: ProgramDefinition
    change: PlanChange | null
  } | null>(null)
  const save = useSave(program, () => clearDraft(key))
  const serverIssues = rejectedIssues(save.error)
  const shown = [...(issues ?? []), ...(serverIssues ?? [])]

  const change = (next: ProgramDraft) => {
    setDraft(next)
    saveDraft(key, next)
    save.reset()
    if (issues !== null) {
      setIssues(definitionFromDraft(next).issues)
    }
  }

  const submit = () => {
    const result = definitionFromDraft(draft)
    if (result.definition === null) {
      setIssues(result.issues)
      window.scrollTo({ top: 0 })
      return
    }
    const sequence = program.position?.sequence ?? 0
    const before = planPlace(definition, sequence)
    const after = planPlace(result.definition, sequence)
    const moved = placeMoved(before, after) ? { before, after } : null
    if (
      moved === null &&
      result.definition.workouts_per_week === definition.workouts_per_week
    ) {
      save.mutate({
        programId: program.id,
        data: { definition: result.definition },
      })
      return
    }
    setConfirm({ definition: result.definition, change: moved })
  }

  return (
    <EditFrame
      program={program}
      name={definition.name}
      wide
      problems={shown.length}
      error={serverIssues ? null : save.error}
      pending={save.isPending}
      saveDisabled={offer !== null}
      onSave={submit}
    >
      {offer ? (
        <DraftOffer
          stored={offer}
          onContinue={() => {
            setDraft(offer.draft)
            setOffer(null)
          }}
          onDiscard={() => {
            clearDraft(key)
            setOffer(null)
          }}
        />
      ) : (
        <ProgramEditor draft={draft} onChange={change} issues={shown} />
      )}
      {confirm ? (
        <SaveEditDialog
          change={confirm.change}
          workoutsPerWeek={
            confirm.definition.workouts_per_week ===
            definition.workouts_per_week
              ? null
              : confirm.definition.workouts_per_week
          }
          weekdays={program.weekdays}
          pending={save.isPending}
          error={save.error}
          onCancel={() => setConfirm(null)}
          onSave={(weekdays) =>
            save.mutate(
              {
                programId: program.id,
                data: { definition: confirm.definition, weekdays },
              },
              { onError: () => setConfirm(null) },
            )
          }
        />
      ) : null}
    </EditFrame>
  )
}

function EditPractice({
  program,
  definition,
}: {
  program: ProgramResponse
  definition: PracticeDefinition
}) {
  const [draft, setDraft] = useState<PracticeDocumentDraft>(() =>
    practiceDraftFrom(definition),
  )
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const save = useSave(program, () => undefined)
  const serverIssues = rejectedIssues(save.error)
  const shown = [...(issues ?? []), ...(serverIssues ?? [])]

  return (
    <EditFrame
      program={program}
      name={definition.name}
      problems={shown.length}
      error={serverIssues ? null : save.error}
      pending={save.isPending}
      saveDisabled={false}
      onSave={() => {
        const result = practiceFromDraft(draft)
        if (result.definition === null) {
          setIssues(result.issues)
          window.scrollTo({ top: 0 })
          return
        }
        save.mutate({
          programId: program.id,
          data: { definition: result.definition },
        })
      }}
    >
      <PracticeDocumentEditor
        draft={draft}
        issues={shown}
        onChange={(next) => {
          setDraft(next)
          save.reset()
          if (issues !== null) {
            setIssues(practiceFromDraft(next).issues)
          }
        }}
      />
    </EditFrame>
  )
}

/** The page around an editor: the way back, the title, problems and Save. */
function EditFrame({
  program,
  name,
  wide,
  problems,
  error,
  pending,
  saveDisabled,
  onSave,
  children,
}: {
  program: ProgramResponse
  name: string
  wide?: boolean
  problems: number
  error: unknown
  pending: boolean
  saveDisabled: boolean
  onSave: () => void
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  const back = `/workouts/programs/${program.id}`
  return (
    <div className={cn('mx-auto space-y-6', wide ? 'max-w-5xl' : 'max-w-2xl')}>
      <div className="space-y-1">
        <Link
          to={back}
          className="text-sm text-muted-foreground hover:underline"
        >
          {t('workouts.editor.backToProgram', { name })}
        </Link>
        <h1 className="text-2xl font-semibold">
          {program.kind === 'practice'
            ? t('workouts.editor.editPractice')
            : t('workouts.editor.editProgram')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t('workouts.editor.editText')}
        </p>
      </div>
      {problems > 0 ? (
        <p role="alert" className="text-sm text-destructive">
          {t('workouts.editor.fixProblems', { count: problems })}
        </p>
      ) : null}
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      <div className="flex justify-between gap-2">
        <Button variant="secondary" asChild>
          <Link to={back}>{t('common.cancel')}</Link>
        </Button>
        <Button disabled={saveDisabled} pending={pending} onClick={onSave}>
          {t('common.save')}
        </Button>
      </div>
    </div>
  )
}
