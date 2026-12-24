import { Settings2 } from 'lucide-react'
import { workouts } from '@/sections'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { useListPrograms, type ProgramSummary } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { errorMessage } from '@/i18n/errors'
import { dateText, weekdaysText } from './format'
import { TodaySection } from './TodaySection'

/** Enough for any member: the API allows a few active programs at once. */
const ACTIVE_PAGE = { status: 'active', kind: 'program', limit: 100 } as const
const ACTIVE_PRACTICES = {
  status: 'active',
  kind: 'practice',
  limit: 100,
} as const
/** Programs and practices together. */
const ARCHIVE_COUNT = { status: 'archived', limit: 1 } as const

/**
 * The workouts section: the programs the member trains by and the practices they do,
 * ways to add them and the archive. The first visit opens the section setup instead.
 */
export function WorkoutsPage() {
  const user = useCurrentUser()
  if (!user.completed_section_setups.includes(workouts.id)) {
    return <Navigate to={workouts.setupPath} replace />
  }
  return <ProgramsOverview />
}

function ProgramsOverview() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('arrival')
  const active = useListPrograms(ACTIVE_PAGE)
  const practices = useListPrograms(ACTIVE_PRACTICES)
  const archive = useListPrograms(ARCHIVE_COUNT)

  if (active.isPending) {
    return <p className="text-muted-foreground">{t('common.loading')}</p>
  }
  if (active.isError) {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-destructive">
          {errorMessage(t, active.error)}
        </p>
        <Button variant="secondary" onClick={() => void active.refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    )
  }
  const programs = active.data.items
  const archived = archive.data?.total ?? 0
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('sections.workouts.title')}</h1>
      <Button asChild>
        <Link to="/workouts/order">
          <Settings2 />
          {s('settings')}
        </Link>
      </Button>
      <TodaySection />
      <section aria-labelledby="programs-heading" className="space-y-3">
        <h2 id="programs-heading" className="text-lg font-medium">
          {t('workouts.programs')}
        </h2>
        {programs.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>
                <h3>{t(workouts.emptyTitle)}</h3>
              </CardTitle>
              <CardDescription>{t(workouts.emptyText)}</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {programs.map((program) => (
              <li key={program.id}>
                <ProgramCard program={program} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link to="/workouts/new">{t('workouts.addProgram')}</Link>
        </Button>
        {programs.length > 0 ? (
          <Button asChild variant="secondary">
            <Link to="/workouts/calendar">{t('workouts.calendar.title')}</Link>
          </Button>
        ) : null}
        {programs.length > 0 || (practices.data?.items.length ?? 0) > 0 ? (
          <Button asChild variant="secondary">
            <Link to="/workouts/stats">{t('workouts.stats.title')}</Link>
          </Button>
        ) : null}
      </div>
      <section aria-labelledby="practices-heading" className="space-y-3">
        <h2 id="practices-heading" className="text-lg font-medium">
          {t('workouts.practice.section')}
        </h2>
        {practices.data && practices.data.items.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {practices.data.items.map((practice) => (
              <li key={practice.id}>
                <ProgramCard program={practice} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('workouts.practice.emptyText')}
          </p>
        )}
        <Button asChild variant="secondary">
          <Link to="/workouts/practices/new">{t('workouts.practice.add')}</Link>
        </Button>
      </section>
      {archived > 0 ? (
        <Button asChild variant="secondary">
          <Link to="/workouts/archive">
            {t('workouts.archive.open', { count: archived })}
          </Link>
        </Button>
      ) : null}
    </div>
  )
}

export function ProgramCard({ program }: { program: ProgramSummary }) {
  const { t, i18n } = useTranslation()
  return (
    <Link
      to={`/workouts/programs/${program.id}`}
      className="block h-full rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Card className="h-full transition-colors hover:bg-accent/40">
        <CardHeader>
          <CardTitle className="flex items-start justify-between gap-2">
            <span className="break-words">{program.name}</span>
            {program.status === 'archived' ? (
              <Badge variant="secondary">{t('workouts.archived')}</Badge>
            ) : null}
          </CardTitle>
          <CardDescription className="first-letter:uppercase">
            {weekdaysText(program.weekdays, i18n.language)}
          </CardDescription>
          {program.kind === 'practice' &&
          program.status === 'active' &&
          program.streak.current > 0 ? (
            <CardDescription>
              {t('workouts.practice.streak', { count: program.streak.current })}
            </CardDescription>
          ) : null}
          {program.status === 'active' && program.position !== null ? (
            <CardDescription>
              {t('workouts.positionShort', {
                week: program.position.week,
                phase: program.position.phase_name,
              })}
            </CardDescription>
          ) : null}
          <CardDescription>
            {program.archived_at
              ? t('workouts.archivedOn', {
                  date: dateText(
                    program.archived_at.slice(0, 10),
                    i18n.language,
                  ),
                })
              : t('workouts.startsOn', {
                  date: dateText(program.start_date, i18n.language),
                })}
          </CardDescription>
        </CardHeader>
      </Card>
    </Link>
  )
}
