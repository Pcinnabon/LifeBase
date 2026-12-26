import { useQueries } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListStorageRulesQueryOptions,
  useDeleteStorageRule,
  type StorageRuleResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { SETTINGS } from './addresses'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'

const PAGE = 50

/** What the section has learned from the answers about receipts. */
export function RulesPage() {
  const { t } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [pages, setPages] = useState(1)
  const [chosen, choose] = useState<StorageRuleResponse | null>(null)
  const lists = useQueries({
    queries: Array.from({ length: pages }, (_, index) =>
      getListStorageRulesQueryOptions({ limit: PAGE, offset: index * PAGE }),
    ),
  })
  const [first] = lists
  const items = lists.flatMap(({ data }) => data?.items ?? [])
  const failed = lists.find(({ isError }) => isError)
  const forget = useDeleteStorageRule({
    mutation: {
      onSuccess: () => {
        choose(null)
        return refresh()
      },
    },
  })
  return (
    <InnerPage title={t('rules.title')} back={SETTINGS}>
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
            {t('rules.empty')}
          </p>
        </Block>
      ) : (
        <Block rows>
          {items.map((rule) => (
            <RowButton
              key={rule.id}
              title={rule.name}
              detail={rule.item_name ?? t('rules.skip')}
              disabled={!online}
              aria-haspopup="dialog"
              onClick={() => {
                forget.reset()
                choose(rule)
              }}
            />
          ))}
        </Block>
      )}
      {(first.data?.total ?? 0) > items.length && items.length > 0 ? (
        <Button
          variant="secondary"
          className="mx-4 md:mx-0"
          onClick={() => setPages(pages + 1)}
        >
          {t('home.more')}
        </Button>
      ) : null}
      <ConfirmDialog
        open={chosen !== null}
        onOpenChange={() => choose(null)}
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
