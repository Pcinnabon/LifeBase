import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  getListStorageRulesQueryOptions,
  useDeleteStorageRule,
  type StorageRuleResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ShelfArt } from '@/illustrations/ShelfArt'
import { useOnline } from '@/pwa/online'
import { OVERVIEW, SETTINGS } from './addresses'
import { InnerPage } from './SectionPage'
import { usePages } from './usePages'
import { useRefreshStorage } from './useRefreshStorage'

const PAGE = 50

/** What the section has learned from the answers about receipts. */
export function RulesPage() {
  const { t } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [chosen, choose] = useState<StorageRuleResponse | null>(null)
  const { first, items, left, failed, showMore } = usePages(PAGE, (part) =>
    getListStorageRulesQueryOptions(part),
  )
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
        <Summary
          art={<ShelfArt />}
          title={t('rules.empty')}
          text={t('rules.emptyText')}
        >
          <Button asChild>
            <Link to={OVERVIEW}>{t('rules.toOverview')}</Link>
          </Button>
        </Summary>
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
      {left > 0 ? (
        <Button variant="secondary" className="mx-4 md:mx-0" onClick={showMore}>
          {t('home.more', { left })}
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
