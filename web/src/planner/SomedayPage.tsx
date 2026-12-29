import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListSomedayPlanItems } from '@/api/generated'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { DoneArt } from '@/illustrations/DoneArt'
import { useOnline } from '@/pwa/online'
import { ItemCard } from './ItemCard'
import { ItemSheet } from './ItemSheet'
import { PlanPage } from './PlanPage'
import { useItemActions } from './useItemActions'

const PAGE = 50
/** The most one request may ask for. */
const MOST = 100

/** Items without a day, the important ones first. They wait here for free time. */
export function SomedayPage() {
  const { t } = useTranslation('planner')
  const online = useOnline()
  const actions = useItemActions()
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<string | null>(null)
  const list = useListSomedayPlanItems({ limit })
  const items = list.data?.items ?? []
  const shown = items.find(({ id }) => id === open)
  return (
    <PlanPage tab="someday" title={t('tabs.someday')}>
      {!list.data ? (
        list.isError ? (
          <LoadFailed error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <PageLoading shape="rows" />
        )
      ) : items.length === 0 ? (
        <Summary
          art={<DoneArt />}
          title={t('someday.empty')}
          text={t('someday.emptyText')}
        />
      ) : (
        <Block>
          <p className="text-sm/5 text-muted-foreground">{t('someday.text')}</p>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                busy={actions.pending}
                onOpen={() => setOpen(item.id)}
                onToggle={online ? () => actions.finish(item) : undefined}
              />
            ))}
          </div>
          {list.data.total > items.length && limit < MOST ? (
            <Button variant="secondary" onClick={() => setLimit(MOST)}>
              {t('someday.more')}
            </Button>
          ) : null}
        </Block>
      )}
      {shown ? <ItemSheet item={shown} onClose={() => setOpen(null)} /> : null}
    </PlanPage>
  )
}
