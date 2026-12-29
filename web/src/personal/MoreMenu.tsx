import { EllipsisVertical, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { RowButton } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

export interface MoreAction {
  icon: LucideIcon
  title: string
  detail?: string
  onSelect: () => void
}

/** What is done rarely with the thing on the page: behind three dots in the bar. */
export function MoreMenu({
  label,
  title,
  actions,
}: {
  /** What the button says to a screen reader. */
  label: string
  title: string
  actions: MoreAction[]
}) {
  const [open, setOpen] = useState(false)
  if (actions.length === 0) return null
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <EllipsisVertical />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent sheet aria-describedby={undefined}>
          <DialogTitle>{title}</DialogTitle>
          <div className="grid divide-y divide-(--outline-variant)">
            {actions.map(({ onSelect, ...row }) => (
              <RowButton
                key={row.title}
                plain
                end={null}
                {...row}
                onClick={() => {
                  setOpen(false)
                  onSelect()
                }}
              />
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
