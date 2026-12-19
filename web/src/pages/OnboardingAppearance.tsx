import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { nativeLanguageName, SUPPORTED_LOCALES } from '@/i18n/locale'
import type { Locale } from '@/api/generated'
import { THEME_MODES, type ThemeMode } from '@/theme/theme'
import { useTheme } from '@/theme/useTheme'

const themes = { system: Monitor, light: Sun, dark: Moon }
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
        <div className="flex gap-2">
          {SUPPORTED_LOCALES.map((l) => (
            <Button
              key={l}
              variant={i18n.language === l ? 'secondary' : 'outline'}
              className="h-12 flex-1"
              aria-pressed={i18n.language === l}
              disabled={disabled}
              onClick={() =>
                onLocale ? onLocale(l) : void i18n.changeLanguage(l)
              }
            >
              {nativeLanguageName(t, l)}
              {i18n.language === l && <Check />}
            </Button>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <p>{t('theme.label')}</p>
        <div
          data-theme-choices=""
          className="grid grid-cols-[1.2fr_1fr_1fr] gap-2"
        >
          {THEME_MODES.map((m) => {
            const Icon = themes[m]
            return (
              <Button
                key={m}
                className="h-12 min-w-0 gap-1 px-1"
                aria-pressed={mode === m}
                variant={mode === m ? 'secondary' : 'outline'}
                disabled={disabled}
                onClick={() => (onTheme ?? setMode)(m)}
              >
                <Icon className="hidden @[400px]:block" />
                <span className="truncate">
                  {m === 'system' ? s('system') : t(`theme.${m}`)}
                </span>
              </Button>
            )
          })}
        </div>
      </div>
    </>
  )
}
