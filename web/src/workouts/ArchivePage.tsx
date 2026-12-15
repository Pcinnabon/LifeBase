import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useListPrograms } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { ProgramCard } from './WorkoutsPage'

const ARCHIVE_PAGE = {
  status: 'archived',
  kind: 'program',
  limit: 100,
} as const

/** Programs the member no longer trains by, newest first. */
export function ArchivePage() {
  const { t } = useTranslation()
  const query = useListPrograms(ARCHIVE_PAGE)
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Button asChild variant="link" className="h-auto px-0">
          <Link to="/workouts">{t('workouts.backToSection')}</Link>
        </Button>
        <h1 className="text-2xl font-semibold">
          {t('workouts.archive.title')}
        </h1>
        <p className="text-muted-foreground">{t('workouts.archive.text')}</p>
      </div>
      {query.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : query.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, query.error)}
        </p>
      ) : query.data.items.length === 0 ? (
        <p className="text-muted-foreground">{t('workouts.archive.empty')}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.items.map((program) => (
            <li key={program.id}>
              <ProgramCard program={program} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
