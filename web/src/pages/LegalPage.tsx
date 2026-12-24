import { ArrowLeft } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { Brand, Entry } from '@/auth/Entry'
import { formatLongDate } from '@/auth/session'
import { TmdbAttribution } from '@/components/TmdbAttribution'
import { Button } from '@/components/ui/button'

const POLICY = [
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

const TERMS = [
  'about',
  'access',
  'account',
  'shared',
  'rules',
  'health',
  'films',
  'data',
  'service',
  'changes',
] as const

/** When a text last changed; update the date with every change of the text. */
export const POLICY_UPDATED = '2026-12-24'
export const TERMS_UPDATED = '2026-12-24'

function Chapter({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h2 className="mt-4.5 text-lg/5.5 font-bold">{title}</h2>
      {children}
    </section>
  )
}

/** A blank line in the translation starts a new paragraph. */
function Paragraphs({ text }: { text: string }) {
  return text
    .split('\n\n')
    .map((paragraph) => <p key={paragraph}>{paragraph}</p>)
}

/** A public document. The operator's email comes from the build. */
function LegalPage({
  title,
  updated,
  intro,
  contact,
  children,
}: {
  title: string
  updated: string
  intro: string
  contact: { title: string; text: string; notSet: string }
  children: ReactNode
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  // The first page of the visit has nothing to go back to.
  const first = useLocation().key === 'default'
  const back = (
    <Button
      variant="ghost"
      className="-ml-2 px-2"
      onClick={() => void (first ? navigate('/') : navigate(-1))}
    >
      <ArrowLeft />
      {t('common.back')}
    </Button>
  )
  useEffect(() => window.scrollTo(0, 0), [])
  const email = import.meta.env.VITE_PRIVACY_CONTACT_EMAIL
  return (
    <Entry start={back} end={<Brand />}>
      <article className="screen-in mx-auto my-6 grid w-full max-w-180 gap-2.5 text-[0.9375rem]/6 break-words text-muted-foreground [&_:is(h1,h2)]:text-foreground">
        <h1 className="mb-2 text-[1.375rem]/7 font-bold text-balance md:text-[1.75rem]/8.5">
          {title}
        </h1>
        <p>{updated}</p>
        <p>{intro}</p>
        {children}
        <Chapter title={contact.title}>
          <p>
            {email ? (
              <>
                {contact.text}{' '}
                <a
                  href={`mailto:${email}`}
                  className="text-foreground underline"
                >
                  {email}
                </a>
              </>
            ) : (
              contact.notSet
            )}
          </p>
        </Chapter>
        <div className="mt-4">{back}</div>
      </article>
    </Entry>
  )
}

/** The privacy policy. */
export function PrivacyPage() {
  const { t, i18n } = useTranslation()
  return (
    <LegalPage
      title={t('privacy.title')}
      updated={t('privacy.updated', {
        date: formatLongDate(i18n.language, `${POLICY_UPDATED}T12:00:00`),
      })}
      intro={t('privacy.intro')}
      contact={t('privacy.contact', { returnObjects: true })}
    >
      {POLICY.map((key) => (
        <Chapter key={key} title={t(`privacy.${key}.title`)}>
          <Paragraphs text={t(`privacy.${key}.text`)} />
        </Chapter>
      ))}
      <Chapter title={t('tmdb.title')}>
        <TmdbAttribution />
      </Chapter>
    </LegalPage>
  )
}

/** The terms of use. */
export function TermsPage() {
  const { t, i18n } = useTranslation()
  return (
    <LegalPage
      title={t('terms.title')}
      updated={t('terms.updated', {
        date: formatLongDate(i18n.language, `${TERMS_UPDATED}T12:00:00`),
      })}
      intro={t('terms.intro')}
      contact={t('terms.contact', { returnObjects: true })}
    >
      {TERMS.map((key) => (
        <Chapter key={key} title={t(`terms.${key}.title`)}>
          <Paragraphs text={t(`terms.${key}.text`)} />
        </Chapter>
      ))}
    </LegalPage>
  )
}
