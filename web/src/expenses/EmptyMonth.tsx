import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import type { ExpenseOverview } from '@/api/generated'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ReceiptArt } from '@/illustrations/ReceiptArt'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { sentence } from '@/workouts/format'
import { ADD, UPLOAD } from './addresses'
import { monthName } from './money'
import { MonthSwitch } from './MonthSwitch'

/** A month without a single operation. The section opens on the current one, and right
 * after its first day there is nothing in it yet: the last month with something is near. */
export function EmptyMonth({
  overview: { today, last_month: last, statement_month: statement },
  month,
  onMonth,
}: {
  overview: ExpenseOverview
  month: string
  onMonth: (month: string) => void
}) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const state = openedFrom(useLocation())
  const thisMonth = today.slice(0, 7)
  const isNow = month === thisMonth
  const name = monthName(month, today, language)
  const seen = isNow && last && last !== month ? last : null
  const text = isNow
    ? [
        statement && statement !== month
          ? t('empty.statement', {
              month: monthName(statement, today, language),
            })
          : null,
        t('empty.nowText', { month: name }),
      ]
        .filter(Boolean)
        .join(' ')
    : t('empty.pastText')
  return (
    <>
      <div className="px-4 pt-3 md:px-7">
        <MonthSwitch month={month} last={thisMonth} onChange={onMonth} />
      </div>
      <Summary
        art={<ReceiptArt />}
        title={sentence(
          t(isNow ? 'empty.now' : 'empty.past', { month: name }),
          language,
        )}
        text={text}
      >
        {seen ? (
          <Button onClick={() => onMonth(seen)}>
            {t('empty.see', { month: monthName(seen, today, language) })}
          </Button>
        ) : null}
        {online ? (
          <>
            <Button asChild variant={seen ? 'secondary' : 'default'}>
              <Link to={UPLOAD} state={state}>
                {t('upload.title')}
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to={ADD} state={state}>
                {t('add.open')}
              </Link>
            </Button>
          </>
        ) : null}
      </Summary>
    </>
  )
}
