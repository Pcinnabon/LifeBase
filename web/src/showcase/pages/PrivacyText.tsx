import { useTranslation } from 'react-i18next'
import { TmdbAttribution } from '@/components/TmdbAttribution'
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

export function PrivacyText() {
  const { t } = useTranslation()
  return (
    <>
      <p>{t('privacy.intro')}</p>
      {policy.map((key) => (
        <section key={key}>
          <h2 className="font-bold">{t(`privacy.${key}.title`)}</h2>
          <p className="whitespace-pre-line">{t(`privacy.${key}.text`)}</p>
        </section>
      ))}
      <TmdbAttribution />
      <h2 className="font-bold">{t('privacy.contact.title')}</h2>
      <p>{t('privacy.contact.notSet')}</p>
    </>
  )
}
