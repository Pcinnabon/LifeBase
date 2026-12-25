import { ArrowLeft, ArrowRight, LogOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation } from 'react-router'
import {
  DefaultAvatar,
  ErrorCode,
  type Locale,
  type ProfileUpdate,
  type Section,
  type UserResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { Entry, Opening } from '@/auth/Entry'
import {
  useCurrentUserQuery,
  useSaveProfile,
  useSignOutAndLeave,
} from '@/auth/session'
import { Door } from '@/auth/WelcomeDoor'
import { Field } from '@/components/Field'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { SectionName } from '@/components/SectionName'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { errorMessage } from '@/i18n/errors'
import { isSupportedLocale } from '@/i18n/locale'
import { DISPLAY_NAME_MAX_LENGTH, normalizeUsername } from '@/profile/limits'
import {
  clearSetupDraft,
  loadSetupDraft,
  saveSetupDraft,
} from '@/profile/setupDraft'
import { LanguageChoices, ThemeChoices } from '@/profile/Appearance'
import { UsernameField } from '@/profile/UsernameField'
import { useUsernameStatus } from '@/profile/usernameStatus'
import { SECTIONS } from '@/sections'
import { useTheme } from '@/theme/useTheme'
import { markFirstVisit } from './HomeVisit'

const TITLES = ['welcome', 'lookTitle', 'sectionsTitle'] as const
const LAST = TITLES.length - 1

/** Who may see the first run: signed-in users who have not finished it yet. */
export function OnboardingRoute() {
  const { data: user, isPending } = useCurrentUserQuery()
  const state: unknown = useLocation().state
  // The profile says "finished" as soon as it is saved; the last page still follows.
  const [finishing, setFinishing] = useState(false)
  if (isPending) return <Opening />
  // The gate decides: the welcome screen, a page that did not load or the portal.
  if (!user || user.deletion_scheduled_at) {
    return <Navigate to="/" state={state} replace />
  }
  if (user.onboarding_completed_at) {
    return finishing ? <Ready /> : <Navigate to="/" state={state} replace />
  }
  return <OnboardingPage user={user} onFinish={() => setFinishing(true)} />
}

/** The end of the first run. */
function Ready() {
  const { t } = useTranslation()
  const state: unknown = useLocation().state
  return (
    <Entry start={null}>
      <article className="screen-in my-auto grid w-full grid-cols-[minmax(0,1fr)] justify-items-center gap-4 pb-10 text-center md:mx-auto md:max-w-220 md:grid-cols-[1.15fr_1fr] md:items-center md:justify-items-start md:gap-14 md:text-left">
        <div className="w-85 max-w-full md:w-full">
          <Door ready />
        </div>
        <div className="grid w-full gap-4">
          <h1 className="text-xl/6.5 font-bold text-balance md:text-[1.75rem]/8.5">
            {t('onboarding.done')}
          </h1>
          <p className="text-sm/5 text-muted-foreground">
            {t('onboarding.doneText')}
          </p>
          <Button asChild className="mt-4">
            {/* The state may hold an invitation to show over Today. */}
            <Link to="/" state={state} replace>
              {t('nav.today')}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </article>
    </Entry>
  )
}

/** Signing out in the middle: the answers go with it, so it asks first. */
function Leave({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation()
  const signOut = useSignOutAndLeave()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-3"
          aria-label={t('auth.signOut')}
          disabled={disabled}
        >
          <LogOut />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('onboarding.leaveTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('onboarding.leaveText')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="default">
            {t('onboarding.stay')}
          </AlertDialogCancel>
          <Button
            variant="destructive"
            pending={signOut.isPending}
            onClick={() => signOut.mutate({ data: null })}
          >
            {t('auth.signOut')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * The first run in three short steps: name and nickname, language and theme, sections.
 * Everything can be changed later in the profile. Language and theme apply at once; the
 * profile is saved at the end, and until then the answers are kept on the device.
 */
function OnboardingPage({
  user,
  onFinish,
}: {
  user: UserResponse
  onFinish: () => void
}) {
  const { t, i18n } = useTranslation()
  const { mode } = useTheme()
  const [draft] = useState(() => loadSetupDraft(user.id))
  const [resumed, setResumed] = useState(draft !== null)
  const [step, setStep] = useState(draft?.step ?? 0)
  const [name, setName] = useState(draft?.name ?? user.display_name)
  const [username, setUsername] = useState(draft?.username ?? user.username)
  const [sections, setSections] = useState<Section[]>(
    draft?.sections ?? user.enabled_sections,
  )
  // A nickname that someone took while the first run was going on.
  const [lost, setLost] = useState<string | null>(null)
  const [avatar] = useState(() => {
    if (user.default_avatar || user.avatar_url) return null
    const choices = Object.values(DefaultAvatar)
    return choices[Math.floor(Math.random() * choices.length)]
  })
  const { status, recheck } = useUsernameStatus(username, user.username)
  const save = useSaveProfile()
  const busy = save.isPending
  const heading = useRef<HTMLHeadingElement>(null)
  const nickname = normalizeUsername(username)
  const taken = lost === nickname
  const unchecked = status === 'offline' || status === 'failed'

  const touched = useRef(false)
  useEffect(() => {
    if (touched.current) {
      saveSetupDraft(user.id, { step, name, username, sections })
    }
  }, [user.id, step, name, username, sections])
  /** An answer or a step has changed: from now on there is a draft. */
  const touch = () => {
    touched.current = true
    setResumed(false)
    save.reset()
  }

  const go = (next: number) => {
    touch()
    setStep(next)
    if (!name.trim()) setName(user.display_name)
    window.scrollTo(0, 0)
    // The new step is read out from its heading.
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  const finish = () => {
    const locale: Locale = isSupportedLocale(i18n.language)
      ? i18n.language
      : user.locale
    const changes: ProfileUpdate = {
      display_name: name.trim() || user.display_name,
      locale,
      theme: mode,
      enabled_sections: sections,
      onboarding_completed: true,
    }
    if (nickname !== user.username) changes.username = nickname
    if (avatar) changes.default_avatar = avatar
    onFinish()
    save.mutate(
      { data: changes },
      {
        onSuccess: () => {
          markFirstVisit(user.id)
          clearSetupDraft()
        },
        onError: (error) => {
          if (
            error instanceof ApiError &&
            error.code === ErrorCode.username_taken
          ) {
            setLost(nickname)
            go(0)
          }
        },
      },
    )
  }

  const next = () => {
    if (step === 0 && unchecked) recheck()
    else if (step === LAST) finish()
    else go(step + 1)
  }
  const problem = !save.error
    ? null
    : save.error instanceof ApiError
      ? save.error.status < 500
        ? errorMessage(t, save.error)
        : t('onboarding.failed')
      : t('onboarding.offline')

  return (
    <Entry end={<Leave disabled={busy} />}>
      <div className="mx-auto mt-4 flex w-full max-w-112 flex-1 flex-col md:mt-9">
        <p className="text-sm/5 text-muted-foreground">
          {t('onboarding.step', { current: step + 1, total: TITLES.length })}
          {resumed ? ` · ${t('onboarding.resumed')}` : null}
        </p>
        <div className="mt-4 mb-8 flex gap-2" aria-hidden="true">
          {TITLES.map((key, index) => (
            <span
              key={key}
              className={`h-1 flex-1 rounded-full transition-colors duration-(--duration-base) ${
                index <= step ? 'bg-tone' : 'bg-(--outline-variant)'
              }`}
            />
          ))}
        </div>
        <fieldset
          key={step}
          disabled={busy}
          className="screen-in grid min-w-0 gap-7"
        >
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-xl/6.5 font-bold text-balance outline-none md:text-[1.375rem]/7"
          >
            {t(`onboarding.${TITLES[step] ?? 'welcome'}`)}
          </h1>
          {step === 0 ? (
            <>
              <Field
                id="display-name"
                label={t('profile.displayName')}
                hint={t('onboarding.nameHint')}
                value={name}
                maxLength={DISPLAY_NAME_MAX_LENGTH}
                autoComplete="off"
                onChange={(event) => {
                  touch()
                  setName(event.target.value)
                }}
              />
              <UsernameField
                id="username"
                value={username}
                status={status}
                hint={t('username.onboardingHint')}
                problem={taken ? t('username.conflict') : undefined}
                onChange={(value) => {
                  touch()
                  setUsername(value)
                }}
              />
            </>
          ) : step === 1 ? (
            <>
              <div className="space-y-3">
                <p>{t('language.label')}</p>
                <LanguageChoices />
              </div>
              <div className="space-y-3">
                <p>{t('theme.label')}</p>
                <ThemeChoices />
              </div>
            </>
          ) : (
            <>
              <p className="text-sm/5 text-muted-foreground">
                {t('onboarding.choose')}
              </p>
              <div className="-mx-3 grid gap-2">
                {SECTIONS.map((section) => {
                  const { id, icon: Icon, summary } = section
                  return (
                    <label
                      key={id}
                      data-section={id}
                      className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-4 transition-colors duration-(--duration-fast) has-[[aria-checked=true]]:bg-card"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tone text-on-tone">
                        <Icon aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <SectionName section={section} className="text-sm/5" />
                        <span className="block text-sm/5 text-muted-foreground">
                          {t(summary)}
                        </span>
                      </span>
                      <Checkbox
                        className="mr-1.5"
                        checked={sections.includes(id)}
                        onCheckedChange={(on) => {
                          touch()
                          setSections((current) =>
                            on === true
                              ? [...current, id]
                              : current.filter((item) => item !== id),
                          )
                        }}
                      />
                    </label>
                  )
                })}
              </div>
              <p className="text-sm/5 text-muted-foreground">
                {t('onboarding.later')}
              </p>
            </>
          )}
          {problem && step === LAST ? (
            <p role="alert" className="text-sm/5 text-destructive">
              {problem}
            </p>
          ) : null}
        </fieldset>
        <footer className="sticky bottom-0 -mb-7 mt-auto flex gap-2 bg-background pt-7 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {step > 0 ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('common.back')}
              disabled={busy}
              onClick={() => go(step - 1)}
            >
              <ArrowLeft />
            </Button>
          ) : null}
          <Button
            className="flex-1"
            pending={busy}
            disabled={
              step === 0 &&
              (taken ||
                !['current', 'available', 'offline', 'failed'].includes(status))
            }
            onClick={next}
          >
            {busy ? (
              t('common.saving')
            ) : step === 0 && unchecked ? (
              t('network.refresh')
            ) : problem && step === LAST ? (
              t('common.retry')
            ) : (
              <>
                {step === LAST ? t('onboarding.finish') : t('common.next')}
                <ArrowRight />
              </>
            )}
          </Button>
        </footer>
      </div>
    </Entry>
  )
}
