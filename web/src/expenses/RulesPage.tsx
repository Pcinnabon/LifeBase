import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListExpenseRulesQueryOptions,
  useDeleteExpenseRule,
  type ExpenseRuleResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SearchField } from '@/components/SearchField'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { SETTINGS } from './addresses'
import { useCategories } from './categories'
import { InnerPage } from './SectionPage'
import { useRefreshExpenses } from './useRefreshExpenses'

const PAGE = 50

/** What the section has learned from the answers; any of it can be forgotten. */
export function RulesPage() {
  const { t } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const { of } = useCategories()
  const [search, setSearch] = useState('')
  const words = useDeferredValue(search.trim())
  const [pages, setPages] = useState(1)
  const [chosen, setChosen] = useState<ExpenseRuleResponse | null>(null)
  const [open, setOpen] = useState(false)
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
  const forget = useDeleteExpenseRule({
    mutation: {
      onSuccess: () => {
        setOpen(false)
        return refresh()
      },
    },
  })
  return (
    <InnerPage title={t('rules.title')} back={SETTINGS}>
      <Block>
        <p className="text-muted-foreground">{t('rules.about')}</p>
        <SearchField
          label={t('rules.search')}
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPages(1)
          }}
        />
      </Block>
      {failed ? (
        <LoadFailed
          error={failed.error}
          onRetry={() => void failed.refetch()}
        />
      ) : first.isPending ? (
        <PageLoading shape="rows" />
      ) : items.length === 0 ? (
        <Block>
          <p className="py-6 text-center text-muted-foreground">
            {t(words ? 'list.notFound' : 'rules.empty')}
          </p>
        </Block>
      ) : (
        <Block rows>
          {items.map((rule) => {
            const category = of(rule.category_id)
            return (
              <RowButton
                key={rule.id}
                icon={category?.icon}
                title={rule.name}
                detail={category?.name ?? t(`kind.${rule.kind}`)}
                disabled={!online}
                aria-haspopup="dialog"
                onClick={() => {
                  forget.reset()
                  setChosen(rule)
                  setOpen(true)
                }}
              />
            )
          })}
        </Block>
      )}
      {(first.data?.total ?? 0) > items.length && items.length > 0 ? (
        <Button
          variant="secondary"
          className="mx-4 md:mx-0"
          onClick={() => setPages(pages + 1)}
        >
          {t('list.more')}
        </Button>
      ) : null}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('rules.forgetTitle', { name: chosen?.name ?? '' })}
        text={t('rules.forgetText')}
        confirm={t('rules.forget')}
        pending={forget.isPending}
        error={forget.error}
        onConfirm={() => {
          if (chosen) forget.mutate({ ruleId: chosen.id })
        }}
      />
    </InnerPage>
  )
}
