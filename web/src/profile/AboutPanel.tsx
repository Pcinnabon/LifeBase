import {
  ArrowUpRight,
  Clapperboard,
  FileText,
  ShieldCheck,
  Star,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetHealth } from '@/api/generated'
import { Block, RowButton, RowLink } from '@/components/Block'
import { Logo } from '@/components/Logo'
import { TmdbAttribution } from '@/components/TmdbAttribution'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import type { PanelProps } from './panel'

/** The website's own build, set at build time (vite.config.ts). */
const WEBSITE_BUILD = import.meta.env.VITE_BUILD_SHA || 'dev'

/**
 * What is new, the documents, the TMDB notice the TMDB API terms require, and the
 * releases of the website and of the server (a cached website may be older). The build of
 * a release is in its tooltip.
 */
export function AboutPanel({ heading }: PanelProps) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const [tmdb, setTmdb] = useState(false)
  const health = useGetHealth()
  const changelog = import.meta.env.VITE_CHANGELOG_URL
  return (
    <>
      <Block heading={heading}>
        <p className="flex items-center gap-3 font-heading text-lg font-bold">
          <Logo size={36} />
          LifeBase
        </p>
      </Block>
      <Block rows>
        {changelog ? (
          <RowLink
            plain
            icon={Star}
            title={t('profile.about.whatsNew')}
            end={ArrowUpRight}
            to={changelog}
            target="_blank"
            rel="noreferrer"
          />
        ) : null}
        <RowLink plain icon={ShieldCheck} title={s('privacy')} to="/privacy" />
        <RowLink plain icon={FileText} title={s('terms')} to="/terms" />
        <RowButton
          plain
          icon={Clapperboard}
          title="TMDB"
          aria-haspopup="dialog"
          onClick={() => setTmdb(true)}
        />
      </Block>
      <footer
        aria-label={s('versions')}
        className="mt-auto px-4 pt-6 text-right text-sm/5 text-muted-foreground tabular-nums md:px-7"
      >
        <p title={WEBSITE_BUILD}>{s('website', { version: APP_VERSION })}</p>
        <p title={health.data?.build}>
          {health.data?.version
            ? s('server', { version: health.data.version })
            : health.isPending && !health.isPaused
              ? s('server', { version: '…' })
              : s('noServer')}
        </p>
      </footer>
      <Dialog open={tmdb} onOpenChange={setTmdb}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>TMDB</DialogTitle>
          <TmdbAttribution />
          <DialogFooter>
            <Button onClick={() => setTmdb(false)}>{t('common.close')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
