import * as React from 'react'
import { EllipsisIcon, PencilIcon, Share2Icon, Trash2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Block, Page, PageHeader, Specimen } from '../parts'

function DialogDemo() {
  const { t } = useTranslation('showcase')
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => setOpen(true)}
      >
        {t('overlays.dialog.open')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{t('overlays.dialog.heading')}</DialogTitle>
          <DialogDescription>{t('overlays.dialog.text')}</DialogDescription>
          <DialogFooter>
            <Button onClick={() => setOpen(false)}>
              {t('overlays.dialog.confirm')}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('overlays.dialog.cancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function ConfirmDemo() {
  const { t } = useTranslation('showcase')
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button
        variant="destructive"
        className="self-start"
        onClick={() => setOpen(true)}
      >
        <Trash2Icon />
        {t('overlays.confirm.open')}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('overlays.confirm.heading')}
        text={t('overlays.confirm.text')}
        confirm={t('overlays.confirm.action')}
        pending={false}
        error={null}
        onConfirm={() => setOpen(false)}
      />
    </>
  )
}

function SheetDemo() {
  const { t } = useTranslation('showcase')
  const lines = t('overlays.sheet.lines', { returnObjects: true })
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" className="self-start">
          {t('overlays.sheet.open')}
        </Button>
      </DialogTrigger>
      <DialogContent sheet data-section="watchlist">
        <DialogHeader>
          <DialogTitle>{t('overlays.sheet.heading')}</DialogTitle>
          <DialogDescription>{t('overlays.sheet.meta')}</DialogDescription>
        </DialogHeader>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <DialogFooter>
          <DialogClose asChild>
            <Button>{t('overlays.sheet.action')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MenuDemo() {
  const { t } = useTranslation('showcase')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          aria-label={t('overlays.menu.open')}
        >
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem>
          <PencilIcon />
          {t('overlays.menu.edit')}
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Share2Icon />
          {t('overlays.menu.share')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">
          <Trash2Icon />
          {t('overlays.menu.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function OverlaysPage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader title={t('overlays.title')} intro={t('overlays.intro')} />
      <div className="grid gap-x-3 gap-y-10 lg:grid-cols-2">
        <Block
          title={t('overlays.dialog.title')}
          note={t('overlays.dialog.note')}
        >
          <Specimen>
            <DialogDemo />
          </Specimen>
        </Block>
        <Block
          title={t('overlays.confirm.title')}
          note={t('overlays.confirm.note')}
        >
          <Specimen>
            <ConfirmDemo />
          </Specimen>
        </Block>
        <Block
          title={t('overlays.sheet.title')}
          note={t('overlays.sheet.note')}
        >
          <Specimen data-section="watchlist">
            <SheetDemo />
          </Specimen>
        </Block>
        <Block title={t('overlays.menu.title')} note={t('overlays.menu.note')}>
          <Specimen>
            <MenuDemo />
          </Specimen>
        </Block>
      </div>
    </Page>
  )
}
