import { Clock } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser, type useSaveProfile } from '@/auth/session'
import { Block, RowButton } from '@/components/Block'
import { ChoiceRow } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  browserTimeZone,
  timeZoneChoices,
  zoneOffset,
  zoneTime,
} from '@/timezone/timeZones'
import { useZoneCity } from '@/timezone/useZoneCity'

/** The time, kept current while the page is open. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

function Picker({
  zone,
  device,
  onPick,
  onDevice,
  onCancel,
}: {
  zone: string
  device: string | undefined
  onPick: (zone: string) => void
  onDevice: () => void
  onCancel: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('member')
  const city = useZoneCity()
  const [search, setSearch] = useState('')
  // The chosen zone first, the others by the name of the city.
  const zones = useMemo(
    () =>
      timeZoneChoices(device, zone)
        .map((id) => ({ id, city: city(id), offset: zoneOffset(id) }))
        .sort(
          (a, b) =>
            Number(b.id === zone) - Number(a.id === zone) ||
            a.city.localeCompare(b.city, i18n.language),
        ),
    [city, device, i18n.language, zone],
  )
  const wanted = search.trim().toLowerCase()
  const found = zones.filter((item) =>
    `${item.id.replaceAll('_', ' ')} ${item.city}`
      .toLowerCase()
      .includes(wanted),
  )
  return (
    <DialogContent sheet aria-describedby={undefined}>
      <DialogTitle>{s('zone')}</DialogTitle>
      {device === undefined ? (
        <p className="text-sm/5 text-destructive">{s('noDevice')}</p>
      ) : device === zone ? null : (
        <Button variant="secondary" onClick={onDevice}>
          {s('device')}
        </Button>
      )}
      <Field
        label={s('search')}
        value={search}
        autoComplete="off"
        onChange={(event) => setSearch(event.target.value)}
      />
      {found.length ? (
        <div
          role="group"
          aria-label={s('zone')}
          className="-mx-3 max-h-[min(12.25rem,30dvh)] overflow-y-auto overscroll-contain"
        >
          {found.map((item) => (
            <ChoiceRow
              key={item.id}
              selected={item.id === zone}
              detail={item.offset}
              onSelect={() => onPick(item.id)}
            >
              {item.city}
            </ChoiceRow>
          ))}
        </div>
      ) : (
        <p className="text-sm/5 text-muted-foreground">{s('none')}</p>
      )}
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

/** The time zone by which the member's days are counted. */
export function TimeZoneBlock({
  save,
}: {
  save: ReturnType<typeof useSaveProfile>
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('member')
  const user = useCurrentUser()
  const now = useNow()
  const city = useZoneCity()
  const [step, setStep] = useState<'list' | 'device'>()
  const device = browserTimeZone()
  const zone = user.timezone ?? device ?? 'UTC'
  const time = (id: string) => zoneTime(i18n.language, id, now)

  function apply(timezone: string) {
    setStep(undefined)
    if (timezone === user.timezone) return
    save.mutate(
      { data: { timezone } },
      { onSuccess: () => showToast({ text: t('timezone.changed') }) },
    )
  }
  return (
    <Block title={s('zone')}>
      <RowButton
        plain
        icon={Clock}
        title={city(zone)}
        value={`${time(zone)} · ${zoneOffset(zone, now)}`}
        end={null}
        aria-haspopup="dialog"
        disabled={save.isPending}
        className="py-0"
        onClick={() => {
          save.reset()
          setStep('list')
        }}
      />
      {save.error ? (
        <p role="alert" className="text-sm/5 text-destructive">
          {s('reverted')}
        </p>
      ) : null}
      <Dialog
        open={step === 'list'}
        onOpenChange={(open) => {
          if (!open) setStep(undefined)
        }}
      >
        <Picker
          zone={zone}
          device={device}
          onPick={apply}
          onDevice={() => setStep('device')}
          onCancel={() => setStep(undefined)}
        />
      </Dialog>
      {device ? (
        <ConfirmDialog
          open={step === 'device'}
          onOpenChange={(open) => {
            if (!open) setStep(undefined)
          }}
          title={s('zoneTitle')}
          text={s('zoneText', {
            device: `${city(device)}, ${time(device)}`,
            profile: `${city(zone)}, ${time(zone)}`,
          })}
          confirm={s('apply')}
          pending={false}
          error={undefined}
          onConfirm={() => apply(device)}
        />
      ) : null}
    </Block>
  )
}
