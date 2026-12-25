import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ExpenseFoundRow, ExpenseKind } from '@/api/generated'
import { Row } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { dayMonthText } from '@/workouts/format'
import { moneyText } from './money'

const FIRST = 10

/** Operations of a statement that are not added yet: only looked at. */
export function FoundRows({
  title,
  rows,
  rest = 0,
}: {
  title: string
  rows: (ExpenseFoundRow & { kind?: ExpenseKind })[]
  /** How many more the API did not send. */
  rest?: number
}) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const [all, setAll] = useState(false)
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-1">
      <h2 className="text-base/5 font-bold">{title}</h2>
      <div className="divide-y divide-(--outline-variant)">
        {rows.slice(0, all ? undefined : FIRST).map((row, index) => (
          <Row
            key={index}
            title={row.name || t('banks.noName')}
            detail={[
              dayMonthText(row.date, language),
              // A purchase is what most of them are.
              row.kind === 'transfer' || row.kind === 'refund'
                ? t(`kind.${row.kind}`)
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            value={
              <b
                className={cn(
                  'text-base font-semibold text-foreground',
                  row.kind === 'income' && 'text-on-label-green-container',
                )}
              >
                {moneyText(row.amount_minor, row.currency, language, {
                  signed: true,
                })}
              </b>
            }
          />
        ))}
      </div>
      {!all && rows.length > FIRST ? (
        <Button
          variant="secondary"
          className="md:justify-self-start md:px-8"
          onClick={() => setAll(true)}
        >
          {t('list.more')}
        </Button>
      ) : rest > 0 ? (
        <p className="text-sm/5 text-muted-foreground">
          {t('partly.rest', { count: rest })}
        </p>
      ) : null}
    </section>
  )
}
