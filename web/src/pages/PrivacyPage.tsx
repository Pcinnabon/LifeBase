import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { WelcomeHeader } from '@/auth/WelcomeHeader'
import { formatLongDate } from '@/auth/session'
import { TmdbAttribution } from '@/components/TmdbAttribution'
import { Button } from '@/components/ui/button'

const SECTIONS = [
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

/** When the policy text last changed; update it with every change of the text. */
export const POLICY_UPDATED = '2026-12-12'

/** The privacy policy, public. The operator's email comes from the build. */
export function PrivacyPage() {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('arrival')
  const navigate = useNavigate()
  const fromArrival = useLocation().state === 'arrival'
  function back() {
    if (fromArrival) void navigate(-1)
    else void navigate('/')
  }
  const contact = import.meta.env.VITE_PRIVACY_CONTACT_EMAIL
  return (
    <main className="min-h-dvh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <WelcomeHeader>
        <Button variant="ghost" onClick={back} aria-label={t('common.back')}>
          <ArrowLeft />
        </Button>
      </WelcomeHeader>
      <article className="screen-in mx-auto max-w-2xl space-y-4 px-6 pb-6 break-words hyphens-auto">
        <h1 className="font-heading text-xl font-bold">{t('privacy.title')}</h1>
        <p className="text-sm text-muted-foreground">
          {t('privacy.updated', {
            date: formatLongDate(i18n.language, `${POLICY_UPDATED}T12:00:00`),
          })}
        </p>
        <p className="leading-relaxed">{t('privacy.intro')}</p>
        {SECTIONS.map((section) => (
          <section key={section} className="space-y-2">
            <h2 className="text-lg font-semibold">
              {t(`privacy.${section}.title`)}
            </h2>
            {/* A blank line in the translation starts a new paragraph. */}
            {t(`privacy.${section}.text`)
              .split('\n\n')
              .map((paragraph) => (
                <p key={paragraph} className="leading-relaxed">
                  {paragraph}
                </p>
              ))}
          </section>
        ))}
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t('tmdb.title')}</h2>
          <TmdbAttribution />
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">
            {t('privacy.contact.title')}
          </h2>
          <p>
            {contact ? (
              <>
                {t('privacy.contact.text')}{' '}
                <a href={`mailto:${contact}`} className="underline">
                  {contact}
                </a>
              </>
            ) : (
              t('privacy.contact.notSet')
            )}
          </p>
        </section>
        {fromArrival && <Button onClick={back}>{s('start')}</Button>}
      </article>
    </main>
  )
}
