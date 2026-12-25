import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import {
  getListExpenseTransactionsQueryOptions,
  useGetExpenseOverview,
  type ExpenseOverview,
  type ExpenseKind,
  type ExpenseTransactionResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SearchField } from '@/components/SearchField'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { dayMonthText, sentence } from '@/workouts/format'
import { ChipChoice } from './ChipChoice'
import { weekdayText } from './days'
import { useCategories } from './categories'
import { EmptyMonth } from './EmptyMonth'
import { askedMonth } from './money'
import { MonthSwitch } from './MonthSwitch'
import { SectionPage } from './SectionPage'
import { TransactionRow } from './TransactionRow'
import { TransactionSheet } from './TransactionSheet'

const PAGE = 50
const KINDS = ['all', 'expense', 'income', 'transfer'] as const
type Shown = (typeof KINDS)[number]

/** Every operation of a month by day. A search looks through all months. */
export function TransactionsPage() {
  const overview = useGetExpenseOverview({})
  return (
    <SectionPage tab="transactions">
      {overview.data ? (
        <Transactions overview={overview.data} />
      ) : overview.isError ? (
        <LoadFailed
          error={overview.error}
          onRetry={() => void overview.refetch()}
        />
      ) : (
        <PageLoading shape="rows" />
      )}
    </SectionPage>
  )
}

function Transactions({ overview }: { overview: ExpenseOverview }) {
  const { today } = overview
  const { t } = useTranslation('expenses')
  const { items: categories } = useCategories()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const words = useDeferredValue(search.trim())
  const [pages, setPages] = useState(1)
  const [open, setOpen] = useState<string | null>(null)
  const thisMonth = today.slice(0, 7)
  const month = askedMonth(params.get('month')) ?? thisMonth
  const category = params.get('category')
  const kind = KINDS.find((known) => known === params.get('kind')) ?? 'all'
  const show = (next: {
    month?: string
    category?: string | null
    kind?: Shown
  }) => {
    const chosen = { month, category, kind, ...next }
    setPages(1)
    setParams(
      {
        ...(chosen.month === thisMonth ? {} : { month: chosen.month }),
        ...(chosen.category ? { category: chosen.category } : {}),
        ...(chosen.kind === 'all' ? {} : { kind: chosen.kind }),
      },
      { replace: true, preventScrollReset: true },
    )
  }
  const asked: ExpenseKind | undefined = kind === 'all' ? undefined : kind
  const lists = useQueries({
    queries: Array.from({ length: pages }, (_, index) =>
      getListExpenseTransactionsQueryOptions(
        {
          ...(words ? { q: words } : { month }),
          ...(category === 'none'
            ? { without_category: true }
            : category
              ? { category_id: category }
              : {}),
          ...(asked ? { kind: asked } : {}),
          limit: PAGE,
          offset: index * PAGE,
        },
        { query: { placeholderData: keepPreviousData } },
      ),
    ),
  })
  const [first] = lists
  const items = lists.flatMap(({ data }) => data?.items ?? [])
  const total = first.data?.total ?? 0
  const failed = lists.find(({ isError }) => isError)
  if (failed) {
    return (
      <LoadFailed error={failed.error} onRetry={() => void failed.refetch()} />
    )
  }
  const isEmpty = !first.isPending && items.length === 0
  const filtered = category !== null || kind !== 'all'
  if (isEmpty && !search && !filtered) {
    return (
      <EmptyMonth
        overview={overview}
        month={month}
        onMonth={(value) => show({ month: value })}
      />
    )
  }
  const notFound = isEmpty && words !== ''
  return (
    <>
      <Block className={notFound ? 'bg-transparent pb-0' : 'gap-3'}>
        <SearchField
          label={t('list.search')}
          value={search}
          hint={words && !notFound ? t('list.everywhere') : undefined}
          onChange={(value) => {
            setSearch(value)
            setPages(1)
          }}
        />
        {words ? null : (
          <MonthSwitch
            month={month}
            last={thisMonth}
            onChange={(value) => show({ month: value })}
          />
        )}
        {notFound ? null : (
          <>
            <ChipChoice
              label={t('fields.kind')}
              options={KINDS.map((value) => ({
                value,
                label: t(`list.${value}`),
              }))}
              value={kind}
              onChange={(value) => show({ kind: value })}
            />
            <div className="relative">
              <Label
                htmlFor="expense-category"
                className="pointer-events-none absolute top-2 left-0 z-1"
              >
                {t('fields.category')}
              </Label>
              <NativeSelect
                id="expense-category"
                className="w-full pt-6"
                value={category ?? ''}
                onChange={({ target }) =>
                  show({ category: target.value || null })
                }
              >
                <NativeSelectOption value="">
                  {t('list.any')}
                </NativeSelectOption>
                {categories.map(({ id, name }) => (
                  <NativeSelectOption key={id} value={id}>
                    {name}
                  </NativeSelectOption>
                ))}
                <NativeSelectOption value="none">
                  {t('category.none')}
                </NativeSelectOption>
              </NativeSelect>
            </div>
          </>
        )}
      </Block>
      {first.isPending ? (
        <PageLoading shape="rows" />
      ) : isEmpty ? (
        <Summary
          art={<ChooseArt />}
          title={t('list.notFound')}
          text={t(words ? 'list.notFoundText' : 'list.noneText')}
        >
          <Button
            onClick={() => {
              setSearch('')
              show({ category: null, kind: 'all' })
            }}
          >
            {t('list.clear')}
          </Button>
        </Summary>
      ) : (
        byDay(items).map(([day, rows]) => (
          <Day key={day} day={day} rows={rows} onOpen={setOpen} />
        ))
      )}
      {total > items.length && items.length > 0 ? (
        <Button
          variant="secondary"
          className="mx-4 md:mx-0"
          onClick={() => setPages(pages + 1)}
        >
          {t('list.more')}
        </Button>
      ) : null}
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

function byDay(items: ExpenseTransactionResponse[]) {
  const days = new Map<string, ExpenseTransactionResponse[]>()
  for (const item of items) {
    const rows = days.get(item.date)
    if (rows) rows.push(item)
    else days.set(item.date, [item])
  }
  return [...days]
}

function Day({
  day,
  rows,
  onOpen,
}: {
  day: string
  rows: ExpenseTransactionResponse[]
  onOpen: (id: string) => void
}) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const title = t('list.day', {
    day: dayMonthText(day, language),
    weekday: weekdayText(day, language),
  })
  return (
    <Block rows title={sentence(title, language)}>
      {rows.map((transaction) => (
        <TransactionRow
          key={transaction.id}
          transaction={transaction}
          onOpen={() => onOpen(transaction.id)}
        />
      ))}
    </Block>
  )
}
