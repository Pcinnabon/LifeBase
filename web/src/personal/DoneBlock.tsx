import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import type { ErrandResponse } from '@/api/generated'
import { Block, RowLink } from '@/components/Block'
import { Checkbox } from '@/components/ui/checkbox'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { errandAddress } from './addresses'
import type { useFinish } from './useFinish'

/** What was ticked off today: it stays at the end of the list, and the tick can be taken
 * off again. */
export function DoneBlock({
  errands,
  finishing: { reopen, reopeningId },
}: {
  errands: ErrandResponse[]
  finishing: ReturnType<typeof useFinish>
}) {
  const { t } = useTranslation('personal')
  const online = useOnline()
  const state = openedFrom(useLocation())
  if (errands.length === 0) return null
  return (
    <Block rows title={t('today.done')}>
      {errands.map((errand) => {
        const { id, title, labels, person, owner, closed_by: by } = errand
        // What a friend has done only the friend takes back.
        const own = person === null || owner !== null
        const opening = reopeningId === id
        return (
          <div key={id} className="flex items-center gap-4">
            <Checkbox
              aria-label={t('row.reopen', { title })}
              checked={!opening}
              disabled={!online || !own || opening}
              onCheckedChange={() => reopen(errand)}
            />
            <RowLink
              to={errandAddress(id)}
              state={state}
              end={null}
              title={
                <span className="text-muted-foreground line-through">
                  {title}
                </span>
              }
              detail={
                [
                  labels.map(({ name }) => name).join(', '),
                  own ? null : by?.display_name,
                ]
                  .filter(Boolean)
                  .join(' · ') || null
              }
            />
          </div>
        )
      })}
    </Block>
  )
}
