import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useGetExpenseOverview } from '@/api/generated'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { DoneArt } from '@/illustrations/DoneArt'
import { StatementArt } from '@/illustrations/StatementArt'
import { sentence } from '@/workouts/format'
import { monthAddress } from './addresses'
import { moneyText, monthName } from './money'

/** No question is on the screen: all are answered, or the rest is put off. */
export function Questioned({
  left,
  month,
  today,
  onAgain,
}: {
  /** How many wait. */
  left: number
  /** Of the last statement: the questions came with it. */
  month: string
  today: string
  onAgain: () => void
}) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const overview = useGetExpenseOverview({ month })
  const name = monthName(month, today, language)
  const toMonth = (
    <Button asChild>
      <Link to={monthAddress(month)} replace>
        {t('questions.toMonth', { month: name })}
      </Link>
    </Button>
  )
  if (left > 0) {
    return (
      <Summary
        art={<StatementArt />}
        title={t('questions.later')}
        text={`${t('questions.laterText', { count: left })} ${t('questions.laterRest')}`}
      >
        {toMonth}
        <Button variant="secondary" onClick={onAgain}>
          {t('questions.again')}
        </Button>
      </Summary>
    )
  }
  if (overview.isPending) return <PageLoading shape="cards" />
  return (
    <Summary
      art={<DoneArt />}
      title={t('questions.done')}
      text={
        overview.data
          ? sentence(
              t('questions.doneText', {
                month: name,
                sum: moneyText(
                  overview.data.spent_minor,
                  overview.data.currency,
                  language,
                  { whole: true },
                ),
              }),
              language,
            )
          : undefined
      }
    >
      {toMonth}
    </Summary>
  )
}
