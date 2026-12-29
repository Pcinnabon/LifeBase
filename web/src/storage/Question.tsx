import { useTranslation } from 'react-i18next'
import { useCheckStockItem, type StockItemResponse } from '@/api/generated'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { habitText } from './habit'
import { goneText } from './gone'
import { useRefreshStorage } from './useRefreshStorage'

const ANSWERS = ['there_is', 'run_out', 'not_needed'] as const

/** It was not bought for longer than usual: is there still some? Only the member knows. */
export function Question({
  item,
  today,
  named = true,
}: {
  item: StockItemResponse
  today: string
  /** False in the card of the item, which has its name already. */
  named?: boolean
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const check = useCheckStockItem({
    mutation: {
      onSuccess: (changed, { data: { answer } }) => {
        showToast({
          text:
            answer === 'run_out'
              ? goneText(changed, s)
              : s(answer === 'there_is' ? 'check.later' : 'check.never'),
          section: 'storage',
        })
        return refresh()
      },
    },
  })
  const habit = habitText(item, today, s, i18n.language)
  return (
    <div
      role="group"
      aria-label={item.name}
      className={cn('grid gap-3', named && 'py-3')}
    >
      <div>
        {named ? <p className="font-semibold">{item.name}</p> : null}
        <p className="text-sm/5 text-muted-foreground">
          {[habit, s('check.any')].filter(Boolean).join(' ')}
        </p>
      </div>
      {check.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, check.error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {ANSWERS.map((answer) => (
          <Button
            key={answer}
            variant={answer === 'not_needed' ? 'ghost' : 'secondary'}
            size="sm"
            disabled={!online || check.isPending}
            onClick={() => check.mutate({ itemId: item.id, data: { answer } })}
          >
            {s(`check.${answer}`)}
          </Button>
        ))}
      </div>
    </div>
  )
}
