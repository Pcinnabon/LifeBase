import { ChevronDown, ChevronUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import {
  useAnswerExpenseQuestion,
  type ExpenseAnswered,
  type ExpenseKind,
  type ExpenseQuestionResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { Lead } from '@/components/Lead'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { BankWords } from './BankWords'
import { useCategories } from './categories'
import { CategoryChips } from './CategoryChips'
import { recentDayText } from './days'
import { KindRows } from './KindRows'
import { moneyText, monthName } from './money'
import { PickTitle } from './PickTitle'
import { Remember } from '@/components/Remember'
import { Transfers } from './Transfers'

const NAME_MAX = 200
const NOTE_MAX = 500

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
  // A shop may stay without one; money for a person is asked what it was for.
  const ready = !!kind && (!hasCategory || isShop || !!category) && label !== ''
  const answer = useAnswerExpenseQuestion({
    mutation: {
      onSuccess: (result) => {
        const chosen = hasCategory ? categories.of(category) : categories.other
        return onAnswered(
          result,
          s(`questions.saved.${kind ?? 'transfer'}`, {
            name: label,
            category:
              chosen?.name ?? s(isShop ? 'category.none' : 'category.other'),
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
  // Of a shop it is enough to know the sum; every purchase is a tap away.
  const [opened, setOpened] = useState(false)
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
    : count > 1
      ? sum
      : `${sum} · ${recentDayText(question.last_date, today, language)}`
  return (
    <div ref={top}>
      <Block className="gap-4">
        <Lead long caption={place} title={title}>
          {detail}
        </Lead>
        {isShop && count > 1 ? (
          <Button
            variant="secondary"
            className="justify-self-start"
            aria-expanded={opened}
            onClick={() => setOpened(!opened)}
          >
            {s('questions.times', { count })}
            {opened ? <ChevronUp /> : <ChevronDown />}
          </Button>
        ) : null}
        {isSeveral || opened ? (
          <Transfers
            total={count}
            transactions={transactions}
            currency={currency}
            today={today}
          />
        ) : question.details ? (
          <BankWords text={question.details} />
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
            <CategoryChips
              none={isShop ? s('category.none') : undefined}
              value={category}
              onChange={setCategory}
            />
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
            label={s('questions.remember')}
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
