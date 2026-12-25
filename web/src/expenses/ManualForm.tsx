import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useCreateExpenseTransaction } from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { NoteField } from '@/components/NoteField'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { ChipChoice } from './ChipChoice'
import { OVERVIEW } from './addresses'
import { CategoryChips } from './CategoryChips'
import { moneyText } from './money'
import { PickTitle } from './PickTitle'
import { useMoneyInput } from './useMoneyInput'
import { useRefreshExpenses } from './useRefreshExpenses'
import { useSuggestions } from './useSuggestions'
import { WhereWhat } from './WhereWhat'

const NOTE_MAX = 500
const KINDS = ['expense', 'income'] as const

/** An expense or an income that no statement and no receipt has. */
export function ManualForm({
  today,
  currency,
}: {
  today: string
  currency: string
}) {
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
