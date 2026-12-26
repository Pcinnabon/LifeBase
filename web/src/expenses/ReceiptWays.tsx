import { ImageUp, Link2, ScanQrCode, Sparkles } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { useAddExpenseReceipt } from '@/api/generated'
import { ApiError } from '@/api/http'
import { Block, RowButton, RowLink } from '@/components/Block'
import { showToast } from '@/components/toastStore'
import { errorMessage } from '@/i18n/errors'
import { openedFrom, openerOf } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { ASSISTANT, monthTransactions } from './addresses'
import { HiddenFile } from '@/components/HiddenFile'
import { moneyText } from './money'
import { ReceiptSheet, type ReceiptStep } from './ReceiptSheet'
import { TransactionSheet } from './TransactionSheet'
import { useRefreshExpenses } from './useRefreshExpenses'

/** The scanner of Storage passes on the link of a receipt it has met. */
function receiptOf(state: unknown): string {
  return typeof state === 'object' &&
    state !== null &&
    'receipt' in state &&
    typeof state.receipt === 'string'
    ? state.receipt
    : ''
}

/** The ways to add a receipt. What comes of it is never shown here: a receipt that is in
 * says so in a message, one that is not explains itself in the window. */
export function ReceiptWays({ today }: { today: string }) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const online = useOnline()
  const navigate = useNavigate()
  const location = useLocation()
  const refresh = useRefreshExpenses()
  const file = useRef<HTMLInputElement>(null)
  // The scanner of Storage has met a receipt: the member has said "add it" there.
  const [link, setLink] = useState(() => receiptOf(location.state))
  const [step, setStep] = useState<ReceiptStep | null>(null)
  // The purchase of a receipt that has just been added.
  const [opened, setOpened] = useState<string | null>(null)
  // The member can leave the page before the operator answers.
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
    }
  }, [])
  const add = useAddExpenseReceipt({
    mutation: {
      onSuccess: ({
        receipt: { seller, date, total_minor, currency, transaction_id },
      }) => {
        setStep(null)
        setLink('')
        showToast({
          text: s('receipt.added', {
            seller,
            sum: moneyText(total_minor, currency, i18n.language),
          }),
          section: 'expenses',
          action: {
            label: s('receipt.see'),
            onSelect: () => {
              if (isHere.current) setOpened(transaction_id)
              else void navigate(monthTransactions(date.slice(0, 7)))
            },
          },
        })
        return refresh()
      },
      onError: (error, { data: { url } }) => {
        const isKnown =
          error instanceof ApiError && error.code === 'receipt_exists'
        if (isKnown || !isHere.current) {
          setStep(null)
          // There is nothing to decide: the receipt is where it should be.
          showToast({
            text: errorMessage(t, error),
            section: 'expenses',
            failed: !isKnown,
          })
        } else setStep({ error, url })
      },
    },
  })
  const send = (url: string) => {
    setStep('reading')
    add.mutate({ data: { url } })
  }
  const isSent = useRef(false)
  const sendScanned = useEffectEvent(() => {
    if (!link || isSent.current) return
    isSent.current = true
    // Another visit or a reload is not another receipt.
    void navigate('.', {
      replace: true,
      state: { from: openerOf(location, '') },
    })
    send(link)
  })
  useEffect(() => sendScanned(), [])
  const readPhoto = async (photo: File) => {
    setStep('reading')
    try {
      // The decoder is needed only here, so it comes with the first photo.
      const { scanQr } = await import('./scanQr')
      const text = await scanQr(photo)
      if (text === null) setStep('noCode')
      else send(text)
    } catch {
      setStep('noCode')
    }
  }
  const choosePhoto = () => file.current?.click()
  // Browsers give the camera only to a page opened over HTTPS.
  const canScan = 'mediaDevices' in navigator
  return (
    <>
      <Block rows title={s('receipt.how')}>
        {canScan ? (
          <RowButton
            icon={ScanQrCode}
            aria-haspopup="dialog"
            disabled={!online}
            title={s('receipt.scan')}
            detail={s('receipt.scanText')}
            onClick={() => setStep('scan')}
          />
        ) : null}
        <RowButton
          icon={ImageUp}
          disabled={!online}
          title={s('receipt.photo')}
          detail={s('receipt.photoText')}
          onClick={choosePhoto}
        />
        <RowButton
          icon={Link2}
          aria-haspopup="dialog"
          disabled={!online}
          title={s('receipt.link')}
          detail={s('receipt.linkText')}
          onClick={() => setStep('link')}
        />
        <RowLink
          icon={Sparkles}
          title={s('receipt.assistant')}
          detail={s('receipt.assistantText')}
          to={ASSISTANT}
          state={openedFrom(location)}
        />
      </Block>
      <HiddenFile
        input={file}
        label={s('receipt.photo')}
        accept="image/*"
        onFiles={([photo]) => void readPhoto(photo)}
      />
      {step ? (
        <ReceiptSheet
          step={step}
          link={link}
          canScan={canScan}
          onStep={setStep}
          onLink={setLink}
          onSend={send}
          onPhoto={choosePhoto}
        />
      ) : null}
      {opened ? (
        <TransactionSheet
          id={opened}
          today={today}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </>
  )
}
