import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

/** A notice on Today that stays until it is answered or closed. `error` stands inside. */
export function Banner({
  children,
  action,
  error,
  onClose,
}: {
  children: ReactNode
  action?: { label: string; pending?: boolean } & (
    { onSelect: () => void } | { to: string }
  )
  error?: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const look =
    'h-11 shrink-0 px-3 text-[0.9375rem] underline underline-offset-4 disabled:bg-transparent disabled:text-current'
  return (
    <aside className="flex items-center gap-1 rounded-xl bg-primary-container py-1.5 pr-1.5 pl-4 text-[0.9375rem]/5 text-on-primary-container">
      <div role="status" className="min-w-0 flex-1">
        <p>{children}</p>
        {error ? (
          <p role="alert" className="mt-1 text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      {action && 'to' in action ? (
        <Button asChild variant="ghost" className={look}>
          <Link to={action.to}>{action.label}</Link>
        </Button>
      ) : null}
      {action && 'onSelect' in action ? (
        <Button
          variant="ghost"
          className={look}
          pending={action.pending}
          onClick={action.onSelect}
        >
          {action.label}
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="icon"
        className="size-11 shrink-0"
        aria-label={t('common.close')}
        onClick={onClose}
      >
        <X />
      </Button>
    </aside>
  )
}
