import { Minus, Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RowButton } from '@/components/Block'
import { Button } from '@/components/ui/button'

/** A thing that comes into the storage and how much of it: a tap on it says it exactly,
 * the buttons change it by one. The last one is taken away by the bin. */
export function AmountRow({
  name,
  detail,
  value,
  removeLabel,
  onOpen,
  onLess,
  onMore,
  onRemove,
}: {
  name: string
  detail: string
  value: ReactNode
  removeLabel: string
  onOpen: () => void
  /** Without it the bin stands here. */
  onLess?: () => void
  onMore?: () => void
  onRemove: () => void
}) {
  const { t } = useTranslation('storage')
  return (
    <div className="flex items-center gap-1">
      <RowButton
        className="min-w-0 flex-1"
        title={name}
        detail={detail}
        value={value}
        end={null}
        aria-haspopup="dialog"
        onClick={onOpen}
      />
      <Button
        variant="ghost"
        size="icon"
        className={onMore ? undefined : '-mr-3'}
        aria-label={onLess ? t('scan.fewer', { name }) : removeLabel}
        onClick={onLess ?? onRemove}
      >
        {onLess ? <Minus /> : <Trash2 />}
      </Button>
      {onMore ? (
        <Button
          variant="ghost"
          size="icon"
          className="-mr-3"
          aria-label={t('scan.more', { name })}
          onClick={onMore}
        >
          <Plus />
        </Button>
      ) : null}
    </div>
  )
}
