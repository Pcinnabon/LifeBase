import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useListProgramSamples } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import { isProgramSample } from './kinds'
import {
  MAX_PROGRAM_FILE_BYTES,
  parseProgramFile,
  type ProgramChoice,
} from './programChoice'

/**
 * The first step of starting a program: a sample, an uploaded JSON file, or (during
 * the section setup) no program for now.
 */
export function ProgramChoiceStep({
  value,
  onChange,
  allowNone,
  onBuild,
}: {
  value: ProgramChoice | null
  onChange: (choice: ProgramChoice) => void
  allowNone: boolean
  /** Offers to build a program in the editor. */
  onBuild?: () => void
}) {
  const { t } = useTranslation()
  const samples = useListProgramSamples()
  const fileInput = useRef<HTMLInputElement>(null)
  const [fileError, setFileError] = useState(false)

  const readFile = async (file: File | undefined) => {
    if (!file) {
      return
    }
    const definition =
      file.size <= MAX_PROGRAM_FILE_BYTES
        ? parseProgramFile(await file.text())
        : null
    setFileError(definition === null)
    if (definition) {
      onChange({ kind: 'file', fileName: file.name, definition })
    }
  }

  return (
    <div className="space-y-3">
      {samples.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : null}
      {samples.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, samples.error)}
        </p>
      ) : null}
      {samples.data?.filter(isProgramSample).map((sample) => (
        <Option
          key={sample.code}
          selected={value?.kind === 'sample' && value.code === sample.code}
          onClick={() =>
            onChange({
              kind: 'sample',
              code: sample.code,
              name: sample.name,
              workoutsPerWeek: sample.workouts_per_week,
            })
          }
          title={sample.name}
          lines={[
            t('workouts.add.sampleFacts', {
              count: sample.workouts_per_week,
              weeks: t('workouts.add.weeks', { count: sample.weeks }),
            }),
            sample.description,
          ]}
        />
      ))}
      <Option
        selected={value?.kind === 'file'}
        onClick={() => fileInput.current?.click()}
        title={
          value?.kind === 'file'
            ? value.definition.name
            : t('workouts.add.fileTitle')
        }
        lines={[
          value?.kind === 'file'
            ? t('workouts.add.fileChosen', { file: value.fileName })
            : t('workouts.add.fileText'),
        ]}
      />
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        data-testid="program-file"
        onChange={(event) => {
          void readFile(event.target.files?.[0])
          // The same file can be picked again after it is fixed.
          event.target.value = ''
        }}
      />
      {fileError ? (
        <p role="alert" className="text-sm text-destructive">
          {t('workouts.add.fileInvalid')}
        </p>
      ) : null}
      {onBuild ? (
        <Option
          selected={value?.kind === 'edited'}
          onClick={onBuild}
          title={
            value?.kind === 'edited'
              ? value.definition.name
              : t('workouts.editor.buildTitle')
          }
          lines={[
            value?.kind === 'edited'
              ? t('workouts.editor.builtText')
              : t('workouts.editor.buildText'),
          ]}
        />
      ) : null}
      {allowNone ? (
        <Option
          selected={value?.kind === 'none'}
          onClick={() => onChange({ kind: 'none' })}
          title={t('workouts.setup.noneTitle')}
          lines={[t('workouts.setup.noneText')]}
        />
      ) : null}
    </div>
  )
}

/** One choice among the ways to start, as a big toggle button. */
export function Option({
  selected,
  onClick,
  title,
  lines,
}: {
  selected: boolean
  onClick: () => void
  title: ReactNode
  lines: ReactNode[]
}) {
  return (
    <Button
      type="button"
      variant="secondary"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'flex h-auto w-full flex-col items-start gap-1 p-4 text-left whitespace-normal',
        selected && 'border-workouts bg-accent text-accent-foreground',
      )}
    >
      <span className="font-medium">{title}</span>
      {lines.map((line, index) => (
        <span key={index} className="text-sm font-normal text-muted-foreground">
          {line}
        </span>
      ))}
    </Button>
  )
}
