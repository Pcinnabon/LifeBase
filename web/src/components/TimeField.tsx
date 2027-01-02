import { ClockIcon } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Wheel } from './Wheel'

/** Where the wheels of an empty field stand: at the next full hour of today. */
function nextHour(): [number, number] {
  return [Math.min(23, new Date().getHours() + 1), 0]
}

/**
 * A time of day, "HH:MM", as a row of a form (Field for a text). It opens a window with
 * wheels: the clock a browser draws for `<input type="time">` cuts off its own button on
 * some phones, and a website cannot correct it (#415).
 */
export function TimeField({
  label,
  title = label,
  value,
  required = false,
  onChange,
}: {
  label: string
  /** The name of the window, where the label alone says too little. */
  title?: string
  /** Empty while no time is set. */
  value: string
  /** The time can be changed, but not taken away. */
  required?: boolean
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <div data-slot="field" className="relative">
      <Label
        id={`${id}-label`}
        htmlFor={id}
        className="pointer-events-none absolute top-2 left-0 z-1"
      >
        {label}
      </Label>
      <button
        type="button"
        id={id}
        aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => setOpen(true)}
        className="field-line h-16 w-full pt-7 pb-3 text-left text-[1.0625rem]/6 tabular-nums outline-none"
      >
        <span id={`${id}-value`}>
          {value || (
            <>
              <span aria-hidden="true" className="text-muted-foreground">
                --:--
              </span>
              <span className="sr-only">{t('time.empty')}</span>
            </>
          )}
        </span>
      </button>
      <ClockIcon
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-3.5 size-5 text-muted-foreground"
      />
      {open ? (
        <TimeSheet
          title={title}
          value={value}
          required={required}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  )
}

/** The window with the wheels by itself, for a page that shows the time its own way. */
export function TimeSheet({
  title,
  value,
  required,
  onChange,
  onClose,
}: {
  title: string
  value: string
  required: boolean
  onChange: (value: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [[hour, minute], setTime] = useState(() => {
    const [hours, minutes] = value.split(':').map(Number)
    return value ? [hours, minutes] : nextHour()
  })
  const hours = useRef<HTMLDivElement>(null)
  const minutes = useRef<HTMLDivElement>(null)
  const choose = (time: string) => {
    onChange(time)
    onClose()
  }
  const done = () =>
    choose([hour, minute].map((n) => String(n).padStart(2, '0')).join(':'))
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        sheet
        showCloseButton
        aria-describedby={undefined}
        // No keyboard of a phone opens for a wheel, and digits can be typed at once.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          hours.current?.focus({ preventScroll: true })
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        <div className="relative isolate grid grid-cols-[6rem_1.25rem_6rem] justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-24 -z-1 h-12 rounded-md bg-muted"
          />
          <Wheel
            ref={hours}
            label={t('time.hours')}
            count={24}
            value={hour}
            onChange={(next) => setTime((time) => [next, time[1]])}
            onTyped={() => minutes.current?.focus({ preventScroll: true })}
            onEnter={done}
          />
          <span
            aria-hidden="true"
            className="self-center text-center text-[1.75rem]/12 font-semibold"
          >
            :
          </span>
          <Wheel
            ref={minutes}
            label={t('time.minutes')}
            count={60}
            value={minute}
            onChange={(next) => setTime((time) => [time[0], next])}
            onEnter={done}
          />
        </div>
        <DialogFooter>
          <Button type="button" onClick={done}>
            {t('time.done')}
          </Button>
          {required ? null : (
            <Button type="button" variant="ghost" onClick={() => choose('')}>
              {t('time.none')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
