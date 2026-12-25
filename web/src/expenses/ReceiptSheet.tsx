import { LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { ApiError } from '@/api/http'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { ASSISTANT } from './addresses'
import { QrScanner } from './QrScanner'

/** Where a receipt is on its way in. An error has the link that was sent. */
export type ReceiptStep =
  'scan' | 'link' | 'reading' | 'noCode' | { error: unknown; url: string }

/** The operator cannot help with these: an assistant can. */
const UNREADABLE = ['receipt_link_unknown', 'validation_error']
/** The operator may answer later, an assistant answers now. */
const MISSING = ['receipt_missing', 'receipt_unavailable']

/** One window from the camera or a link to the answer; its content changes. */
export function ReceiptSheet({
  step,
  link,
  canScan,
  onStep,
  onLink,
  onSend,
  onPhoto,
}: {
  step: ReceiptStep
  link: string
  canScan: boolean
  onStep: (step: ReceiptStep | null) => void
  onLink: (link: string) => void
  onSend: (url: string) => void
  onPhoto: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const location = useLocation()
  const cancel = (
    <DialogClose asChild>
      <Button type="button" variant="ghost">
        {t('common.cancel')}
      </Button>
    </DialogClose>
  )
  let content
  if (step === 'scan') {
    content = <QrScanner onFound={onSend} onPhoto={onPhoto} />
  } else if (step === 'link') {
    content = (
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          if (link.trim()) onSend(link.trim())
        }}
      >
        <DialogTitle>{s('receipt.link')}</DialogTitle>
        <DialogDescription>{s('receipt.linkHow')}</DialogDescription>
        <Field
          autoFocus
          type="url"
          label={s('receipt.linkField')}
          value={link}
          autoComplete="off"
          onChange={({ target }) => onLink(target.value)}
        />
        <DialogFooter>
          <Button type="submit" disabled={!online || !link.trim()}>
            {s('receipt.add')}
          </Button>
          {cancel}
        </DialogFooter>
      </form>
    )
  } else if (step === 'reading') {
    content = (
      <>
        <DialogTitle>{s('receipt.reading')}</DialogTitle>
        <DialogDescription>{s('receipt.readingText')}</DialogDescription>
        <LoaderCircle
          aria-hidden="true"
          className="mx-auto my-6 size-10 animate-spin text-tone"
        />
      </>
    )
  } else {
    const error = step === 'noCode' ? null : step.error
    const code = error instanceof ApiError ? error.code : ''
    const isUnreadable = UNREADABLE.includes(code)
    const assistant = (
      <Button asChild variant={isUnreadable ? 'default' : 'secondary'}>
        <Link to={ASSISTANT} state={openedFrom(location)}>
          {s('receipt.toAssistant')}
        </Link>
      </Button>
    )
    content = (
      <>
        <DialogTitle>
          {s(
            step === 'noCode'
              ? 'receipt.noCode'
              : isUnreadable
                ? 'receipt.unreadable'
                : 'receipt.failed',
          )}
        </DialogTitle>
        <DialogDescription role="alert">
          {step === 'noCode'
            ? s('receipt.noCodeText')
            : isUnreadable
              ? s('receipt.only')
              : errorMessage(t, error)}
        </DialogDescription>
        <DialogFooter>
          {step === 'noCode' ? (
            <>
              <Button onClick={onPhoto}>{s('receipt.otherPhoto')}</Button>
              {canScan ? (
                <Button variant="secondary" onClick={() => onStep('scan')}>
                  {s('receipt.scan')}
                </Button>
              ) : null}
            </>
          ) : isUnreadable ? (
            <>
              {assistant}
              {link.trim() ? (
                <Button variant="secondary" onClick={() => onStep('link')}>
                  {s('receipt.fixLink')}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              <Button disabled={!online} onClick={() => onSend(step.url)}>
                {t('common.retry')}
              </Button>
              {MISSING.includes(code) ? assistant : null}
            </>
          )}
          {cancel}
        </DialogFooter>
      </>
    )
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // The operator answers within seconds, and the answer has to be seen.
        if (!open && step !== 'reading') onStep(null)
      }}
    >
      <DialogContent sheet>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">{content}</div>
      </DialogContent>
    </Dialog>
  )
}
