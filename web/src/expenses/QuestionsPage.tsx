import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useGetExpenseOverview,
  useListExpenseQuestions,
  useUndoExpenseAnswer,
  type ExpenseQuestionResponse,
} from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { showToast } from '@/components/toastStore'
import { OVERVIEW } from './addresses'
import { Question } from './Question'
import { Questioned } from './Questioned'
import { InnerPage } from './SectionPage'
import { useRefreshExpenses } from './useRefreshExpenses'

/** One question: about a shop or a person, or about a single transaction once the member
 * has said that they differ. */
interface Asked {
  id: string
  question: ExpenseQuestionResponse
  alone: boolean
}

const idOf = ({ key, currency }: ExpenseQuestionResponse) =>
  `${key} ${currency}`

/** What is not known yet, one question at a time: first what does not count without an
 * answer, then the biggest sums. An answer is saved at once and can be taken back. */
export function QuestionsPage() {
  const { t } = useTranslation('expenses')
  const refresh = useRefreshExpenses()
  const overview = useGetExpenseOverview({})
  const questions = useListExpenseQuestions({ limit: 100, offset: 0 })
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set())
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set())
  const [apart, setApart] = useState<ReadonlySet<string>>(new Set())
  /** The one whose answer was taken back stands first. */
  const [returned, setReturned] = useState<string | null>(null)
  const undo = useUndoExpenseAnswer()

  const takeBack = async (answerId: string, id: string) => {
    try {
      await undo.mutateAsync({ answerId })
      await refresh()
      setAnswered((all) => new Set([...all].filter((one) => one !== id)))
      setReturned(id)
    } catch {
      showToast({
        text: t('questions.notUndone'),
        section: 'expenses',
        failed: true,
      })
    }
  }

  const failed = questions.error ?? overview.error
  let content
  if (questions.data && overview.data) {
    const { items, total } = questions.data
    const waiting = items
      .flatMap((question): Asked[] =>
        apart.has(idOf(question))
          ? question.transactions.map((one) => ({
              id: one.id,
              question: {
                ...question,
                count: 1,
                amount_minor: one.amount_minor,
                last_date: one.date,
                // Its own words, not those of the latest one.
                details: one.details,
                transactions: [one],
              },
              alone: true,
            }))
          : [{ id: idOf(question), question, alone: false }],
      )
      .filter(({ id }) => !answered.has(id))
    const left = waiting.length + total - items.length
    const open = waiting.filter(({ id }) => !skipped.has(id))
    const asked = open.find(({ id }) => id === returned) ?? open.at(0)
    content = asked ? (
      <Question
        key={asked.id}
        question={asked.question}
        alone={asked.alone}
        today={overview.data.today}
        place={t('questions.place', {
          at: answered.size + waiting.length - open.length + 1,
          of: answered.size + left,
        })}
        onSkip={() => {
          setReturned(null)
          setSkipped((all) => new Set([...all, asked.id]))
        }}
        onDiffer={() =>
          setApart((all) => new Set([...all, idOf(asked.question)]))
        }
        onAnswered={({ id: answerId }, text) => {
          setReturned(null)
          setAnswered((all) => new Set([...all, asked.id]))
          showToast({
            text,
            section: 'expenses',
            action: {
              label: t('questions.undo'),
              onSelect: () => void takeBack(answerId, asked.id),
            },
          })
          return refresh()
        }}
      />
    ) : (
      <Questioned
        left={left}
        month={
          overview.data.statement_month ??
          overview.data.last_month ??
          overview.data.month
        }
        today={overview.data.today}
        onAgain={() => setSkipped(new Set())}
      />
    )
  } else if (failed) {
    content = (
      <LoadFailed
        error={failed}
        onRetry={() => {
          void questions.refetch()
          void overview.refetch()
        }}
      />
    )
  } else {
    content = <PageLoading shape="chart" />
  }
  return (
    <InnerPage title={t('questions.title')} back={OVERVIEW}>
      {content}
    </InnerPage>
  )
}
