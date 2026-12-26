import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useGetStorageOverview,
  useImportStorageReceipts,
  type StorageOverview,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { ShelfArt } from '@/illustrations/ShelfArt'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { expenses } from '@/sections'
import { AddItems } from './AddItems'
import { useRefreshStorage } from './useRefreshStorage'

/** A page about what is at home; while there is nothing, the way to begin. */
export function WithOverview({
  children,
}: {
  children: (data: StorageOverview) => ReactNode
}) {
  const overview = useGetStorageOverview()
  const { data } = overview
  if (data) return data.empty ? <FirstUse /> : children(data)
  return overview.isError ? (
    <LoadFailed
      error={overview.error}
      onRetry={() => void overview.refetch()}
    />
  ) : (
    <PageLoading shape="rows" />
  )
}

/** The way to add a receipt, for whoever has Expenses. */
export function ReceiptLink({
  variant,
}: {
  variant?: ComponentProps<typeof Button>['variant']
}) {
  const { t } = useTranslation('storage')
  const { enabled_sections: enabled } = useCurrentUser()
  const state = openedFrom(useLocation())
  if (!enabled.includes('expenses')) return null
  return (
    <Button asChild variant={variant}>
      <Link to={`${expenses.path}/add`} state={state}>
        {t('home.receipt')}
      </Link>
    </Button>
  )
}

function FirstUse() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const { enabled_sections: enabled } = useCurrentUser()
  const take = useImportStorageReceipts({
    mutation: {
      onSuccess: ({ receipts }) => {
        showToast({
          text: receipts
            ? s('first.imported', { count: receipts })
            : s('first.noReceipts'),
          section: 'storage',
        })
        return refresh()
      },
    },
  })
  return (
    <>
      <Summary
        art={<ShelfArt />}
        title={s('first.title')}
        text={s('first.text')}
      >
        {online ? (
          <>
            <AddItems />
            {enabled.includes('expenses') ? (
              <Button
                variant="secondary"
                pending={take.isPending}
                onClick={() => take.mutate({ data: { days: 7 } })}
              >
                {s('first.import')}
              </Button>
            ) : null}
            {take.error ? (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage(t, take.error)}
              </p>
            ) : null}
          </>
        ) : null}
      </Summary>
    </>
  )
}
