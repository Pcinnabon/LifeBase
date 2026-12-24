import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Monitor, Moon, Sun } from 'lucide-react'
import { Choices } from '@/components/Choices'
import { nativeLanguageName, SUPPORTED_LOCALES } from '@/i18n/locale'
import { THEME_MODES } from '@/theme/theme'
import { useSettings } from '../settings'
const themes = { system: Monitor, light: Sun, dark: Moon }
export function AppearanceChoices({ num }: { num: (id: string) => ReactNode }) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('showcase')
  const { theme, set } = useSettings()
  return (
    <>
      <div className="space-y-3">
        <p>
          {num('O2.1')}
          {t('language.label')}
        </p>
        <Choices
          label={t('language.label')}
          options={SUPPORTED_LOCALES.map((locale) => ({
            value: locale,
            label: nativeLanguageName(t, locale),
          }))}
          value={SUPPORTED_LOCALES.find((locale) => locale === i18n.language)}
          onChange={(locale) => set('lang', locale)}
        />
      </div>
      <div className="space-y-3">
        <p>
          {num('O2.2')}
          {t('theme.label')}
        </p>
        <div data-theme-choices="">
          <Choices
            label={t('theme.label')}
            className="auto-cols-auto grid-cols-[1.25fr_1fr_1fr]"
            options={THEME_MODES.map((option) => ({
              value: option,
              label:
                option === 'system' ? s('setup.system') : t(`theme.${option}`),
              icon: themes[option],
            }))}
            value={theme}
            onChange={(option) => set('theme', option)}
          />
        </div>
      </div>
    </>
  )
}
