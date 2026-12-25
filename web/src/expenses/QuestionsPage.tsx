import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  useAnswerExpenseQuestion,
  useGetExpenseOverview,
  useListExpenseQuestions,
  useUpdateExpenseProduct,
  type ExpenseKind,
  type ExpenseProductQuestion,
  type ExpenseQuestionResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { DoneArt } from '@/illustrations/DoneArt'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { OVERVIEW } from './addresses'
import { CategoryChips } from './CategoryChips'
import { moneyText } from './money'
import { Remember } from './Remember'
import { InnerPage } from './SectionPage'
import { useRefreshExpenses } from './useRefreshExpenses'

const NAME_MAX = 200

/** What the section does not know yet, one question at a time, the biggest sums first. */
export function QuestionsPage() {
  const { t } = useTranslation('expenses')
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set())
  const overview = useGetExpenseOverview({})
  const questions = useListExpenseQuestions({ limit: 100, offset: 0 })
  const today = overview.data?.today
  const skip = (id: string) => setSkipped(new Set([...skipped, id]))
  const failed = questions.error ?? overview.error
  let content
  if (questions.data && today) {
    const { items, products, total } = questions.data
    const question = items.find(({ key }) => !skipped.has(key))
    const product = products.find((one) => !skipped.has(one.product_id))
    const left = total + products.length
    if (question) {
      content = (
        <Question
          key={question.key}
          question={question}
          today={today}
          left={left}
          onSkip={() => skip(question.key)}
        />
      )
    } else if (product) {
      content = (
        <ProductName
          key={product.product_id}
          product={product}
          today={today}
          left={left}
          onSkip={() => skip(product.product_id)}
        />
      )
    } else {
      content = (
        <NothingLeft left={left} onAgain={() => setSkipped(new Set())} />
      )
    }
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

function NothingLeft({ left, onAgain }: { left: number; onAgain: () => void }) {
  const { t } = useTranslation('expenses')
  return (
    <Summary
      art={<DoneArt />}
      title={t(left > 0 ? 'questions.later' : 'questions.done')}
      text={
        left > 0
          ? t('questions.laterText', { count: left })
          : t('questions.doneText')
      }
    >
      <Button asChild>
        <Link to={OVERVIEW} replace>
          {t('questions.toOverview')}
        </Link>
      </Button>
      {left > 0 ? (
        <Button variant="secondary" onClick={onAgain}>
          {t('questions.again')}
        </Button>
      ) : null}
    </Summary>
  )
}

/** What the money can be, the likely one first. */
function kindsOf({
  about,
  amount_minor: amount,
}: ExpenseQuestionResponse): ExpenseKind[] {
  if (about === 'sender' || amount > 0) return ['income', 'transfer', 'refund']
  return ['expense', 'transfer']
}

function Question({
  question,
  question: { about, key, count, currency },
  today,
  left,
  onSkip,
}: {
  question: ExpenseQuestionResponse
  today: string
  left: number
  onSkip: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const kinds = kindsOf(question)
  // A shop is spending; a person or a sender is asked about without a guess.
  const [kind, setKind] = useState<ExpenseKind | undefined>(
    about === 'merchant' ? kinds[0] : undefined,
  )
  const [category, setCategory] = useState(question.suggested_category_id)
  const [name, setName] = useState(question.name)
  const [remember, setRemember] = useState(true)
  const answer = useAnswerExpenseQuestion({ mutation: { onSuccess: refresh } })
  const counted = kind === 'expense' || kind === 'refund'
  const ready =
    name.trim() !== '' && !!kind && (kind !== 'expense' || !!category)
  return (
    <Block>
      <Lead
        caption={s('questions.left', { count: left })}
        title={s(`questions.about.${about}`, { name: question.name })}
      >
        {[
          moneyText(question.amount_minor, currency, language, {
            signed: true,
          }),
          count > 1
            ? s('questions.times', { count })
            : pastDayText(question.last_date, today, language),
        ].join(' · ')}
      </Lead>
      {question.details ? (
        <p className="text-sm/5 break-words text-muted-foreground">
          {s('questions.bank', { text: question.details })}
        </p>
      ) : null}
      <Choices
        label={s('fields.kind')}
        options={kinds.map((value) => ({ value, label: s(`kind.${value}`) }))}
        value={kind}
        onChange={setKind}
      />
      {kind === 'transfer' ? (
        <p className="text-sm/5 text-muted-foreground">
          {s('kind.transferText')}
        </p>
      ) : null}
      {counted ? (
        <CategoryChips value={category} onChange={setCategory} />
      ) : null}
      <Field
        label={s('questions.name')}
        value={name}
        maxLength={NAME_MAX}
        autoComplete="off"
        error={name.trim() === '' ? s('fields.noName') : undefined}
        onChange={({ target }) => setName(target.value)}
      />
      <Remember
        text={s('questions.remember')}
        checked={remember}
        onChange={setRemember}
      />
      {answer.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, answer.error)}
        </p>
      ) : null}
      <div className="grid gap-3 md:flex">
        <Button
          className="md:min-w-44"
          disabled={!online || !ready}
          pending={answer.isPending}
          onClick={() => {
            if (!kind) return
            answer.mutate({
              data: {
                key,
                kind,
                category_id: counted ? category : null,
                name: name.trim(),
                remember,
              },
            })
          }}
        >
          {t('common.save')}
        </Button>
        <Button variant="ghost" disabled={answer.isPending} onClick={onSkip}>
          {s('questions.skip')}
        </Button>
      </div>
    </Block>
  )
}

/** The receipt has only the code of a product: the member knows what it was. */
function ProductName({
  product,
  today,
  left,
  onSkip,
}: {
  product: ExpenseProductQuestion
  today: string
  left: number
  onSkip: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const save = useUpdateExpenseProduct({ mutation: { onSuccess: refresh } })
  return (
    <Block>
      <Lead
        caption={s('questions.left', { count: left })}
        title={s('questions.product')}
      >
        {[
          moneyText(product.total_minor, product.currency, language),
          product.seller,
          pastDayText(product.date, today, language),
        ].join(' · ')}
      </Lead>
      <p className="text-sm/5 text-muted-foreground">
        {s('questions.productText')}
      </p>
      <form
        noValidate
        className="grid gap-3.5"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim() || save.isPending) return
          save.mutate({
            productId: product.product_id,
            data: { name: name.trim(), category_id: category },
          })
        }}
      >
        <Field
          label={s('products.name')}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          onChange={({ target }) => setName(target.value)}
        />
        <CategoryChips
          value={category}
          onChange={setCategory}
          none={s('products.sameCategory')}
        />
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
        <div className="grid gap-3 md:flex">
          <Button
            type="submit"
            className="md:min-w-44"
            disabled={!online || !name.trim()}
            pending={save.isPending}
          >
            {t('common.save')}
          </Button>
          <Button type="button" variant="ghost" onClick={onSkip}>
            {s('questions.skip')}
          </Button>
        </div>
      </form>
    </Block>
  )
}
