import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { Section } from '@/sections'
import { Badge } from './ui/badge'

/** The name of a section in a list of them, with a mark while it is on trial. */
export function SectionName({
  section: { title, trial },
  className,
}: {
  section: Section
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <strong
      className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', className)}
    >
      {t(title)}
      {trial ? (
        // On the narrowest phones the mark has no room for one line.
        <Badge
          variant="secondary"
          className="h-auto min-h-6 max-w-full py-0.5 whitespace-normal"
        >
          {t('nav.trial')}
        </Badge>
      ) : null}
    </strong>
  )
}
