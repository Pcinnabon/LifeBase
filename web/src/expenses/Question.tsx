import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import {
  useAnswerExpenseQuestion,
  type ExpenseAnswered,
  type ExpenseKind,
  type ExpenseQuestionResponse,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { Field } from '@/components/Field'
import { Lead } from '@/components/Lead'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { useCategories } from './categories'
import { CategoryChips } from './CategoryChips'
import { recentDayText } from './days'
import { KindRows } from './KindRows'
import { moneyText, monthName } from './money'
import { PickTitle } from './PickTitle'
import { Remember } from './Remember'

const NAME_MAX = 200
const NOTE_MAX = 500
/** Rows of one question at once; the rest is behind "Show more". */
const FIRST = 5

/** One question with its answer. A shop is asked what it sells; a transfer, money that
 * came and cash are asked whether they count at all. */
export function Question({
  question,
  question: { about, key, count, currency, transactions },
  alone,
  today,
  place,
  onSkip,
  onDiffer,
  onAnswered,
}: {
  question: ExpenseQuestionResponse
  /** One of several that differ: its answer says nothing about the others. */
  alone: boolean
  today: string
  /** "1 of 4". */
  place: string
  onSkip: () => void
  onDiffer: () => void
  /** With what to say about it. */
  onAnswered: (answer: ExpenseAnswered, text: string) => unknown
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const categories = useCategories()
  const isShop = about === 'merchant'
  const came = question.amount_minor > 0 && !isShop
  const [kind, setKind] = useState<ExpenseKind | undefined>(
    isShop ? 'expense' : undefined,
  )
  const [category, setCategory] = useState(question.suggested_category_id)
  const [name, setName] = useState(question.name)
  const [note, setNote] = useState('')
  const [remember, setRemember] = useState(!alone)
  const top = useRef<HTMLDivElement>(null)
  // The next question begins at the top, whatever the last one was scrolled to.
  useEffect(() => {
    if (top.current && top.current.getBoundingClientRect().top < 0) {
      window.scrollTo(0, 0)
    }
  }, [])

  // What cash was spent on nobody knows: it goes to "Other" by itself.
  const hasCategory =
    about !== 'cash' && (kind === 'expense' || kind === 'refund')
  const isSold = isShop && kind === 'expense'
  const label = name.trim()
  const ready = !!kind && (!hasCategory || !!category) && label !== ''
  const answer = useAnswerExpenseQuestion({
    mutation: {
      onSuccess: (result) => {
        const chosen = hasCategory ? categories.of(category) : categories.other
        return onAnswered(
          result,
          s(`questions.saved.${kind ?? 'transfer'}`, {
            name: label,
            category: chosen?.name ?? s('category.other'),
          }),
        )
      },
    },
  })
  const save = () => {
    if (!kind || !ready) return
    answer.mutate({
      data: {
        key,
        kind,
        category_id: hasCategory ? category : null,
        name: isSold ? label : null,
        note: note.trim() || null,
        remember,
        transaction_id: alone ? transactions[0].id : null,
      },
    })
  }

  const sum = moneyText(question.amount_minor, currency, language, {
    signed: true,
  })
  const months = new Set(transactions.map(({ date }) => date.slice(0, 7)))
  const isSeveral = count > 1 && !isShop
  const title = isShop
    ? s('questions.about.merchant', { name: question.name })
    : came
      ? s(
          about === 'sender'
            ? 'questions.about.sender'
            : 'questions.about.income',
          { name: question.name },
        )
      : s(
          `questions.about.${about === 'cash' || about === 'operation' ? about : 'person'}`,
          { count, name: question.name },
        )
  const isOneMonth = months.size === 1 && transactions.length === count
  const detail = isSeveral
    ? isOneMonth
      ? s('questions.inMonth', {
          sum,
          month: monthName(question.last_date.slice(0, 7), today, language),
        })
      : `${sum} · ${s('questions.times', { count })}`
    : `${sum} · ${
        count > 1
          ? s('questions.times', { count })
          : recentDayText(question.last_date, today, language)
      }`
  return (
    <div ref={top}>
      <Block className="gap-4">
        <Lead long caption={place} title={title}>
          {detail}
        </Lead>
        {isSeveral ? (
          <Several question={question} today={today} />
        ) : question.details ? (
          <p className="text-sm/5 break-words text-muted-foreground">
            {s('questions.bank', { text: question.details })}
          </p>
        ) : null}
        {isSold ? null : (
          <KindRows
            about={about}
            came={came}
            value={kind}
            onChange={setKind}
            onDiffer={isSeveral ? onDiffer : undefined}
          />
        )}
        {kind === 'transfer' && !came && about !== 'cash' ? (
          <p className="text-sm/5 text-muted-foreground">{s('choice.stays')}</p>
        ) : null}
        {hasCategory ? (
          <>
            <PickTitle>{s('questions.choose')}</PickTitle>
            <CategoryChips value={category} onChange={setCategory} />
          </>
        ) : null}
        {isSold ? (
          <>
            <Field
              label={s('questions.name')}
              value={name}
              maxLength={NAME_MAX}
              autoComplete="off"
              error={label === '' ? s('fields.noName') : undefined}
              onChange={({ target }) => setName(target.value)}
            />
            <Button
              variant="ghost"
              className="md:justify-self-start"
              onClick={() => setKind('transfer')}
            >
              {s('questions.notSpending')}
            </Button>
          </>
        ) : kind === 'expense' && hasCategory ? (
          <Field
            label={s('questions.whatFor')}
            value={note}
            maxLength={NOTE_MAX}
            autoComplete="off"
            onChange={({ target }) => setNote(target.value)}
          />
        ) : null}
        {kind ? (
          <Remember
            title={s('questions.remember')}
            text={s(`questions.next.${about}`, { name: question.name })}
            checked={remember}
            onChange={setRemember}
          />
        ) : null}
        {answer.error ? (
          <p role="alert" className="text-sm text-destructive">
            {answer.error instanceof ApiError &&
            answer.error.code !== 'internal_error'
              ? errorMessage(t, answer.error)
              : s('questions.notSaved')}
          </p>
        ) : null}
        <div className="grid gap-2 md:flex">
          <Button
            className="md:min-w-44"
            disabled={!online || !ready}
            pending={answer.isPending}
            onClick={save}
          >
            {t(answer.isPending ? 'common.saving' : 'common.save')}
          </Button>
          <Button variant="ghost" disabled={answer.isPending} onClick={onSkip}>
            {s('questions.skip')}
          </Button>
        </div>
      </Block>
    </div>
  )
}

/** The same person several times: when and how much. */
function Several({
  question: { transactions, currency },
  today,
}: {
  question: ExpenseQuestionResponse
  today: string
}) {
  const { t, i18n } = useTranslation('expenses')
  const [all, setAll] = useState(false)
  return (
    <div className="grid gap-1">
      <div className="divide-y divide-(--outline-variant)">
        {transactions.slice(0, all ? undefined : FIRST).map((one) => (
          <Row
            key={one.id}
            className="min-h-12"
            title={recentDayText(one.date, today, i18n.language)}
            value={
              <b className="text-base font-semibold text-foreground">
                {moneyText(one.amount_minor, currency, i18n.language, {
                  signed: true,
                })}
              </b>
            }
          />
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
