import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import {
  answerExpenseQuestion,
  undoExpenseAnswer,
  type ExpenseKind,
  type ExpenseQuestionResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { Lead } from '@/components/Lead'
import { Remember } from '@/components/Remember'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { BankWords } from './BankWords'
import { CategoryChips } from './CategoryChips'
import { recentDayText } from './days'
import { KindRows } from './KindRows'
import { moneyText, monthName } from './money'
import { PickTitle } from './PickTitle'
import { Transfers } from './Transfers'
import { useRefreshExpenses } from './useRefreshExpenses'

const NAME_MAX = 200
const NOTE_MAX = 500

/** What the member has chosen for a question. */
export interface Draft {
  kind: ExpenseKind | undefined
  category: string | null
  name: string
  note: string
  remember: boolean
}

/** Nothing is chosen for the member, but a shop is a purchase. Only a shop is remembered
 * without being asked to: a transfer is for lunch today and a loan paid back tomorrow. */
function firstDraft(question: ExpenseQuestionResponse, alone: boolean): Draft {
  const isShop = question.about === 'merchant'
  return {
    kind: isShop ? 'expense' : undefined,
    category: question.suggested_category_id,
    name: question.name,
    note: '',
    remember: isShop && !alone,
  }
}

function isSame(one: Draft, other: Draft): boolean {
  return (
    one.kind === other.kind &&
    one.category === other.category &&
    one.name.trim() === other.name.trim() &&
    one.note.trim() === other.note.trim() &&
    one.remember === other.remember
  )
}

/** The words stand in the middle of the button, as in the one beside it: the arrow does
 * not move them. */
export function PreviousButton(props: {
  disabled?: boolean
  onClick: () => void
}) {
  const { t } = useTranslation('expenses')
  return (
    <Button variant="ghost" className="md:pl-10" {...props}>
      <span className="relative">
        <ArrowLeft
          aria-hidden="true"
          className="absolute top-1/2 right-full mr-1.5 size-5 -translate-y-1/2"
        />
        {t('questions.previous')}
      </span>
    </Button>
  )
}

/** One question with its answer. A shop is asked what it sells; a transfer, money that
 * came and cash are asked whether they count at all. */
export function Question({
  question,
  question: { about, key, count, currency, transactions },
  alone,
  today,
  place,
  given,
  answerId,
  onPrevious,
  onSkip,
  onDiffer,
  onTakenBack,
  onAnswered,
}: {
  question: ExpenseQuestionResponse
  /** One of several that differ: its answer says nothing about the others. */
  alone: boolean
  today: string
  /** "1 of 4". */
  place: string
  /** What was chosen when the question was on the screen before. */
  given?: Draft
  /** It is answered already: the answer can be read and changed. */
  answerId: string | null
  /** Absent on the first question. */
  onPrevious?: (draft: Draft) => void
  /** On to the next one with nothing saved. */
  onSkip: (draft: Draft) => void
  onDiffer: () => void
  /** The old answer is gone, the new one is not saved yet. */
  onTakenBack: (draft: Draft) => void
  onAnswered: (answerId: string, draft: Draft) => unknown
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const isShop = about === 'merchant'
  const came = question.amount_minor > 0 && !isShop
  const [first] = useState(() => given ?? firstDraft(question, alone))
  const [draft, setDraft] = useState(first)
  const { kind, category, name, note, remember } = draft
  const choose = (change: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...change }))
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
  const refresh = useRefreshExpenses()
  const answer = useMutation({
    mutationFn: async (chosen: ExpenseKind) => {
      if (answerId) {
        await undoExpenseAnswer(answerId)
        onTakenBack(draft)
      }
      return answerExpenseQuestion({
        key,
        kind: chosen,
        category_id: hasCategory ? category : null,
        name: isSold ? label : null,
        // Empty words take away a note that was saved with the old answer.
        note: note.trim() || (first.note ? '' : null),
        remember,
        transaction_id: alone ? transactions[0].id : null,
      })
    },
    onSuccess: ({ id }) => onAnswered(id, draft),
    // The old answer can be gone already: the question waits again.
    onError: () => {
      if (given) void refresh()
    },
  })
  const save = () => {
    if (!kind || !ready) return
    if (answerId && isSame(draft, first)) onSkip(draft)
    else answer.mutate(kind)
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
            onChange={(next) => choose({ kind: next })}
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
              onChange={(next) => choose({ category: next })}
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
              onChange={({ target }) => choose({ name: target.value })}
            />
            <Button
              variant="ghost"
              className="md:justify-self-start"
              onClick={() => choose({ kind: 'transfer' })}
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
            onChange={({ target }) => choose({ note: target.value })}
          />
        ) : null}
        {kind ? (
          <Remember
            label={s('questions.remember')}
            text={
              remember
                ? s(`questions.next.${about}`, { name: question.name })
                : s('questions.next.ask')
            }
            checked={remember}
            onChange={(next) => choose({ remember: next })}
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
          <div
            className={cn('grid gap-2 md:flex', onPrevious && 'grid-cols-2')}
          >
            {onPrevious ? (
              <PreviousButton
                disabled={answer.isPending}
                onClick={() => onPrevious(draft)}
              />
            ) : null}
            <Button
              variant="ghost"
              disabled={answer.isPending}
              onClick={() => onSkip(draft)}
            >
              {s(answerId ? 'questions.forward' : 'questions.skip')}
            </Button>
          </div>
        </div>
      </Block>
    </div>
  )
}
