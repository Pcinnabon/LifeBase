import { AppearanceChoices } from './AppearanceChoices'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  ArrowRight,
  Clapperboard,
  Dumbbell,
  HeartPulse,
  RotateCcw,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { UsernameField } from '@/profile/UsernameField'
import {
  DISPLAY_NAME_MAX_LENGTH,
  USERNAME_PATTERN,
  normalizeUsername,
} from '@/profile/limits'
import { useSettings } from '../settings'
import { JourneyPage, type Section } from './JourneyPage'

const modes = ['normal', 'invite', 'taken', 'empty', 'failure'] as const
type Mode = (typeof modes)[number]
const options = [
  ['watchlist', Clapperboard],
  ['workouts', Dumbbell],
  ['health', HeartPulse],
] as const
const titles = ['welcome', 'lookTitle', 'sectionsTitle'] as const
const suggestion = 'alex_42'
export function SetupPage({
  invited = false,
  onExit,
}: { invited?: boolean; onExit?: () => void } = {}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('showcase')
  const { full } = useSettings()
  const [numbers, label] = useState(true)
  const [mode, choose] = useState<Mode>(invited ? 'invite' : 'normal')
  const [step, go] = useState(0)
  const [name, rename] = useState(() => s('setup.guest'))
  const [username, edit] = useState<string>(suggestion)

  const [sections, select] = useState<Section[]>([])
  const [state, save] = useState<'idle' | 'saving' | 'error' | 'done'>('idle')
  const [failed, fail] = useState(false)
  const [checked, check] = useState(suggestion)
  const nick = normalizeUsername(username)
  useEffect(() => {
    const timer = window.setTimeout(() => check(nick), 300)
    return () => window.clearTimeout(timer)
  }, [nick])
  const status =
    nick === suggestion
      ? 'current'
      : !USERNAME_PATTERN.test(nick)
        ? 'invalid'
        : checked !== nick
          ? 'checking'
          : ['admin', 'support', 'alex_demo'].includes(nick)
            ? 'taken'
            : 'available'
  const valid = status === 'current' || status === 'available'
  useEffect(() => {
    if (state !== 'saving') return undefined
    const timer = window.setTimeout(() => {
      if (mode === 'failure' && !failed) {
        fail(true)
        save('error')
      } else save('done')
    }, 650)
    return () => window.clearTimeout(timer)
  }, [state, mode, failed])
  function reset(next: Mode) {
    choose(next)
    go(next === 'empty' ? 2 : 0)
    rename(s('setup.guest'))
    edit(next === 'taken' ? 'alex_demo' : suggestion)

    select([])
    save('idle')
    fail(false)
  }
  const num = (id: string) =>
    numbers && !full ? (
      <span aria-hidden className="mr-1 text-xs opacity-75">
        {id}
      </span>
    ) : null
  if (state === 'done')
    return (
      <JourneyPage
        initial={sections}
        display={name.trim() || s('setup.guest')}
        nickname={valid ? nick : suggestion}
        again={() => reset(mode)}
      />
    )
  const busy = state === 'saving'
  return (
    <div data-onboarding="" className="@container">
      {!full && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <label>
            {s('journey.demo')}{' '}
            <select
              className="rounded-md border bg-background p-2"
              value={mode}
              onChange={(e) =>
                reset(modes.find((m) => m === e.target.value) ?? 'normal')
              }
            >
              {modes.map((m) => (
                <option key={m} value={m}>
                  {s(`setup.${m}`)}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="ghost"
            aria-label={s('setup.reset')}
            onClick={() => reset(mode)}
          >
            <RotateCcw />
          </Button>
          <label className="ml-auto">
            <input
              type="checkbox"
              checked={numbers}
              onChange={(e) => label(e.target.checked)}
            />{' '}
            {s('journey.numbers')}
          </label>
        </div>
      )}
      <div
        className={
          full
            ? 'flex min-h-[calc(100dvh-env(safe-area-inset-top))] flex-col'
            : 'flex min-h-[max(36rem,70dvh)] flex-col rounded-lg border'
        }
      >
        <header
          className={
            full
              ? 'demo-toolbar flex items-center gap-2 px-3 pr-14'
              : 'demo-toolbar flex items-center gap-2 px-4'
          }
        >
          <Logo size={28} />
          <span className="mr-auto font-heading font-bold">LifeBase</span>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => save('saving')}
          >
            {num('O4')}
            {t('onboarding.skip')}
          </Button>
        </header>
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-6 @2xl:px-8 @2xl:pt-9">
          <div className="mb-4 flex items-center gap-2 text-sm font-medium text-muted-foreground">
            {num('O' + (step + 1))}
            {t('onboarding.step', { current: step + 1, total: 3 })}
          </div>
          <div className="mb-8 flex gap-2" aria-hidden>
            {titles.map((key, i) => (
              <span
                key={key}
                className={
                  i <= step
                    ? 'h-1 flex-1 rounded-full bg-tone'
                    : 'h-1 flex-1 rounded-full bg-muted-foreground/25'
                }
              />
            ))}
          </div>
          <fieldset
            key={step}
            disabled={busy}
            className="demo-screen-in min-w-0 space-y-7 @2xl:space-y-8"
          >
            <h1
              aria-live="polite"
              className="font-heading text-xl font-bold text-balance"
            >
              {t(`onboarding.${titles[step]}`)}
            </h1>
            {step === 0 ? (
              <>
                {mode === 'invite' && (
                  <p className="rounded-md bg-tone-container p-3 text-sm text-on-tone-container">
                    {s('arrival.inviter')}
                  </p>
                )}
                <div className="relative space-y-2.5">
                  <Label htmlFor="demo-name">
                    {num('O1.1')}
                    {t('profile.displayName')}
                  </Label>
                  <Input
                    id="demo-name"
                    value={name}
                    maxLength={DISPLAY_NAME_MAX_LENGTH}
                    onChange={(e) => rename(e.target.value)}
                  />
                  <p className="text-sm text-muted-foreground">
                    {t('onboarding.nameHint')}
                  </p>
                </div>
                <div className="relative [&_.space-y-2]:space-y-2.5">
                  <span className="absolute right-3 top-1 z-10 pointer-events-none">
                    {num('O1.2')}
                  </span>
                  <UsernameField
                    id="demo-nick"
                    value={username}
                    status={status}
                    onChange={edit}
                    hint={t('username.onboardingHint')}
                  />
                </div>
              </>
            ) : step === 1 ? (
              <>
                <AppearanceChoices num={num} />
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  {s('setup.hint')}
                </p>
                <div className="space-y-4">
                  {options.map(([key, Icon], i) => (
                    <label
                      key={key}
                      data-section={key}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border bg-card p-4 pr-5 has-[[aria-checked=true]]:border-tone"
                    >
                      <span className="rounded-md bg-tone p-2 text-on-tone">
                        <Icon />
                      </span>
                      <span className="flex-1">
                        <strong className="text-sm">
                          {num('O3.' + (i + 1))}
                          {s(`tones.${key}`)}
                        </strong>
                        <span className="block text-sm text-muted-foreground">
                          {s(`journey.${key}`)}
                        </span>
                      </span>
                      <Checkbox
                        checked={sections.includes(key)}
                        onCheckedChange={(value) =>
                          select(
                            value
                              ? [...sections, key]
                              : sections.filter((k) => k !== key),
                          )
                        }
                      />
                    </label>
                  ))}
                </div>

                <p className="text-sm text-muted-foreground">
                  {s('setup.later')}
                </p>
              </>
            )}
          </fieldset>
          {state === 'error' && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {s('setup.failed')}
            </p>
          )}
          <div className="sticky bottom-0 mt-auto flex items-center gap-2 bg-background pt-7 pb-[calc(1.25rem+var(--demo-bottom))]">
            {(step > 0 || onExit) && (
              <Button
                variant="ghost"
                className="h-11 min-w-11 px-2 hover:bg-transparent"
                aria-label={t('common.back')}
                disabled={busy}
                onClick={() => {
                  save('idle')
                  if (step) go(step - 1)
                  else onExit?.()
                }}
              >
                {num('O5')}
                <ArrowLeft className="size-5" />
              </Button>
            )}
            <Button
              className="h-11 flex-1"
              disabled={busy || (step === 0 && !valid && state !== 'error')}
              onClick={() => {
                if (step === 2 || state === 'error') save('saving')
                else go(step + 1)
              }}
            >
              {num('O6')}
              {busy
                ? s('setup.saving')
                : state === 'error'
                  ? s('setup.retry')
                  : step === 2
                    ? t('onboarding.finish')
                    : t('common.next')}
              <ArrowRight />
            </Button>
          </div>
        </div>
      </div>
      {!full && (
        <p className="mt-3 text-sm text-muted-foreground">{s('setup.demo')}</p>
      )}
    </div>
  )
}
