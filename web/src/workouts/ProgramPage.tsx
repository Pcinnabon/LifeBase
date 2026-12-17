import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { useGetProgram, type DayType, type WarmupItem } from '@/api/generated'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import { BackToSection } from './BackToSection'
import { dateText, dayText, doseText, phaseWeeks, weekdaysText } from './format'
import { asTrainingProgram, type TrainingProgram } from './kinds'
import { LoadCard } from './LoadCard'
import { workoutTitle } from './place'
import { PlanShifts } from './PlanShifts'
import { PracticeView } from './PracticeView'
import { ProgramStats } from './ProgramStats'
import { ProgramActions } from './ProgramActions'

/** One program: its schedule, phases, day types with their variants and loads; or one
 * practice. */
export function ProgramPage() {
  const { t } = useTranslation()
  const { programId = '' } = useParams()
  const query = useGetProgram(programId)

  if (query.isPending) {
    return <p className="text-muted-foreground">{t('common.loading')}</p>
  }
  if (query.isError) {
    return (
      <div className="space-y-3">
        <BackToSection />
        <p role="alert" className="text-destructive">
          {errorMessage(t, query.error)}
        </p>
      </div>
    )
  }
  const { definition } = query.data
  if (definition.format === 'lifebase.practice') {
    return <PracticeView program={query.data} definition={definition} />
  }
  const program = asTrainingProgram(query.data)
  return program ? <ProgramView program={program} /> : <BackToSection />
}

function ProgramView({ program }: { program: TrainingProgram }) {
  const { t, i18n } = useTranslation()
  const definition = program.definition
  const phases = phaseWeeks(definition)
  // The phase the member is in is shown first; any phase can be picked.
  const [phaseIndex, setPhaseIndex] = useState(program.position.phase_index)
  const archived = program.status === 'archived'

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <BackToSection />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold break-words">
            {definition.name}
          </h1>
          {archived ? (
            <Badge variant="secondary">{t('workouts.archived')}</Badge>
          ) : null}
        </div>
        <p className="text-muted-foreground first-letter:uppercase">
          {t('workouts.scheduleLine', {
            days: weekdaysText(program.weekdays, i18n.language),
            date: dateText(program.start_date, i18n.language),
          })}
        </p>
        {definition.description ? (
          <p className="whitespace-pre-line">{definition.description}</p>
        ) : null}
        <p className="font-medium">
          {t('workouts.position', {
            week: program.position.week,
            number: program.position.workout_in_week,
            phase: program.position.phase_name,
          })}
        </p>
        <p className="text-sm text-muted-foreground">
          {t('workouts.completed', {
            count: program.position.completed_workouts,
          })}
        </p>
        <ProgramActions program={program} />
      </div>

      {archived ? null : <PlanShifts program={program} />}

      {program.upcoming.length > 0 ? (
        <section aria-labelledby="upcoming-heading" className="space-y-3">
          <h2 id="upcoming-heading" className="text-lg font-medium">
            {t('workouts.upcoming')}
          </h2>
          <ol className="divide-y rounded-xl border">
            {program.upcoming.map((item) => (
              <li
                key={item.sequence}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3"
              >
                <span className="font-medium break-words">
                  {workoutTitle(item)}
                </span>
                <span className="text-sm text-muted-foreground first-letter:uppercase">
                  {dayText(item.date, i18n.language)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <ProgramStats programId={program.id} />

      <section aria-labelledby="phases-heading" className="space-y-3">
        <h2 id="phases-heading" className="text-lg font-medium">
          {t('workouts.phases')}
        </h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {phases.map(({ phase, first, last }, index) => (
            <li key={index}>
              <button
                type="button"
                aria-pressed={index === phaseIndex}
                onClick={() => setPhaseIndex(index)}
                className={cn(
                  'flex h-full w-full flex-col items-start justify-start rounded-xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  index === phaseIndex
                    ? 'border-workouts bg-accent'
                    : 'hover:bg-accent/40',
                )}
              >
                <span className="block text-sm text-muted-foreground">
                  {first === last
                    ? t('workouts.week', { week: first })
                    : t('workouts.weeks', { first, last })}
                </span>
                <span className="block font-medium">{phase.name}</span>
                {phase.note ? (
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {phase.note}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ol>
        <p className="text-sm text-muted-foreground">
          {t('workouts.rotation', { count: definition.workouts_per_week })}
        </p>
      </section>

      {definition.day_types.map((dayType, index) => (
        <DayTypeSection
          key={index}
          dayType={dayType}
          phaseIndex={phaseIndex}
          phaseName={phases[phaseIndex].phase.name}
        />
      ))}
    </div>
  )
}

function DayTypeSection({
  dayType,
  phaseIndex,
  phaseName,
}: {
  dayType: DayType
  phaseIndex: number
  phaseName: string
}) {
  const { t } = useTranslation()
  const several = dayType.variants.length > 1
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-medium">{dayType.name}</h2>
        {dayType.focus ? (
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {dayType.focus}
          </p>
        ) : null}
        {several ? (
          <p className="text-sm text-muted-foreground">
            {t('workouts.variantsRotate', { count: dayType.variants.length })}
          </p>
        ) : null}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {dayType.variants.map((variant, index) => (
          <Card key={index}>
            <CardHeader>
              <CardTitle>
                <h3>
                  {several
                    ? t('workouts.variantTitle', {
                        number: index + 1,
                        name: variant.name,
                      })
                    : variant.name}
                </h3>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Warmup
                items={[...(dayType.warmup ?? []), ...(variant.warmup ?? [])]}
              />
              <div className="space-y-1">
                <h4 className="text-sm font-medium text-muted-foreground">
                  {t('workouts.exercisesIn', { phase: phaseName })}
                </h4>
                <ol className="space-y-3">
                  {variant.exercises.map((exercise, number) => (
                    <li key={number}>
                      <LoadCard
                        name={exercise.name}
                        tip={exercise.tip}
                        load={exercise.loads[phaseIndex]}
                      />
                    </li>
                  ))}
                </ol>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
}

function Warmup({ items }: { items: WarmupItem[] }) {
  const { t, i18n } = useTranslation()
  if (items.length === 0) {
    return null
  }
  return (
    <div className="space-y-1">
      <h4 className="text-sm font-medium text-muted-foreground">
        {t('workouts.warmup')}
      </h4>
      <ul className="space-y-1 text-sm">
        {items.map((item, index) => (
          <li key={index}>
            <span className="font-medium">{item.name}</span>
            {' — '}
            {doseText(t, i18n.language, item.dose)}
            {item.tip ? (
              <span className="block text-muted-foreground">{item.tip}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
