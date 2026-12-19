import { markFirstVisit } from './HomeVisit'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router'
import { SECTIONS } from '@/sections'
import {
  DefaultAvatar,
  type Section,
  type Locale,
  type ProfileUpdate,
  type UserResponse,
} from '@/api/generated'
import { Logo } from '@/components/Logo'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useCurrentUserQuery, useSaveProfile } from '@/auth/session'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/i18n/errors'
import { isSupportedLocale } from '@/i18n/locale'

import { DISPLAY_NAME_MAX_LENGTH, normalizeUsername } from '@/profile/limits'
import { UsernameField } from '@/profile/UsernameField'
import { useUsernameStatus } from '@/profile/usernameStatus'
import { OnboardingAppearance } from './OnboardingAppearance'
import { useTheme } from '@/theme/useTheme'

const titles = ['welcome', 'lookTitle', 'sectionsTitle'] as const

/** Who may see onboarding: signed-in users who have not finished it yet. */
export function OnboardingRoute() {
  const { data: user, isPending } = useCurrentUserQuery()
  if (isPending) {
    return null
  }
  if (!user) {
    return <Navigate to="/welcome" replace />
  }
  if (user.onboarding_completed_at || user.deletion_scheduled_at) {
    return <Navigate to="/" replace />
  }
  return <OnboardingPage user={user} />
}

/**
 * The first-visit setup in three short steps: name and nickname, language and theme,
 * sections. Every step can be skipped; everything can be changed later in the profile.
 * Language and theme apply at once; the profile is saved when the user finishes.
 */
export function OnboardingPage({ user }: { user: UserResponse }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { mode } = useTheme()
  const [step, setStep] = useState(0)
  const [name, setName] = useState(user.display_name)
  const [username, setUsername] = useState(user.username)
  const usernameStatus = useUsernameStatus(username, user.username)
  const { t: s } = useTranslation('arrival')
  const [avatar] = useState(() => {
    if (user.default_avatar || user.avatar_url) return null
    const choices = Object.values(DefaultAvatar)
    return choices[Math.floor(Math.random() * choices.length)]
  })
  const [sections, setSections] = useState<Section[]>(user.enabled_sections)
  const save = useSaveProfile()

  const finish = () => {
    const locale: Locale = isSupportedLocale(i18n.language)
      ? i18n.language
      : user.locale
    const changes: ProfileUpdate = {
      locale,
      theme: mode,
      enabled_sections: sections,
      onboarding_completed: true,
    }
    if (name.trim()) {
      changes.display_name = name.trim()
    }
    if (usernameStatus === 'available') {
      // Only a nickname known to be free, so skipping never fails on a typo.
      changes.username = normalizeUsername(username)
    }
    if (avatar) {
      changes.default_avatar = avatar
    }
    save.mutate(
      { data: changes },
      {
        onSuccess: () => {
          markFirstVisit(user.id)
          void navigate('/', { replace: true })
        },
      },
    )
  }

  const toggleSection = (section: Section, on: boolean) => {
    setSections((current) =>
      on ? [...current, section] : current.filter((item) => item !== section),
    )
  }

  const busy = save.isPending
  const valid = usernameStatus === 'available' || usernameStatus === 'current'
  return (
    <main
      data-onboarding=""
      className="@container flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]"
    >
      <header className="flex h-16 shrink-0 items-center gap-2 px-3">
        <Logo size={28} />
        <span className="mr-auto font-heading font-bold">LifeBase</span>
        <Button variant="ghost" disabled={busy} onClick={finish}>
          {t('onboarding.skip')}
        </Button>
      </header>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-6 @2xl:px-8 @2xl:pt-9">
        <div className="mb-4 flex items-center gap-2 text-sm font-medium text-muted-foreground">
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
          className="screen-in min-w-0 space-y-7 @2xl:space-y-8"
        >
          <h1
            aria-live="polite"
            className="font-heading text-xl font-bold text-balance"
          >
            {t(`onboarding.${titles[step]}`)}
          </h1>
          {step === 0 ? (
            <>
              <div className="relative space-y-2.5">
                <Label htmlFor="display-name">{t('profile.displayName')}</Label>
                <Input
                  id="display-name"
                  value={name}
                  maxLength={DISPLAY_NAME_MAX_LENGTH}
                  onChange={(e) => setName(e.target.value)}
                />
                <p className="text-sm text-muted-foreground">
                  {t('onboarding.nameHint')}
                </p>
              </div>
              <div className="relative [&_.space-y-2]:space-y-2.5">
                <UsernameField
                  id="username"
                  value={username}
                  status={usernameStatus}
                  onChange={setUsername}
                  hint={t('username.onboardingHint')}
                />
              </div>
            </>
          ) : step === 1 ? (
            <OnboardingAppearance />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{s('hint')}</p>
              <div className="space-y-4">
                {SECTIONS.map(({ id: key, icon: Icon, title, summary }) => (
                  <label
                    key={key}
                    data-section={key}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border bg-card p-4 pr-5 has-[[aria-checked=true]]:border-tone"
                  >
                    <span className="rounded-md bg-tone p-2 text-on-tone">
                      <Icon />
                    </span>
                    <span className="flex-1">
                      <strong className="text-sm">{t(title)}</strong>
                      <span className="block text-sm text-muted-foreground">
                        {t(summary)}
                      </span>
                    </span>
                    <Checkbox
                      checked={sections.includes(key)}
                      onCheckedChange={(value) =>
                        toggleSection(key, value === true)
                      }
                    />
                  </label>
                ))}
              </div>

              <p className="text-sm text-muted-foreground">{s('later')}</p>
            </>
          )}
        </fieldset>

        {save.error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {errorMessage(t, save.error)}
          </p>
        )}
        <div className="sticky bottom-0 mt-auto flex items-center gap-2 bg-background pt-7 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {step > 0 && (
            <Button
              variant="ghost"
              className="h-11 min-w-11 px-2 hover:bg-transparent"
              aria-label={t('common.back')}
              disabled={busy}
              onClick={() => {
                save.reset()
                setStep(step - 1)
              }}
            >
              <ArrowLeft className="size-5" />
            </Button>
          )}
          <Button
            className="h-11 flex-1"
            disabled={busy || (step === 0 && !valid && !save.error)}
            onClick={() => {
              if (step === 2 || save.error) finish()
              else setStep(step + 1)
            }}
          >
            {busy
              ? s('saving')
              : save.error
                ? s('retry')
                : step === 2
                  ? t('onboarding.finish')
                  : t('common.next')}
            <ArrowRight />
          </Button>
        </div>
      </div>
    </main>
  )
}
