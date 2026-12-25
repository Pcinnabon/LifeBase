import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import {
  useAddExpenseReceipt,
  useCreateExpenseTransaction,
  useGetExpenseOverview,
  type ExpenseReceiptAdded,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { NoteField } from '@/components/NoteField'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { StatementArt } from '@/illustrations/StatementArt'
import { useOnline } from '@/pwa/online'
import { ChipChoice } from './ChipChoice'
import { ASSISTANT, OVERVIEW } from './addresses'
import { CategoryChips } from './CategoryChips'
import { HiddenFile } from './HiddenFile'
import { moneyText } from './money'
import { PickTitle } from './PickTitle'
import { QrScanner } from './QrScanner'
import { InnerPage } from './SectionPage'
import { TransactionSheet } from './TransactionSheet'
import { useMoneyInput } from './useMoneyInput'
import { useRefreshExpenses } from './useRefreshExpenses'
import { useSuggestions } from './useSuggestions'
import { WhereWhat } from './WhereWhat'

/** What no statement has: a receipt with its products, and cash. */
export function AddPage() {
  const { t } = useTranslation('expenses')
  const overview = useGetExpenseOverview({})
  const [added, setAdded] = useState<ExpenseReceiptAdded | null>(null)
  return (
    <InnerPage title={t('add.title')} back={OVERVIEW} wide={!added}>
      {overview.data ? (
        added ? (
          <Added
            result={added}
            today={overview.data.today}
            onMore={() => setAdded(null)}
          />
        ) : (
          <div className="split">
            <Receipt onAdded={setAdded} />
            <Manual
              today={overview.data.today}
              currency={overview.data.currency}
            />
          </div>
        )
      ) : overview.isError ? (
        <LoadFailed
          error={overview.error}
          onRetry={() => void overview.refetch()}
        />
      ) : (
        <PageLoading shape="cards" />
      )}
    </InnerPage>
  )
}

/** The receipt is in: which one, and whether a statement has its purchase. */
function Added({
  result: { receipt, matched },
  today,
  onMore,
}: {
  result: ExpenseReceiptAdded
  today: string
  onMore: () => void
}) {
  const { t, i18n } = useTranslation('expenses')
  const [open, setOpen] = useState(false)
  const count = receipt.items.length
  return (
    <>
      <Summary
        art={<StatementArt />}
        title={t('receipt.added')}
        caption={`${receipt.seller} · ${moneyText(receipt.total_minor, receipt.currency, i18n.language)}`}
        text={[
          count > 0 ? t('receipt.items', { count }) : null,
          t(matched ? 'receipt.matched' : 'receipt.alone'),
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {matched ? (
          <Button aria-haspopup="dialog" onClick={() => setOpen(true)}>
            {t('receipt.see')}
          </Button>
        ) : null}
        <Button variant={matched ? 'secondary' : 'default'} onClick={onMore}>
          {t('receipt.more')}
        </Button>
        <Button asChild variant="ghost">
          <Link to={OVERVIEW}>{t('questions.toOverview')}</Link>
        </Button>
      </Summary>
      {open ? (
        <TransactionSheet
          id={receipt.transaction_id}
          today={today}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  )
}

function Receipt({
  onAdded,
}: {
  onAdded: (result: ExpenseReceiptAdded) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const file = useRef<HTMLInputElement>(null)
  const [link, setLink] = useState('')
  const [reading, setReading] = useState(false)
  const [noCode, setNoCode] = useState(false)
  const [scanning, setScanning] = useState(false)
  const add = useAddExpenseReceipt({
    mutation: {
      onSuccess: (result) => {
        onAdded(result)
        return refresh()
      },
    },
  })
  const send = (url: string) => add.mutate({ data: { url } })
  const scan = async (photo: File) => {
    setReading(true)
    setNoCode(false)
    add.reset()
    try {
      // The decoder is needed only here, so it comes with the first photo.
      const { scanQr } = await import('./scanQr')
      const text = await scanQr(photo)
      if (text === null) setNoCode(true)
      else send(text)
    } catch {
      setNoCode(true)
    } finally {
      setReading(false)
    }
  }
  const pending = add.isPending || reading
  const choosePhoto = () => file.current?.click()
  // Browsers give the camera only to a page opened over HTTPS.
  const hasScanner = 'mediaDevices' in navigator
  return (
    <Block>
      <PickTitle>{s('receipt.title')}</PickTitle>
      <p className="text-muted-foreground">{s('receipt.text')}</p>
      <HiddenFile
        input={file}
        label={s('receipt.photo')}
        accept="image/*"
        onFiles={([photo]) => void scan(photo)}
      />
      <div className="grid gap-2 md:flex">
        {hasScanner ? (
          <Button
            aria-haspopup="dialog"
            disabled={!online}
            pending={pending}
            onClick={() => setScanning(true)}
          >
            {s(pending ? 'receipt.reading' : 'receipt.scan')}
          </Button>
        ) : null}
        <Button
          variant={hasScanner ? 'secondary' : 'default'}
          disabled={!online || (hasScanner && pending)}
          pending={!hasScanner && pending}
          onClick={choosePhoto}
        >
          {s(pending && !hasScanner ? 'receipt.reading' : 'receipt.photo')}
        </Button>
      </div>
      <form
        noValidate
        className="grid gap-3.5"
        onSubmit={(event) => {
          event.preventDefault()
          setNoCode(false)
          if (link.trim() && !pending) send(link.trim())
        }}
      >
        <Field
          type="url"
          label={s('receipt.link')}
          hint={s('receipt.linkHint')}
          value={link}
          autoComplete="off"
          onChange={({ target }) => {
            setLink(target.value)
            add.reset()
          }}
        />
        {link.trim() ? (
          <Button
            type="submit"
            variant="secondary"
            className="md:justify-self-start"
            disabled={!online || pending}
          >
            {s('receipt.add')}
          </Button>
        ) : null}
      </form>
      {noCode || add.error ? (
        <p role="alert" className="text-sm text-destructive">
          {noCode ? s('receipt.noCode') : errorMessage(t, add.error)}
        </p>
      ) : null}
      <Button asChild variant="secondary" className="md:justify-self-start">
        <Link to={ASSISTANT}>{s('receipt.assistant')}</Link>
      </Button>
      {scanning ? (
        <QrScanner
          onFound={(text) => {
            setScanning(false)
            setNoCode(false)
            send(text)
          }}
          onPhoto={() => {
            setScanning(false)
            choosePhoto()
          }}
          onClose={() => setScanning(false)}
        />
      ) : null}
    </Block>
  )
}

const NOTE_MAX = 500
const KINDS = ['expense', 'income'] as const

function Manual({ today, currency }: { today: string; currency: string }) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const online = useOnline()
  const navigate = useNavigate()
  const refresh = useRefreshExpenses()
  const [kind, setKind] = useState<(typeof KINDS)[number]>('expense')
  const [place, setPlace] = useState('')
  const [item, setItem] = useState('')
  const [day, setDay] = useState(today)
  // Undefined until the member chooses: then the usual one of what is typed.
  const [chosen, setChosen] = useState<string>()
  const [note, setNote] = useState('')
  const [checked, setChecked] = useState(false)
  const sum = useMoneyInput()
  const suggestions = useSuggestions(kind)
  const category = chosen ?? suggestions.categoryOf(place, item)
  const isNamed = place.trim() !== '' || item.trim() !== ''
  const create = useCreateExpenseTransaction({
    mutation: {
      onSuccess: ({ name, amount_minor }) => {
        showToast({
          text: s('manual.saved', {
            name: item.trim() || name,
            sum: moneyText(Math.abs(amount_minor), currency, i18n.language),
          }),
          section: 'expenses',
        })
        void navigate(OVERVIEW, { replace: true })
        return refresh()
      },
    },
  })
  const dayError =
    day === ''
      ? t('weight.noDate')
      : day > today
        ? t('weight.future')
        : undefined
  return (
    <Block>
      <PickTitle>{s('manual.title')}</PickTitle>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setChecked(true)
          const ok = sum.check()
          if (!ok || sum.minor === null || !isNamed || dayError) return
          if (create.isPending) return
          create.mutate({
            data: {
              kind,
              name: place.trim(),
              item: item.trim(),
              amount_minor: sum.minor,
              currency,
              date: day,
              category_id: kind === 'expense' ? category : null,
              note: note.trim() || null,
            },
          })
        }}
      >
        <ChipChoice
          label={s('fields.kind')}
          options={KINDS.map((value) => ({ value, label: s(`kind.${value}`) }))}
          value={kind}
          onChange={setKind}
        />
        <WhereWhat
          kind={kind}
          suggestions={suggestions}
          place={place}
          item={item}
          onPlace={setPlace}
          onItem={setItem}
          missing={checked && !isNamed}
        />
        <Field {...sum.field} label={s('fields.sum')} />
        <Field
          type="date"
          label={s('fields.date')}
          value={day}
          max={today}
          error={dayError}
          onChange={({ target }) => setDay(target.value)}
        />
        {kind === 'expense' ? (
          <>
            <PickTitle>{s('fields.category')}</PickTitle>
            <CategoryChips
              value={category}
              onChange={(id) => setChosen(id ?? undefined)}
            />
          </>
        ) : null}
        <NoteField
          label={s('fields.note')}
          value={note}
          maxLength={NOTE_MAX}
          onChange={({ target }) => setNote(target.value)}
        />
        {create.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, create.error)}
          </p>
        ) : null}
        <Button
          type="submit"
          className="md:justify-self-start md:px-8"
          disabled={!online}
          pending={create.isPending}
        >
          {t('common.save')}
        </Button>
      </form>
    </Block>
  )
}
