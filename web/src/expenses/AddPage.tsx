import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import {
  useAddExpenseReceipt,
  useCreateExpenseTransaction,
  useGetExpenseOverview,
  type ExpenseReceiptAdded,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { NoteField } from '@/components/NoteField'
import { PageLoading } from '@/components/PageLoading'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { ASSISTANT, OVERVIEW } from './addresses'
import { CategoryChips } from './CategoryChips'
import { moneyText } from './money'
import { InnerPage } from './SectionPage'
import { useMoneyInput } from './useMoneyInput'
import { useRefreshExpenses } from './useRefreshExpenses'
import { useSuggestions } from './useSuggestions'
import { WhereWhat } from './WhereWhat'

/** What no statement has: a receipt with its products, and cash. */
export function AddPage() {
  const { t } = useTranslation('expenses')
  const overview = useGetExpenseOverview({})
  return (
    <InnerPage title={t('add.title')} back={OVERVIEW} wide>
      {overview.data ? (
        <div className="split">
          <Receipt />
          <Manual
            today={overview.data.today}
            currency={overview.data.currency}
          />
        </div>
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

function Receipt() {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const file = useRef<HTMLInputElement>(null)
  const [link, setLink] = useState('')
  const [reading, setReading] = useState(false)
  const [noCode, setNoCode] = useState(false)
  const [added, setAdded] = useState<ExpenseReceiptAdded | null>(null)
  const add = useAddExpenseReceipt({
    mutation: {
      onSuccess: (result) => {
        setAdded(result)
        setLink('')
        return refresh()
      },
    },
  })
  const send = (url: string) => {
    setAdded(null)
    add.mutate({ data: { url } })
  }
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
  const receipt = added?.receipt
  return (
    <Block title={s('receipt.title')}>
      <p className="text-muted-foreground">{s('receipt.text')}</p>
      <input
        ref={file}
        type="file"
        hidden
        accept="image/*"
        aria-label={s('receipt.photo')}
        onChange={({ target }) => {
          const [photo] = target.files ?? []
          target.value = ''
          if (photo) void scan(photo)
        }}
      />
      <Button
        className="md:justify-self-start"
        disabled={!online}
        pending={pending}
        onClick={() => file.current?.click()}
      >
        {s('receipt.photo')}
      </Button>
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
          onChange={({ target }) => setLink(target.value)}
        />
        <Button
          type="submit"
          variant="secondary"
          className="md:justify-self-start"
          disabled={!online || !link.trim()}
          pending={pending}
        >
          {s('receipt.add')}
        </Button>
      </form>
      {noCode ? (
        <p role="alert" className="text-sm text-destructive">
          {s('receipt.noCode')}
        </p>
      ) : null}
      {add.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, add.error)}
        </p>
      ) : null}
      {receipt ? (
        <div role="status">
          <p className="font-semibold">
            {s('receipt.added', { seller: receipt.seller })}
          </p>
          <p className="text-sm/5 text-muted-foreground">
            {s(added.matched ? 'receipt.matched' : 'receipt.alone')}
          </p>
          <div className="divide-y divide-(--outline-variant)">
            {receipt.items.map((item, index) => (
              <Row
                key={index}
                title={item.name ?? s('products.unnamed')}
                value={moneyText(
                  item.total_minor,
                  receipt.currency,
                  i18n.language,
                )}
              />
            ))}
          </div>
        </div>
      ) : null}
      <div className="grid gap-2 border-t border-(--outline-variant) pt-4">
        <p className="text-muted-foreground">{s('receipt.assistant')}</p>
        <Button asChild variant="secondary" className="md:justify-self-start">
          <Link to={ASSISTANT}>{s('assistant.open')}</Link>
        </Button>
      </div>
    </Block>
  )
}

const NOTE_MAX = 500
const KINDS = ['expense', 'income'] as const

function Manual({ today, currency }: { today: string; currency: string }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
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
      onSuccess: () => {
        showToast({ text: s('sheet.saved'), section: 'expenses' })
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
    <Block title={s('manual.title')}>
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
        <Choices
          label={s('fields.kind')}
          options={KINDS.map((value) => ({ value, label: s(`kind.${value}`) }))}
          value={kind}
          onChange={setKind}
        />
        <Field {...sum.field} label={s('fields.sum')} />
        <WhereWhat
          kind={kind}
          suggestions={suggestions}
          place={place}
          item={item}
          onPlace={setPlace}
          onItem={setItem}
          missing={checked && !isNamed}
        />
        <Field
          type="date"
          label={s('fields.date')}
          value={day}
          max={today}
          error={dayError}
          onChange={({ target }) => setDay(target.value)}
        />
        {kind === 'expense' ? (
          <CategoryChips
            value={category}
            onChange={(id) => setChosen(id ?? undefined)}
          />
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
