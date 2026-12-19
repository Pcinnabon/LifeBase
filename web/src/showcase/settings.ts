import * as React from 'react'
import { useSearchParams } from 'react-router'
import i18n from 'i18next'
import { isSupportedLocale } from '@/i18n/locale'
import {
  applyTheme,
  isDark,
  onSystemThemeChange,
  systemPrefersDark,
  THEME_MODES,
  type ThemeMode,
} from '@/theme/theme'

/*
 * The showcase's settings live in the address (after #/page?...), so a link opens the
 * same view and the frames of "side by side" get theirs: language, theme, width, view
 * and the motion scale. `frame=1` is a page inside a frame: content only, no menu.
 */

export const WIDTHS = ['desktop', 'phone'] as const
export type Width = (typeof WIDTHS)[number]
export const VIEWS = ['single', 'side'] as const
export type View = (typeof VIEWS)[number]

/** The phone frame's width: an ordinary phone held upright. */
export const PHONE_WIDTH = 390

function oneOf<T extends string>(
  options: readonly T[],
  value: string | null,
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback
}

/**
 * The motion scale: 0 turns motion off (screenshots), up to 3 slows it down. Null when
 * not chosen, so the system's "reduce motion" still applies.
 */
function parseScale(value: string | null): number | null {
  const n = Number(value)
  return value !== null &&
    value !== '' &&
    Number.isFinite(n) &&
    n >= 0 &&
    n <= 3
    ? n
    : null
}

export function useSettings() {
  const [params, setParams] = useSearchParams()
  const lang = params.get('lang')
  const set = React.useCallback(
    (key: string, value: string) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.set(key, value)
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )
  return {
    full: params.get('full') === '1',
    params,
    set,
    lang: lang !== null && isSupportedLocale(lang) ? lang : null,
    theme: oneOf<ThemeMode>(THEME_MODES, params.get('theme'), 'system'),
    width: oneOf<Width>(WIDTHS, params.get('width'), 'desktop'),
    view: oneOf<View>(VIEWS, params.get('view'), 'single'),
    scale: parseScale(params.get('scale')),
    frame: params.get('frame') === '1',
  }
}

export type Settings = ReturnType<typeof useSettings>

/** Whether the page shows the dark theme: chosen, or the system's. */
export function useDark(theme: ThemeMode): boolean {
  const [prefersDark, setPrefersDark] = React.useState(systemPrefersDark)
  React.useEffect(
    () => onSystemThemeChange(() => setPrefersDark(systemPrefersDark())),
    [],
  )
  return isDark(theme, prefersDark)
}

/** Applies the language, the theme and the motion scale to the page. */
export function useApplySettings({ lang, theme, scale }: Settings): boolean {
  const dark = useDark(theme)
  React.useEffect(() => {
    if (lang !== null && i18n.language !== lang) {
      void i18n.changeLanguage(lang)
    }
  }, [lang])
  React.useEffect(() => {
    applyTheme(document.documentElement, dark)
  }, [dark])
  React.useEffect(() => {
    const style = document.documentElement.style
    if (scale === null) {
      style.removeProperty('--motion-scale')
    } else {
      style.setProperty('--motion-scale', String(scale))
    }
  }, [scale])
  return dark
}
