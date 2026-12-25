import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { ArrowLeftRight, Plus, Tag, Undo2, type LucideIcon } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  getListExpenseRulesQueryOptions,
  useGetExpenseOverview,
  type ExpenseKind,
  type ExpenseRuleResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SearchField } from '@/components/SearchField'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { useOnline } from '@/pwa/online'
import { OVERVIEW, SETTINGS } from './addresses'
import { useCategories } from './categories'
import { RuleSheet } from './RuleSheet'
import { InnerPage } from './SectionPage'

const PAGE = 50
const ICONS: Record<ExpenseKind, LucideIcon> = {
  expense: Tag,
  income: Plus,
  refund: Undo2,
  transfer: ArrowLeftRight,
}

/** What the answers have taught: any of them can be changed or forgotten. */
export function RulesPage() {
  const { t } = useTranslation('expenses')
  const online = useOnline()
  const { of } = useCategories()
  const today = useGetExpenseOverview({}).data?.today
  const [search, setSearch] = useState('')
  const words = useDeferredValue(search.trim())
  const [pages, setPages] = useState(1)
  const [chosen, setChosen] = useState<ExpenseRuleResponse | null>(null)
  const lists = useQueries({
    queries: Array.from({ length: pages }, (_, index) =>
      getListExpenseRulesQueryOptions(
        {
          ...(words ? { q: words } : {}),
          limit: PAGE,
          offset: index * PAGE,
        },
        { query: { placeholderData: keepPreviousData } },
      ),
    ),
  })
  const [first] = lists
  const items = lists.flatMap(({ data }) => data?.items ?? [])
  const failed = lists.find(({ isError }) => isError)
  const isEmpty = !first.isPending && items.length === 0
  const notFound = isEmpty && search !== ''
  const about = ({ kind, category_id }: ExpenseRuleResponse) =>
    kind === 'transfer'
      ? t('rules.transfer')
      : (of(category_id)?.name ??
        t(kind === 'expense' ? 'category.none' : `kind.${kind}`))
  return (
    <InnerPage title={t('rules.title')} back={SETTINGS}>
      {failed ? (
        <LoadFailed
          error={failed.error}
          onRetry={() => void failed.refetch()}
        />
      ) : isEmpty && !notFound ? (
        <Summary
          art={<ChooseArt />}
          title={t('rules.empty')}
          text={t('rules.emptyText')}
        >
          <Button asChild>
            <Link to={OVERVIEW}>{t('questions.toOverview')}</Link>
          </Button>
        </Summary>
      ) : (
        <>
          <Block className={notFound ? 'bg-transparent pb-0' : undefined}>
            {notFound ? null : (
              <p className="text-muted-foreground">{t('rules.about')}</p>
            )}
            <SearchField
              key="search"
              label={t('rules.search')}
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPages(1)
              }}
            />
          </Block>
          {first.isPending ? (
            <PageLoading shape="rows" />
          ) : notFound ? (
            <Summary
              art={<ChooseArt />}
              title={t('list.notFound')}
              text={t('rules.nothing')}
            >
              <Button onClick={() => setSearch('')}>
                {t('list.clearSearch')}
              </Button>
            </Summary>
          ) : (
            <Block
              rows
              actions={
                (first.data?.total ?? 0) > items.length ? (
                  <Button
                    variant="secondary"
                    onClick={() => setPages(pages + 1)}
                  >
                    {t('list.more')}
                  </Button>
                ) : null
              }
            >
              {items.map((rule) => (
                <RowButton
                  key={rule.id}
                  icon={of(rule.category_id)?.icon ?? ICONS[rule.kind]}
                  title={rule.name}
                  detail={about(rule)}
                  disabled={!online}
                  aria-haspopup="dialog"
                  onClick={() => setChosen(rule)}
                />
              ))}
            </Block>
          )}
        </>
      )}
      {chosen && today ? (
        <RuleSheet
          key={chosen.id}
          rule={chosen}
          today={today}
          onClose={() => setChosen(null)}
        />
      ) : null}
    </InnerPage>
  )
}
