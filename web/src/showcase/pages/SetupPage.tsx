import { showcaseAvatar } from '../avatars'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clapperboard,
  Dumbbell,
  HeartPulse,
  Monitor,
  Moon,
  Sun,
  RotateCcw,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DefaultAvatar } from '@/api/generated'

import { UsernameField } from '@/profile/UsernameField'
import {
  DISPLAY_NAME_MAX_LENGTH,
  USERNAME_PATTERN,
  normalizeUsername,
} from '@/profile/limits'
import { nativeLanguageName, SUPPORTED_LOCALES } from '@/i18n/locale'
import { THEME_MODES } from '@/theme/theme'
import { useSettings } from '../settings'
import { JourneyPage, type Section } from './JourneyPage'

const avatars = Object.values(DefaultAvatar)
const modes = ['normal', 'invite', 'taken', 'empty', 'failure'] as const
type Mode = (typeof modes)[number]
const themes = { system: Monitor, light: Sun, dark: Moon }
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
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('showcase')
  const { full, theme, set, params } = useSettings()
  const [numbers, label] = useState(true)
  const [mode, choose] = useState<Mode>(invited ? 'invite' : 'normal')
  const [step, go] = useState(0)
  const [name, rename] = useState(() => s('setup.guest'))
  const [username, edit] = useState<string>(suggestion)

  const [avatar] = useState(
    () =>
      avatars.find((code) => code === params.get('avatar')) ??
      avatars[Math.floor(Math.random() * avatars.length)],
  )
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
        avatar={avatar}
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
              ? 'flex items-center gap-2 p-3 pr-14'
              : 'flex items-center gap-2 p-4'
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
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-3 @2xl:px-8 @2xl:pt-6">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium text-muted-foreground">
            {num('O' + (step + 1))}
            {t('onboarding.step', { current: step + 1, total: 3 })}
          </div>
          <div className="mb-6 flex gap-2" aria-hidden>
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
            className="demo-screen-in min-w-0 space-y-5"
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
                <div className="flex items-center gap-3">
                  <img
                    src={showcaseAvatar(avatar)}
                    className="size-14 shrink-0 rounded-full"
                    alt={t('profile.avatar')}
                  />
                  <p className="text-sm text-muted-foreground">
                    {s('setup.picture')}
                  </p>
                </div>
                <div className="space-y-2">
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
                <div>
                  {num('O1.2')}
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
                <div className="space-y-2">
                  <p>
                    {num('O2.1')}
                    {t('language.label')}
                  </p>
                  <div className="flex gap-2">
                    {SUPPORTED_LOCALES.map((l) => (
                      <Button
                        key={l}
                        variant={i18n.language === l ? 'secondary' : 'outline'}
                        className="aria-pressed:inset-ring aria-pressed:inset-ring-on-tone-container/50 dark:aria-pressed:inset-ring-0 h-12 flex-1"
                        aria-pressed={i18n.language === l}
                        onClick={() => set('lang', l)}
                      >
                        {nativeLanguageName(t, l)}
                        {i18n.language === l && <Check />}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <p>
                    {num('O2.2')}
                    {t('theme.label')}
                  </p>
                  {THEME_MODES.map((m) => {
                    const Icon = themes[m]
                    return (
                      <Button
                        key={m}
                        className="aria-pressed:inset-ring aria-pressed:inset-ring-on-tone-container/50 dark:aria-pressed:inset-ring-0 h-12 w-full justify-start active:not-aria-[haspopup]:scale-[0.975]"
                        aria-pressed={theme === m}
                        variant={theme === m ? 'secondary' : 'outline'}
                        onClick={() => set('theme', m)}
                      >
                        <Icon />
                        {t(`theme.${m}`)}
                        {theme === m && <Check className="ml-auto" />}
                      </Button>
                    )
                  })}
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  {s('setup.hint')}
                </p>
                <div className="space-y-3">
                  {options.map(([key, Icon], i) => (
                    <label
                      key={key}
                      data-section={key}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border bg-card p-3 pr-5 has-[[aria-checked=true]]:border-tone"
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
          <div className="sticky bottom-0 mt-auto flex items-center gap-2 bg-background pt-5 pb-[calc(1.25rem+var(--demo-bottom))]">
            {(step > 0 || onExit) && (
              <Button
                variant="outline"
                className="h-11"
                aria-label={t('common.back')}
                disabled={busy}
                onClick={() => {
                  save('idle')
                  if (step) go(step - 1)
                  else onExit?.()
                }}
              >
                {num('O5')}
                <ArrowLeft />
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
