import { Clock } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Load } from '@/api/generated'
import { Badge } from '@/components/ui/badge'
import { loadView } from './format'

/** An exercise with its load in one phase: sets and reps large, the rest as labels. */
export function LoadCard({
  name,
  tip,
  load,
  children,
}: {
  name: string
  tip?: string
  load: Load
  /** Shown at the bottom, for example the workout's set cells. */
  children?: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const view = loadView(t, i18n.language, load)
  return (
    <div className="rounded-lg border p-3">
      <p className="font-medium break-words">{name}</p>
      {view.main ? (
        <p className="mt-1 text-2xl font-semibold tabular-nums">{view.main}</p>
      ) : null}
      {view.labels.length > 0 || view.rest ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {view.labels.map((label, index) => (
            <li key={index}>
              <Badge>{label}</Badge>
            </li>
          ))}
          {view.rest ? (
            <li>
              <Badge variant="secondary">
                <Clock aria-hidden="true" />
                {t('workouts.load.rest', { time: view.rest })}
              </Badge>
            </li>
          ) : null}
        </ul>
      ) : null}
      {view.note ? (
        <p className="mt-2 text-sm text-muted-foreground italic">{view.note}</p>
      ) : null}
      {tip ? <p className="mt-2 text-sm text-muted-foreground">{tip}</p> : null}
      {children}
    </div>
  )
}
