import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { getProgramSample } from '@/api/generated'
import { ApiError } from '@/api/http'
import { useCurrentUser } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import {
  definitionFromDraft,
  draftFromDefinition,
  emptyProgram,
  issuesFromDetails,
  type Issue,
  type ProgramDraft,
} from './editor/draft'
import { DraftOffer } from './editor/DraftOffer'
import { useDefaultNames } from './editor/names'
import { ProgramEditor } from './editor/ProgramEditor'
import {
  clearDraft,
  draftKey,
  loadDraft,
  saveDraft,
  type StoredDraft,
} from './editor/storage'
import { ProgramChoiceStep } from './ProgramChoiceStep'
import { ScheduleStep } from './ScheduleStep'
import { readyToStart, useProgramStart } from './useProgramStart'

type Step = 'choose' | 'edit' | 'schedule'

/**
 * "Add a program": a sample, an uploaded file or the editor, then its days. A sample
 * or a file can be changed in the editor before it starts. The editor's unsaved work is
 * kept in the browser until the program starts.
 */
export function AddProgramPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const names = useDefaultNames()
  const key = draftKey(user.id, 'new')
  const [step, setStep] = useState<Step>('choose')
  const [draft, setDraft] = useState<ProgramDraft | null>(null)
  const [offer, setOffer] = useState<StoredDraft | null>(null)
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const [loadError, setLoadError] = useState<unknown>(null)
  const state = useProgramStart((id) => {
    clearDraft(key)
    void navigate(`/workouts/programs/${id}`, { replace: true })
  })
  const { choice, choose, start } = state
  const rejected =
    choice?.kind === 'edited' &&
    start.error instanceof ApiError &&
    start.error.code === 'validation_error'
      ? start.error
      : null

  /** Opens the editor on a program; an older unsaved draft is offered first. */
  const openEditor = (source: ProgramDraft, offerSaved: boolean) => {
    const saved = loadDraft(key)
    setDraft(saved && !offerSaved ? saved.draft : source)
    setOffer(offerSaved ? saved : null)
    setIssues(null)
    setStep('edit')
  }

  const editChoice = async () => {
    if (!choice || choice.kind === 'none') {
      return
    }
    setLoadError(null)
    try {
      const definition =
        choice.kind === 'sample'
          ? await getProgramSample(choice.code)
          : choice.definition
      openEditor(draftFromDefinition(definition), choice.kind !== 'edited')
    } catch (error) {
      setLoadError(error)
    }
  }

  const changeDraft = (next: ProgramDraft) => {
    setDraft(next)
    saveDraft(key, next)
    if (issues !== null) {
      setIssues(definitionFromDraft(next).issues)
    }
  }

  const finishEditing = () => {
    if (!draft) {
      return
    }
    const result = definitionFromDraft(draft)
    if (result.definition === null) {
      setIssues(result.issues)
      window.scrollTo({ top: 0 })
      return
    }
    choose({ kind: 'edited', definition: result.definition })
    setStep('schedule')
  }

  const total = choice?.kind === 'edited' || step === 'edit' ? 3 : 2
  const number = step === 'choose' ? 1 : step === 'edit' ? 2 : total

  return (
    <div
      className={cn(
        'mx-auto space-y-6',
        step === 'edit' ? 'max-w-5xl' : 'max-w-xl',
      )}
    >
      <Link
        to="/workouts"
        className="text-sm text-muted-foreground hover:underline"
      >
        {t('workouts.backToSection')}
      </Link>
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {t('onboarding.step', { current: number, total })}
        </p>
        <h1 className="text-2xl font-semibold">
          {step === 'choose'
            ? t('workouts.add.chooseTitle')
            : step === 'edit'
              ? t('workouts.editor.title')
              : t('workouts.add.scheduleTitle')}
        </h1>
      </div>
      {step === 'choose' ? (
        <div className="space-y-3">
          <ProgramChoiceStep
            value={choice}
            onChange={choose}
            allowNone={false}
            onBuild={() =>
              choice?.kind === 'edited'
                ? void editChoice()
                : openEditor(emptyProgram(names), true)
            }
          />
          {choice && choice.kind !== 'edited' && choice.kind !== 'none' ? (
            <Button
              variant="link"
              className="px-0"
              onClick={() => void editChoice()}
            >
              {t('workouts.editor.editBeforeStart')}
            </Button>
          ) : null}
          {loadError ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, loadError)}
            </p>
          ) : null}
        </div>
      ) : null}
      {step === 'edit' && offer ? (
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
      ) : null}
      {step === 'edit' && !offer && draft ? (
        <>
          {issues && issues.length > 0 ? (
            <p role="alert" className="text-sm text-destructive">
              {t('workouts.editor.fixProblems', { count: issues.length })}
            </p>
          ) : null}
          <ProgramEditor
            draft={draft}
            onChange={changeDraft}
            issues={issues ?? []}
          />
        </>
      ) : null}
      {step === 'schedule' ? (
        <div className="space-y-3">
          <ScheduleStep state={state} />
          {rejected ? (
            <Button
              variant="secondary"
              onClick={() => {
                setIssues(issuesFromDetails(rejected.details))
                setStep('edit')
              }}
            >
              {t('workouts.editor.backToEditor')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="flex justify-between gap-2">
        <Button
          variant="secondary"
          disabled={step === 'choose'}
          onClick={() =>
            setStep(
              step === 'schedule' && choice?.kind === 'edited'
                ? 'edit'
                : 'choose',
            )
          }
        >
          {t('common.back')}
        </Button>
        {step === 'choose' ? (
          <Button
            disabled={choice === null}
            onClick={() => setStep('schedule')}
          >
            {t('common.next')}
          </Button>
        ) : step === 'edit' ? (
          <Button disabled={offer !== null} onClick={finishEditing}>
            {t('common.next')}
          </Button>
        ) : (
          <Button
            disabled={!readyToStart(state) || start.isPending}
            onClick={() => {
              if (choice && choice.kind !== 'none') {
                start.mutate(choice)
              }
            }}
          >
            {t('workouts.add.start')}
          </Button>
        )}
      </div>
    </div>
  )
}
