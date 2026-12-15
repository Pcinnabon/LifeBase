import { useTranslation } from 'react-i18next'
import type {
  PracticeDefinition,
  ProgramResponse,
  WarmupItem,
} from '@/api/generated'
import { Badge } from '@/components/ui/badge'
import { BackToSection } from './BackToSection'
import { dateText, doseText, weekdaysText } from './format'
import { ProgramStats } from './ProgramStats'
import { ProgramActions } from './ProgramActions'

/** One practice: its days, streak, the full and the short checklist, and actions. */
export function PracticeView({
  program,
  definition,
}: {
  program: ProgramResponse
  definition: PracticeDefinition
}) {
  const { t, i18n } = useTranslation()
  const archived = program.status === 'archived'
  const shortItems = definition.short_items ?? []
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
          {program.streak.current > 0
            ? t('workouts.practice.streak', { count: program.streak.current })
            : t('workouts.practice.noStreak')}
        </p>
        {program.streak.best > 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('workouts.practice.best', { count: program.streak.best })}
          </p>
        ) : null}
        <ProgramActions program={program} />
      </div>
      <ProgramStats programId={program.id} />
      <Checklist title={t('workouts.practice.full')} items={definition.items} />
      {shortItems.length > 0 ? (
        <Checklist title={t('workouts.practice.short')} items={shortItems} />
      ) : null}
    </div>
  )
}

function Checklist({ title, items }: { title: string; items: WarmupItem[] }) {
  const { t, i18n } = useTranslation()
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">
        {title}
        <span className="ml-2 text-sm font-normal text-muted-foreground">
          {t('workouts.practice.items', { count: items.length })}
        </span>
      </h2>
      <ol className="grid gap-2 lg:grid-cols-2">
        {items.map((item, index) => (
          <li key={index} className="space-y-0.5 rounded-lg border p-3">
            <p className="font-medium break-words">{item.name}</p>
            <p className="text-sm text-muted-foreground">
              {doseText(t, i18n.language, item.dose)}
            </p>
            {item.tip ? (
              <p className="text-sm text-muted-foreground">{item.tip}</p>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  )
}
