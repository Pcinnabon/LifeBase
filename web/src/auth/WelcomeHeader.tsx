import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
export function WelcomeHeader({ children }: { children?: ReactNode }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language === 'ru' ? 'en' : 'ru'
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 px-6">
      {children}
      <Logo size={28} />
      <span className="mr-auto font-heading font-bold">LifeBase</span>
      <Button variant="ghost" onClick={() => void i18n.changeLanguage(lang)}>
        {t('language.native', { lng: lang })}
      </Button>
    </header>
  )
}
