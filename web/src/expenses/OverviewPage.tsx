import { keepPreviousData } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { Tag } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router'
import {
  useGetExpenseOverview,
  useListExpenseTransactions,
  type ExpenseCategoryTotal,
  type ExpenseOverview,
} from '@/api/generated'
import { Block, Row, RowLink } from '@/components/Block'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Skeleton } from '@/components/Skeleton'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ReceiptArt } from '@/illustrations/ReceiptArt'
import { openedFrom } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { dayMonthText, pastDayText } from '@/workouts/format'
import {
  ADD,
  ASSISTANT,
  categoryAddress,
  monthAddress,
  QUESTIONS,
  TRANSACTIONS,
  UPLOAD,
} from './addresses'
import { useCategories } from './categories'
import { recentDayText } from './days'
import { EmptyMonth } from './EmptyMonth'
import {
  askedMonth,
  moneyText,
  monthText,
  shiftMonth,
  shortMonth,
} from './money'
import { MoneyBars } from './MoneyBars'
import { MonthSwitch } from './MonthSwitch'
import { SectionPage } from './SectionPage'
import { TransactionRow } from './TransactionRow'
import { TransactionSheet } from './TransactionSheet'

const LATEST = 5

/** The section: how much is spent in a month, on what, and what needs an answer. */
export function OverviewPage() {
  const [params, setParams] = useSearchParams()
  const month = askedMonth(params.get('month'))
  const overview = useGetExpenseOverview(month ? { month } : {}, {
    query: { placeholderData: keepPreviousData },
  })
  return (
    <SectionPage tab="overview" wide>
      {overview.data ? (
        overview.data.empty ? (
          <FirstUse />
        ) : (
          <Month
            data={overview.data}
            onMonth={(value) =>
              setParams(
                value === overview.data.today.slice(0, 7)
                  ? {}
                  : { month: value },
                { replace: true, preventScrollReset: true },
              )
            }
          />
        )
      ) : overview.isError ? (
        <LoadFailed
          error={overview.error}
          onRetry={() => void overview.refetch()}
        />
      ) : (
        <PageLoading shape="chart" />
      )}
    </SectionPage>
  )
}

function FirstUse() {
  const { t } = useTranslation('expenses')
  const online = useOnline()
  return (
    <Summary
      art={<ReceiptArt />}
      title={t('first.title')}
      text={t('first.text')}
    >
      {online ? <Actions /> : null}
    </Summary>
  )
}

function Actions() {
  const { t } = useTranslation('expenses')
  const state = openedFrom(useLocation())
  return (
    <>
      <Button asChild>
        <Link to={UPLOAD} state={state}>
          {t('upload.title')}
        </Link>
      </Button>
      <Button asChild variant="secondary">
        <Link to={ADD} state={state}>
          {t('add.open')}
        </Link>
      </Button>
      <Button asChild variant="secondary">
        <Link to={ASSISTANT} state={state}>
          {t('assistant.title')}
        </Link>
      </Button>
    </>
  )
}

function Month({
  data,
  onMonth,
}: {
  data: ExpenseOverview
  onMonth: (month: string) => void
}) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const { month, today, currency, questions } = data
  const money = (minor: number) =>
    moneyText(minor, currency, language, { whole: true })
  const band = questions > 0 ? <Asked questions={questions} /> : null
  if (data.transactions === 0) {
    return (
      <>
        <EmptyMonth overview={data} month={month} onMonth={onMonth} />
        {band}
      </>
    )
  }
  return (
    <>
      <Block>
        <MonthSwitch
          month={month}
          last={today.slice(0, 7)}
          onChange={onMonth}
        />
        <Lead title={money(data.spent_minor)}>
          {[
            comparedText(data, t, language),
            data.income_minor > 0
              ? t('overview.income', { sum: money(data.income_minor) })
              : null,
          ]
            .filter(Boolean)
            .join(' ')}
          {data.other_currencies.map(({ currency: other, spent_minor }) => (
            <span key={other} className="block">
              {t('overview.alsoSpent', {
                sum: moneyText(spent_minor, other, language),
              })}
            </span>
          ))}
        </Lead>
        {online ? (
          <div className="grid gap-3 md:flex">
            <Actions />
          </div>
        ) : null}
      </Block>
      {band}
      <div className="split">
        <div className="grid content-start gap-3">
          <Categories data={data} />
          <Recurring data={data} />
        </div>
        <div className="grid content-start gap-3">
          <Days data={data} />
          {data.months.length > 1 ? <Months data={data} /> : null}
          <Latest data={data} />
        </div>
      </div>
    </>
  )
}

/** Against the month before, up to the same day while this one goes on. */
function comparedText(
  { month, today, currency, spent_minor, before_minor }: ExpenseOverview,
  t: TFunction<'expenses'>,
  language: string,
): string | null {
  if (before_minor === null) return null
  const change = spent_minor - before_minor
  if (Math.abs(change) < 100) return t('overview.same')
  const sum = moneyText(Math.abs(change), currency, language, { whole: true })
  if (month !== today.slice(0, 7)) {
    return t(change > 0 ? 'overview.more' : 'overview.less', { sum })
  }
  const before = shiftMonth(month, -1)
  const [year, number] = before.split('-').map(Number)
  const day = Math.min(
    Number(today.slice(8)),
    new Date(Date.UTC(year, number, 0)).getUTCDate(),
  )
  return t(change > 0 ? 'overview.moreByDay' : 'overview.lessByDay', {
    sum,
    day: dayMonthText(`${before}-${String(day).padStart(2, '0')}`, language),
  })
}

/** What waits for an answer, of any month. */
function Asked({ questions }: { questions: number }) {
  const { t } = useTranslation('expenses')
  const state = openedFrom(useLocation())
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-tone-container px-4 py-4 text-on-tone-container md:px-7">
      <p className="min-w-48 flex-1 font-semibold">
        {t('questions.count', { count: questions })}
        <small className="mt-0.5 block text-sm/5 font-normal">
          {t('questions.transfers')}
        </small>
      </p>
      <Button asChild>
        <Link to={QUESTIONS} state={state}>
          {t('questions.answer')}
        </Link>
      </Button>
    </section>
  )
}

function Categories({ data }: { data: ExpenseOverview }) {
  const { t } = useTranslation('expenses')
  return (
    <Block rows title={t('overview.categories')}>
      {data.categories.length === 0 ? (
        <p className="py-4 text-muted-foreground">{t('overview.nothing')}</p>
      ) : (
        data.categories.map((total) => (
          <CategoryTotal
            key={total.category_id ?? 'none'}
            total={total}
            data={data}
          />
        ))
      )}
    </Block>
  )
}

function CategoryTotal({
  total: { category_id: id, spent_minor: spent, limit_minor: limit },
  data: { month, currency, questions, spent_minor: all },
}: {
  total: ExpenseCategoryTotal
  data: ExpenseOverview
}) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const category = useCategories().of(id)
  const money = (minor: number) =>
    moneyText(minor, currency, language, { whole: true })
  const over = limit !== null && spent > limit
  const share = Math.max(0, spent) / Math.max(1, limit ?? all)
  let detail: string
  if (id === null && questions > 0) {
    detail = t('overview.waits')
  } else if (limit === null) {
    detail = t('overview.share', {
      share: new Intl.NumberFormat(language, {
        style: 'percent',
        maximumFractionDigits: 0,
      }).format(share),
    })
  } else if (over) {
    detail = t('overview.over', { sum: money(spent - limit) })
  } else {
    detail = t('overview.left', {
      sum: money(limit - spent),
      limit: money(limit),
    })
  }
  return (
    <RowLink
      to={categoryAddress(month, id)}
      icon={category?.icon ?? Tag}
      title={
        <span className="flex justify-between gap-3">
          <span className="min-w-0 break-words">
            {category?.name ?? t('category.none')}
          </span>
          <b className="shrink-0 font-semibold tabular-nums">{money(spent)}</b>
        </span>
      }
      detail={
        <>
          <span className={cn(over && 'text-destructive')}>{detail}</span>
          <span className="meter mt-1.5 block" data-over={over || undefined}>
            <i style={{ width: `${Math.min(1, share) * 100}%` }} />
          </span>
        </>
      }
      end={null}
    />
  )
}

function Days({ data }: { data: ExpenseOverview }) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const { days, month, currency } = data
  const money = (minor: number) =>
    moneyText(minor, currency, language, { whole: true })
  return (
    <Block title={t('overview.days')}>
      <MoneyBars
        label={t('overview.daysLabel', { month: monthText(month, language) })}
        most={t('overview.most', { sum: money(Math.max(0, ...days)) })}
        bars={days.map((value, index) => {
          const day = `${month}-${String(index + 1).padStart(2, '0')}`
          return {
            id: day,
            value,
            title: `${dayMonthText(day, language)}: ${money(value)}`,
          }
        })}
        names={['1', '15', String(days.length)]}
      />
    </Block>
  )
}

/** Up to a year, month by month; every bar opens its month. */
function Months({ data }: { data: ExpenseOverview }) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const { months, currency } = data
  const money = (minor: number) =>
    moneyText(minor, currency, language, { whole: true })
  // The middle one too, when there is room for it.
  const named = [
    0,
    ...(months.length > 4 ? [Math.floor((months.length - 1) / 2)] : []),
    months.length - 1,
  ]
  return (
    <Block title={t('overview.months')}>
      <MoneyBars
        label={t('overview.months')}
        most={t('overview.most', {
          sum: money(Math.max(0, ...months.map((one) => one.spent_minor))),
        })}
        bars={months.map(({ month, spent_minor }) => ({
          id: month,
          value: spent_minor,
          title: `${monthText(month, language)}: ${money(spent_minor)}`,
          to: monthAddress(month),
          current: month === data.month,
        }))}
        names={named.map((index) => shortMonth(months[index].month, language))}
      />
    </Block>
  )
}

function Recurring({ data }: { data: ExpenseOverview }) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const { of } = useCategories()
  if (data.recurring.length === 0) return null
  const sum = data.recurring.reduce((all, one) => all + one.amount_minor, 0)
  const money = (minor: number) => moneyText(minor, data.currency, language)
  return (
    <Block rows title={t('recurring.title', { sum: money(sum) })}>
      {data.recurring.map(
        ({ key, name, category_id, amount_minor, next_date }) => (
          <Row
            key={key}
            icon={of(category_id)?.icon ?? Tag}
            title={name}
            detail={t('recurring.next', {
              day: pastDayText(next_date, data.today, language),
            })}
            value={
              <b className="text-base font-semibold text-foreground">
                {money(amount_minor)}
              </b>
            }
          />
        ),
      )}
    </Block>
  )
}

function Latest({ data }: { data: ExpenseOverview }) {
  const { t, i18n } = useTranslation('expenses')
  const [open, setOpen] = useState<string | null>(null)
  const { month, today } = data
  const list = useListExpenseTransactions({ month, limit: LATEST, offset: 0 })
  if (list.isError) return null
  return (
    <>
      <Block
        rows
        title={t('overview.latest')}
        actions={
          <Button asChild variant="secondary">
            <Link to={`${TRANSACTIONS}?month=${month}`}>
              {t('overview.all')}
            </Link>
          </Button>
        }
      >
        {list.data ? (
          list.data.items.map((transaction) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              extra={recentDayText(transaction.date, today, i18n.language)}
              onOpen={() => setOpen(transaction.id)}
            />
          ))
        ) : (
          <Skeleton shape="rows" count={3} />
        )}
        {list.data?.total === 0 ? (
          <p className="py-4 text-muted-foreground">{t('overview.nothing')}</p>
        ) : null}
      </Block>
      {open ? (
        <TransactionSheet
          id={open}
          today={today}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  )
}
