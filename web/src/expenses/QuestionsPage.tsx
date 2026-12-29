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
import { Question, type Draft } from './Question'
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

/** A question that was on the screen: Previous leads back to it. */
interface Step extends Asked {
  /** What was chosen; nothing yet if it has only been taken apart. */
  draft?: Draft
  /** Null while it waits for an answer. */
  answerId: string | null
}

const idOf = ({ key, currency }: ExpenseQuestionResponse) =>
  `${key} ${currency}`

/** Every transaction of the question as a question of its own. */
const takeApart = (question: ExpenseQuestionResponse): Asked[] =>
  question.transactions.map((one) => ({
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

/** What is not known yet, one question at a time: first what does not count without an
 * answer, then the biggest sums. An answer is saved at once. The way back leads through
 * the questions of this visit, each with its answer, which can be changed. */
export function QuestionsPage() {
  const { t } = useTranslation('expenses')
  const refresh = useRefreshExpenses()
  const overview = useGetExpenseOverview({})
  const questions = useListExpenseQuestions({ limit: 100, offset: 0 })
  const [steps, setSteps] = useState<readonly Step[]>([])
  /** Which step is on the screen; after the last one comes a new question. */
  const [at, setAt] = useState(0)
  const [apart, setApart] = useState<ReadonlySet<string>>(new Set())
  const undo = useUndoExpenseAnswer()

  /** Put the question on the screen among the steps, with what is known about it now. */
  const keep = (step: Step) =>
    setSteps((all) => [...all.slice(0, at), step, ...all.slice(at + 1)])

  const failed = questions.error ?? overview.error
  let content
  if (questions.data && overview.data) {
    const { items, total } = questions.data
    const answered = new Set(
      steps.filter(({ answerId }) => answerId).map(({ id }) => id),
    )
    const waiting = items
      .flatMap((question): Asked[] =>
        apart.has(idOf(question))
          ? takeApart(question)
          : [{ id: idOf(question), question, alone: false }],
      )
      .filter(({ id }) => !answered.has(id))
    const left = waiting.length + total - items.length
    const fresh = waiting.find(({ id }) => !steps.some((one) => one.id === id))
    const asked: Step | undefined =
      steps.at(at) ?? (fresh && { ...fresh, answerId: null })
    const previous = at > 0 ? () => setAt(at - 1) : undefined
    /** An answer that is saved stays as it is; one that is not is not lost either. */
    const leave = (step: Step, draft: Draft, to: number) => {
      if (!step.answerId) keep({ ...step, draft })
      setAt(to)
    }
    const differ = async (step: Step) => {
      if (step.answerId) {
        try {
          await undo.mutateAsync({ answerId: step.answerId })
        } catch {
          showToast({
            text: t('questions.notUndone'),
            section: 'expenses',
            failed: true,
          })
          return
        }
        void refresh()
      }
      setApart((all) => new Set([...all, step.id]))
      setSteps((all) => [
        ...all.slice(0, at),
        ...takeApart(step.question).map((one) => ({ ...one, answerId: null })),
        ...all.slice(at + 1),
      ])
    }
    content = asked ? (
      <Question
        key={asked.id}
        question={asked.question}
        alone={asked.alone}
        today={overview.data.today}
        place={t('questions.place', { at: at + 1, of: answered.size + left })}
        given={asked.draft}
        answerId={asked.answerId}
        onPrevious={previous && ((draft) => leave(asked, draft, at - 1))}
        onSkip={(draft) => leave(asked, draft, at + 1)}
        onDiffer={() => void differ(asked)}
        onTakenBack={(draft) => keep({ ...asked, draft, answerId: null })}
        onAnswered={(answerId, draft) => {
          keep({ ...asked, draft, answerId })
          setAt(at + 1)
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
        onPrevious={previous}
        onAgain={() => {
          // Those that were put off are asked again, after the answered ones.
          setSteps(steps.filter(({ answerId }) => answerId))
          setAt(answered.size)
        }}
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
