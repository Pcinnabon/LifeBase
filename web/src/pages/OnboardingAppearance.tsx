import { Monitor, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Locale } from '@/api/generated'
import { Choices } from '@/components/Choices'
import { nativeLanguageName, SUPPORTED_LOCALES } from '@/i18n/locale'
import { THEME_MODES, type ThemeMode } from '@/theme/theme'
import { useTheme } from '@/theme/useTheme'

const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon }

/** The language and the theme: in the first run and in the profile. */
export function OnboardingAppearance({
  onLocale,
  onTheme,
  disabled,
}: {
  onLocale?: (locale: Locale) => void
  onTheme?: (theme: ThemeMode) => void
  disabled?: boolean
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('arrival')
  const { mode, setMode } = useTheme()
  return (
    <>
      <div className="space-y-3">
        <p>{t('language.label')}</p>
        <Choices
          label={t('language.label')}
          options={SUPPORTED_LOCALES.map((locale) => ({
            value: locale,
            label: nativeLanguageName(t, locale),
          }))}
          value={SUPPORTED_LOCALES.find((locale) => locale === i18n.language)}
          disabled={disabled}
          onChange={(locale) =>
            onLocale ? onLocale(locale) : void i18n.changeLanguage(locale)
          }
        />
      </div>
      <div className="space-y-3">
        <p>{t('theme.label')}</p>
        <Choices
          label={t('theme.label')}
          // "As in the system" is longer than the other two names.
          className="auto-cols-auto grid-cols-[1.25fr_1fr_1fr]"
          options={THEME_MODES.map((option) => ({
            value: option,
            label: option === 'system' ? s('system') : t(`theme.${option}`),
            icon: THEME_ICONS[option],
          }))}
          value={mode}
          disabled={disabled}
          onChange={onTheme ?? setMode}
        />
      </div>
    </>
  )
}
