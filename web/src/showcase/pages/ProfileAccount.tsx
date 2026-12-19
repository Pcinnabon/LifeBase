import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Logo } from '@/components/Logo'
import { TmdbAttribution } from '@/components/TmdbAttribution'
import { email } from './profileDemo'
export function Account({ remove }: { remove: () => void }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('showcase', { keyPrefix: 'member' })
  const [typed, set] = useState('')
  const [expanded, show] = useState(false)
  return (
    <div className="grid gap-5">
      <p className="break-words">{t('profile.signedInAs', { email })}</p>
      <Button
        variant="destructive"
        className="h-11"
        aria-expanded={expanded}
        onClick={() => {
          show(!expanded)
          set('')
        }}
      >
        <Trash2 />
        {t('profile.deleteTitle')}
      </Button>
      {expanded && (
        <div className="grid gap-4">
          <p>{t('profile.deleteText')}</p>
          <p className="text-sm text-muted-foreground">{s('consequences')}</p>
          <label className="grid gap-2 text-sm">
            {t('profile.deleteConfirm')}
            <Input
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <Button
            className="h-11"
            variant="destructive"
            disabled={typed.trim().toLowerCase() !== email}
            onClick={remove}
          >
            {t('profile.deleteAccount')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              show(false)
              set('')
            }}
          >
            {t('common.cancel')}
          </Button>
        </div>
      )}
    </div>
  )
}
export function About({ privacy }: { privacy: () => void }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('showcase', { keyPrefix: 'member' })
  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-4">
        <Logo size={56} />
        <div>
          <strong className="font-heading text-xl">LifeBase</strong>
          <p className="text-sm text-muted-foreground">
            {s('demoDate')} · 1.0.0
          </p>
        </div>
      </div>
      <details>
        <summary className="cursor-pointer font-medium">
          {t('profile.about.whatsNew')}
        </summary>
        <p className="mt-2">{s('release')}</p>
      </details>
      <button
        onClick={privacy}
        className="flex items-center justify-between text-left font-medium"
      >
        {t('profile.about.privacy')}
        <ChevronRight />
      </button>
      <details>
        <summary className="cursor-pointer font-medium">{s('tech')}</summary>
        <p className="mt-2">{t('profile.about.website')} · 1.0.0 (demo)</p>
        <p>{t('profile.about.server')} · 1.0.0 (demo)</p>
      </details>
      <TmdbAttribution />
    </div>
  )
}
