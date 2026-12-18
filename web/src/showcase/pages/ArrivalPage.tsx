import { SetupPage } from './SetupPage'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Clapperboard,
  Dumbbell,
  HeartPulse,
  RotateCcw,
  Mail,
  Check,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { TmdbAttribution } from '@/components/TmdbAttribution'
import { useSettings } from '../settings'
import { Door } from './Door'

const modes = [
  'normal',
  'returning',
  'list',
  'app',
  'expired',
  'failed',
  'closed',
  'loading',
] as const
type Mode = (typeof modes)[number]
const screens = {
  welcome: 'S1',
  privacy: 'A2',
  google: 'A3',
  invite: 'A4',
  result: 'A5',
  loading: 'A6',
}
type Step = keyof typeof screens
const items = [
  ['films', Clapperboard, 'watchlist'],
  ['sport', Dumbbell, 'workouts'],
  ['weight', HeartPulse, 'health'],
] as const
const policy = [
  'operator',
  'collected',
  'purposes',
  'visible',
  'sharing',
  'storage',
  'cookies',
  'retention',
  'deletion',
  'rights',
  'children',
  'changes',
] as const

export function ArrivalPage() {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('showcase', { keyPrefix: 'arrival' })
  const { t: ui } = useTranslation('showcase', { keyPrefix: 'journey' })
  const { full, set } = useSettings()
  const [mode, choose] = useState<Mode>('normal')
  const [round, replay] = useState(0)
  const [step, go] = useState<Step>('welcome')
  const [numbers, label] = useState(true)
  const [onboarding, begin] = useState(false)
  const [accepted, accept] = useState(false)
  const [retry, retried] = useState(false)
  const [error, problem] = useState<
    'sign_in_failed' | 'registration_closed' | null
  >(null)
  const invited = mode === 'app' || mode === 'list' || mode === 'expired'
  const num = (id: string) =>
    numbers && !full ? (
      <span aria-hidden className="mr-1 text-xs font-medium opacity-80">
        {id}
      </span>
    ) : null
  function reset(next: Mode) {
    replay((value) => value + 1)
    choose(next)
    go(next === 'loading' ? 'loading' : 'welcome')
    accept(false)
    retried(false)
    problem(null)
  }
  function finish() {
    if (!retry && (mode === 'failed' || mode === 'closed')) {
      problem(mode === 'failed' ? 'sign_in_failed' : 'registration_closed')
      retried(true)
      go('welcome')
    } else go(invited ? 'invite' : 'result')
  }
  if (onboarding)
    return (
      <SetupPage
        invited={mode === 'app'}
        onExit={() => {
          begin(false)
          reset(mode)
        }}
      />
    )
  const lang = i18n.language === 'ru' ? 'en' : 'ru'
  return (
    <div className="@container">
      {!full && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <label>
            {ui('demo')}{' '}
            <select
              className="rounded-md border bg-background p-2"
              value={mode}
              onChange={(e) =>
                reset(modes.find((m) => m === e.target.value) ?? 'normal')
              }
            >
              {modes.map((m) => (
                <option value={m} key={m}>
                  {s(m)}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="ghost"
            aria-label={ui('reset')}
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
            {ui('numbers')}
          </label>
        </div>
      )}
      <div
        className={
          full
            ? 'flex min-h-dvh flex-col'
            : 'flex min-h-[35rem] flex-col rounded-lg border'
        }
      >
        <header
          className={
            full
              ? 'flex items-center gap-2 px-6 py-3 pr-14'
              : 'flex items-center gap-2 px-6 py-3'
          }
        >
          {step !== 'welcome' && (
            <Button
              variant="ghost"
              aria-label={ui('back')}
              onClick={() =>
                go(step === 'result' && accepted ? 'invite' : 'welcome')
              }
            >
              <ArrowLeft />
            </Button>
          )}
          <Logo size={28} />
          <span className="mr-auto font-heading font-bold">LifeBase</span>
          {num(screens[step])}
          <Button variant="ghost" onClick={() => set('lang', lang)}>
            {num('S1.1')}
            {t('language.native', { lng: lang })}
          </Button>
        </header>
        <div
          key={step}
          className={
            step === 'welcome'
              ? 'flex flex-1 px-6 pb-6'
              : 'demo-screen-in my-auto w-full px-6 pb-6'
          }
        >
          {step === 'welcome' ? (
            <div className="mx-auto flex w-full max-w-md flex-col justify-evenly gap-4 @2xl:grid @2xl:max-w-4xl @2xl:grid-cols-2 @2xl:items-center @2xl:gap-8">
              <Door key={String(full) + round} />
              <div className="contents @2xl:block @2xl:space-y-7">
                <div className="space-y-5">
                  <h1 className="font-heading text-2xl text-balance leading-tight font-bold">
                    {s('headline')}
                  </h1>
                  <ul className="space-y-2">
                    {items.map(([key, Icon, tone]) => (
                      <li
                        className="flex items-center gap-3 text-[15px]"
                        key={key}
                        data-section={tone}
                      >
                        <span className="grid size-10 shrink-0 place-items-center rounded-md border bg-card text-tone">
                          <Icon size={22} />
                        </span>
                        {s(key)}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-3">
                  {invited && (
                    <p className="rounded-md bg-tone-container p-3 text-sm text-on-tone-container">
                      {s('invited')}
                    </p>
                  )}
                  {error && (
                    <p role="alert" className="text-sm text-destructive">
                      {t(`errors.${error}`)}
                    </p>
                  )}
                  <Button
                    className="h-12 w-full"
                    onClick={() => {
                      problem(null)
                      go('google')
                    }}
                  >
                    {num('S1.2')}
                    {error
                      ? s(error === 'sign_in_failed' ? 'retry' : 'other')
                      : t('auth.signInWithGoogle')}
                  </Button>
                  <button
                    type="button"
                    className="w-full text-center text-sm text-muted-foreground underline underline-offset-4"
                    onClick={() => go('privacy')}
                  >
                    {num('S1.3')}
                    {s('agree')}
                  </button>
                </div>
              </div>
            </div>
          ) : step === 'privacy' ? (
            <article className="mx-auto max-w-2xl space-y-4 break-words">
              <h1 className="font-heading text-xl font-bold">
                {t('privacy.title')}
              </h1>
              <p>{t('privacy.intro')}</p>
              {policy.map((key) => (
                <section key={key}>
                  <h2 className="font-bold">{t(`privacy.${key}.title`)}</h2>
                  <p className="whitespace-pre-line">
                    {t(`privacy.${key}.text`)}
                  </p>
                </section>
              ))}
              <TmdbAttribution />
              <h2 className="font-bold">{t('privacy.contact.title')}</h2>
              <p>{t('privacy.contact.notSet')}</p>
              <Button onClick={() => go('welcome')}>{s('start')}</Button>
            </article>
          ) : (
            <div className="mx-auto flex max-w-sm flex-col items-center gap-4 py-8 text-center">
              {step === 'google' ? (
                <>
                  <h1 className="font-heading text-xl font-bold">
                    {s('google')}
                  </h1>
                  <p>{s('demo')}</p>
                  <Button onClick={finish}>
                    {num('A3.1')}
                    {s('continue')}
                  </Button>
                  <Button variant="ghost" onClick={() => go('welcome')}>
                    {num('A3.2')}
                    {s('cancel')}
                  </Button>
                </>
              ) : step === 'loading' ? (
                <>
                  <h1 role="status">{s('pending')}</h1>
                  <Button onClick={() => go('welcome')}>{s('cancel')}</Button>
                </>
              ) : step === 'invite' ? (
                <>
                  <Mail size={44} />
                  {mode === 'expired' ? (
                    <>
                      <h1>{t('errors.invite_not_found')}</h1>
                      <Button onClick={() => reset('normal')}>
                        {s('start')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <h1 className="font-heading text-xl font-bold">
                        {s('inviter')}
                      </h1>
                      <p>{mode === 'app' ? 'LifeBase' : s('movie')}</p>
                      <Button
                        onClick={() => {
                          accept(true)
                          go('result')
                        }}
                      >
                        {num('A4.1')}
                        {mode === 'app' ? s('join') : t('invite.accept')}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          accept(false)
                          go('result')
                        }}
                      >
                        {num('A4.2')}
                        {t('invite.notNow')}
                      </Button>
                    </>
                  )}
                </>
              ) : (
                <>
                  <Check size={48} />
                  {accepted && <p>{s('accepted')}</p>}
                  <h1 className="font-heading text-xl font-bold">
                    {mode === 'returning' || (invited && !accepted)
                      ? s('home')
                      : mode === 'list'
                        ? s('movie')
                        : s('next')}
                  </h1>
                  {accepted && mode === 'app' && <p>{s('inviter')}</p>}
                  <p className="text-sm text-muted-foreground">
                    {ui('preview')}
                  </p>
                  {(mode === 'normal' ||
                    mode === 'failed' ||
                    mode === 'closed' ||
                    (mode === 'app' && accepted)) && (
                    <Button onClick={() => begin(true)}>{s('continue')}</Button>
                  )}
                  <Button variant="ghost" onClick={() => reset(mode)}>
                    {s('start')}
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {!full && (
        <p className="mt-3 text-sm text-muted-foreground">{s('hint')}</p>
      )}
    </div>
  )
}
