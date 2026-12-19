import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
        <div className="flex gap-2">
          {SUPPORTED_LOCALES.map((l) => (
            <Button
              key={l}
              variant={i18n.language === l ? 'secondary' : 'outline'}
              className="h-12 flex-1"
              aria-pressed={i18n.language === l}
              onClick={() => set('lang', l)}
            >
              {nativeLanguageName(t, l)}
              {i18n.language === l && <Check />}
            </Button>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <p>
          {num('O2.2')}
          {t('theme.label')}
        </p>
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
                aria-pressed={theme === m}
                variant={theme === m ? 'secondary' : 'outline'}
                onClick={() => set('theme', m)}
              >
                <Icon className="hidden @[400px]:block" />
                <span className="truncate">
                  {m === 'system' ? s('setup.system') : t(`theme.${m}`)}
                </span>
              </Button>
            )
          })}
        </div>
      </div>
    </>
  )
}
