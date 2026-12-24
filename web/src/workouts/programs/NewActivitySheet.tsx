import { Library, Pencil, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { RowLink } from '@/components/Block'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { openedFrom } from '@/layout/goBack'
import { NEW_BY_ASSISTANT, NEW_EDITOR, SAMPLES } from '../addresses'

const WAYS = [
  ['assistant', Sparkles, NEW_BY_ASSISTANT],
  ['samples', Library, SAMPLES],
  ['scratch', Pencil, NEW_EDITOR],
] as const

/** The three ways to a new activity. */
export function NewActivitySheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const location = useLocation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{s('add.title')}</DialogTitle>
        <div className="divide-y divide-(--outline-variant)">
          {WAYS.map(([way, icon, to]) => (
            <RowLink
              key={way}
              icon={icon}
              title={s(`add.${way}`)}
              detail={s(`add.${way}Text`)}
              to={to}
              state={openedFrom(location)}
            />
          ))}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
