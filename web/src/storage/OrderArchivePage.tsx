import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListStorageOrdersQueryOptions,
  type StorageOrderResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ShelfArt } from '@/illustrations/ShelfArt'
import { pastDayText } from '@/workouts/format'
import { ORDERS } from './addresses'
import { OrderSheet } from './OrderSheet'
import { hostOf } from './orders'
import { InnerPage } from './SectionPage'
import { usePages } from './usePages'

const PAGE = 50

/** What has come, the latest first: to see where something was bought, or to take a
 * mistake back. */
export function OrderArchivePage() {
  const { t } = useTranslation('storage')
  const { first, items, total, left, showMore } = usePages(PAGE, (part) =>
    getListStorageOrdersQueryOptions({ state: 'received', ...part }),
  )
  return (
    <InnerPage title={t('orders.archive')} back={ORDERS}>
      {!first.data ? (
        first.isError ? (
          <LoadFailed
            error={first.error}
            onRetry={() => void first.refetch()}
          />
        ) : (
          <PageLoading shape="rows" />
        )
      ) : total === 0 ? (
        <Summary art={<ShelfArt />} title={t('orders.archiveEmpty')} />
      ) : (
        <Block
          rows
          actions={
            left > 0 ? (
              <Button variant="secondary" onClick={showMore}>
                {t('home.more', { left })}
              </Button>
            ) : null
          }
        >
          {items.map((order) => (
            <Archived
              key={order.id}
              order={order}
              today={first.data?.today ?? ''}
            />
          ))}
        </Block>
      )}
    </InnerPage>
  )
}

function Archived({
  order,
  today,
}: {
  order: StorageOrderResponse
  today: string
}) {
  const { i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const { name, note, url, received_on: day } = order
  return (
    <>
      <RowButton
        title={name}
        detail={[
          day ? pastDayText(day, today, i18n.language) : null,
          note,
          hostOf(url),
        ]
          .filter(Boolean)
          .join(' · ')}
        end={null}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      {open ? (
        <OrderSheet order={order} onClose={() => setOpen(false)} />
      ) : null}
    </>
  )
}
