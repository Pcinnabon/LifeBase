import { Barcode, PencilLine } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { useCurrentUser } from '@/auth/session'
import { RowButton, RowLink } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { openedFrom } from '@/layout/goBack'
import { SCAN } from './addresses'
import { ItemForm } from './ItemForm'

/** Bar codes or typing, for what no receipt can bring. */
export function AddItems() {
  const { t } = useTranslation('storage')
  const { enabled_sections: enabled } = useCurrentUser()
  const state = openedFrom(useLocation())
  const [open, setOpen] = useState<'ways' | 'form' | null>(null)
  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => setOpen('ways')}>
        {t('home.addMany')}
      </Button>
      {open === 'ways' ? (
        <Dialog open onOpenChange={() => setOpen(null)}>
          <DialogContent sheet showCloseButton aria-describedby={undefined}>
            <DialogTitle className="pr-10">{t('home.addMany')}</DialogTitle>
            {enabled.includes('expenses') ? (
              <p>{t('home.fromReceipts')}</p>
            ) : null}
            <div className="divide-y divide-(--outline-variant)">
              <RowLink
                to={SCAN}
                state={state}
                icon={Barcode}
                title={t('home.scan')}
                detail={t('home.scanText')}
              />
              <RowButton
                icon={PencilLine}
                title={t('home.type')}
                detail={t('home.typeText')}
                aria-haspopup="dialog"
                onClick={() => setOpen('form')}
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
      {open === 'form' ? <ItemForm onClose={() => setOpen(null)} /> : null}
    </>
  )
}
