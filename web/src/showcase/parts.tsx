import * as React from 'react'
import { RotateCcwIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'

/* Building blocks of the showcase's pages. */

/** The page's title and a short introduction. */
export function PageHeader({ title, intro }: { title: string; intro: string }) {
  return (
    <header className="flex max-w-2xl flex-col gap-2">
      <h1 className="font-heading text-2xl font-bold">{title}</h1>
      <p className="text-muted-foreground">{intro}</p>
    </header>
  )
}

/** A titled part of a page. */
export function Block({
  title,
  note,
  children,
  className,
}: {
  title: string
  note?: string
  children?: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn('flex flex-col gap-3', className)}>
      <div className="flex max-w-2xl flex-col gap-1">
        <h2 className="font-heading text-lg font-bold">{title}</h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  )
}

/** A card holding examples, optionally in a section's tone. */
export function Specimen({
  label,
  children,
  className,
  ...props
}: {
  label?: string
  children: React.ReactNode
} & React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4',
        className,
      )}
      {...props}
    >
      {label && (
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
      )}
      {children}
    </div>
  )
}

/** The stack of blocks a page is made of. */
export function Page({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-10">{children}</div>
}

/** Plays a motion again: remounts what it wraps. */
export function Replayable({
  children,
}: {
  children: (round: number) => React.ReactNode
}) {
  const { t } = useTranslation('showcase')
  const [round, setRound] = React.useState(0)
  return (
    <>
      {children(round)}
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        onClick={() => setRound(round + 1)}
      >
        <RotateCcwIcon />
        {t('common.replay')}
      </Button>
    </>
  )
}
