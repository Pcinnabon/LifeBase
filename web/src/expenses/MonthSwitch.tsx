import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { monthText, shiftMonth } from './money'

/** One month back or forward, up to the current one. */
export function MonthSwitch({
  month,
  last,
  onChange,
}: {
  month: string
  /** The member's current month. */
  last: string
  onChange: (month: string) => void
}) {
  const { t, i18n } = useTranslation('expenses')
  return (
    <div className="-mx-3 -my-2 flex items-center justify-between text-on-tone-container">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('month.previous')}
        onClick={() => onChange(shiftMonth(month, -1))}
      >
        <ChevronLeft />
      </Button>
      <span aria-live="polite" className="font-semibold">
        {monthText(month, i18n.language)}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('month.next')}
        disabled={month >= last}
        onClick={() => onChange(shiftMonth(month, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  )
}
