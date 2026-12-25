import { keepPreviousData } from '@tanstack/react-query'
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
import { askedMonth, moneyText, monthText } from './money'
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
          {t('assistant.open')}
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
  const state = openedFrom(useLocation())
  const { month, today, currency, questions } = data
  const money = (minor: number, signed = false) =>
    moneyText(minor, currency, language, { whole: true, signed })
  return (
    <>
      <Block>
        <MonthSwitch
          month={month}
          last={today.slice(0, 7)}
          onChange={onMonth}
        />
        <Lead title={money(data.spent_minor)}>
          <Compared data={data} />
          {data.income_minor > 0 ? (
            <span className="block">
              {t('overview.income', { sum: money(data.income_minor) })}
            </span>
          ) : null}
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
      {questions > 0 ? (
        <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-tone-container px-4 py-4 text-on-tone-container md:px-7">
          <p className="min-w-48 flex-1 font-semibold">
            {t('questions.count', { count: questions })}
            <small className="mt-0.5 block text-sm/5 font-normal">
              {t('questions.once')}
            </small>
          </p>
          <Button asChild>
            <Link to={QUESTIONS} state={state}>
              {t('questions.answer')}
            </Link>
          </Button>
        </section>
      ) : null}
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
function Compared({ data }: { data: ExpenseOverview }) {
  const { t, i18n } = useTranslation('expenses')
  if (data.before_minor === null) return null
  const change = data.spent_minor - data.before_minor
  const sum = moneyText(Math.abs(change), data.currency, i18n.language, {
    whole: true,
  })
  const going = data.month === data.today.slice(0, 7)
  return (
    <span className="block">
      {Math.abs(change) < 100
        ? t('overview.same')
        : t(
            change > 0
              ? going
                ? 'overview.moreByDay'
                : 'overview.more'
              : going
                ? 'overview.lessByDay'
                : 'overview.less',
            { sum },
          )}
    </span>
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
  data: { month, currency, spent_minor: all },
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
  if (limit === null) {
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
      icon={category?.icon}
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
  const short = (month: string) =>
    new Intl.DateTimeFormat(language, {
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(`${month}-01T00:00:00Z`))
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
        names={[short(months[0].month), short(months[months.length - 1].month)]}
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
            icon={of(category_id)?.icon}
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
              extra={pastDayText(transaction.date, today, i18n.language)}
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
