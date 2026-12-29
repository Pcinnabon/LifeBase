import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ExpenseAskedTransaction } from '@/api/generated'
import { Row } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { BankWords } from './BankWords'
import { recentDayText } from './days'
import { moneyText } from './money'

/** Rows at once; the rest is behind "Show more". */
const FIRST = 5

/** Transactions of one question or answer: when, how much and what the bank has printed. */
export function Transfers({
  transactions,
  total = transactions.length,
  currency,
  today,
}: {
  transactions: (ExpenseAskedTransaction & { currency?: string })[]
  /** How many there are when not all of them have come. */
  total?: number
  /** Of the ones that do not name their own. */
  currency: string
  today: string
}) {
  const { t, i18n } = useTranslation('expenses')
  const [all, setAll] = useState(false)
  const texts = new Set(transactions.map(({ details }) => details))
  const [common] = texts
  return (
    <div className="grid gap-1">
      {texts.size === 1 && common ? <BankWords text={common} /> : null}
      {total > transactions.length ? (
        <p className="text-sm/5 text-muted-foreground">
          {t('questions.latest', { count: transactions.length })}
        </p>
      ) : null}
      <div className="divide-y divide-(--outline-variant)">
        {transactions.slice(0, all ? undefined : FIRST).map((one) => (
          <div key={one.id} className={texts.size > 1 ? 'pb-3' : undefined}>
            <Row
              className="min-h-12"
              title={recentDayText(one.date, today, i18n.language)}
              value={
                <b className="text-base font-semibold text-foreground">
                  {moneyText(
                    one.amount_minor,
                    one.currency ?? currency,
                    i18n.language,
                    { signed: true },
                  )}
                </b>
              }
            />
            {texts.size > 1 && one.details ? (
              <p className="text-sm/5 wrap-anywhere text-muted-foreground">
                {one.details}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      {transactions.length > FIRST && !all ? (
        <Button
          variant="ghost"
          className="md:justify-self-start"
          onClick={() => setAll(true)}
        >
          {t('list.more')}
        </Button>
      ) : null}
    </div>
  )
}
