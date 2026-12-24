import { Scale } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { usePutBodyWeight, type BodyWeightStats } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { Field } from '@/components/Field'
import { Tone } from '@/components/Tone'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import { kgNumber, parseWeight, WEIGHT_MAX, WEIGHT_MIN } from './bodyWeight'
import { useRefreshWeights } from './cache'
import { agoText, sentence } from './format'

function WeightSheet({
  today,
  hint,
  onDone,
}: {
  today: string
  hint?: string
  onDone: () => void
}) {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  const refresh = useRefreshWeights()
  const [text, setText] = useState('')
  const weight = parseWeight(text)
  const put = usePutBodyWeight({
    mutation: {
      onSuccess: () => {
        onDone()
        showToast({ text: day('weighed'), section: 'health' })
        return refresh()
      },
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (typeof weight === 'number') {
      put.mutate({ day: today, data: { weight_kg: weight } })
    }
  }
  return (
    <DialogContent sheet aria-describedby={undefined}>
      <DialogTitle>{day('weigh')}</DialogTitle>
      <form className="grid gap-4" onSubmit={submit}>
        <Field
          label={t('workouts.weight.weightLabel')}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          hint={hint}
          error={
            weight === null
              ? t('workouts.setup.weightInvalid', {
                  min: WEIGHT_MIN,
                  max: WEIGHT_MAX,
                })
              : undefined
          }
        />
        {put.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, put.error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button disabled={typeof weight !== 'number'} pending={put.isPending}>
            {t('common.save')}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

/** Today's weight is not recorded yet: the main task (`lead`) or a row under it. */
export function HomeWeight({
  stats,
  lead = false,
}: {
  stats: BodyWeightStats
  lead?: boolean
}) {
  const { t, i18n } = useTranslation()
  const { t: day } = useTranslation('today')
  const [open, setOpen] = useState(false)
  const { latest } = stats
  const ago = latest && agoText(latest.date, stats.last, i18n.language)
  const last =
    latest && ago
      ? `${sentence(ago, i18n.language)} · ${t('workouts.weight.kg', {
          weight: kgNumber(latest.weight_kg, i18n.language),
        })}`
      : undefined
  return (
    <Tone section="health">
      {lead ? (
        <HomeHero
          icon={Scale}
          category={day('health')}
          title={day('weigh')}
          detail={last ?? t('workouts.weight.none')}
        >
          <Button
            className={HERO_BUTTON}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            {day('weighNow')}
          </Button>
        </HomeHero>
      ) : (
        <RowButton
          section="health"
          icon={Scale}
          title={day('weigh')}
          detail={
            ago ? day('lastWeight', { day: ago }) : t('workouts.weight.none')
          }
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        />
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <WeightSheet
          today={stats.last}
          hint={last}
          onDone={() => setOpen(false)}
        />
      </Dialog>
    </Tone>
  )
}
