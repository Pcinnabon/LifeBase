import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Block } from '@/components/Block'
import { cn } from '@/lib/utils'

/** Rows that are done with: their name and number, and the rows themselves on a tap. */
export function FoldedBlock({
  title,
  count,
  children,
}: {
  title: string
  count: number
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <Block rows>
      <button
        type="button"
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 text-left font-medium text-muted-foreground outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus"
        onClick={() => setOpen(!open)}
      >
        <span className="flex-1">{title}</span>
        <span className="tabular-nums">{count}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-5 shrink-0 transition-[rotate] duration-(--duration-fast)',
            open && 'rotate-180',
          )}
        />
      </button>
      {open ? children : null}
    </Block>
  )
}
