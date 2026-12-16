import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useGetHealth } from '@/api/generated'
import { TmdbAttribution } from '@/components/TmdbAttribution'

/** The website's own release, set at build time (vite.config.ts). */
const WEBSITE_VERSION = APP_VERSION
const WEBSITE_BUILD = import.meta.env.VITE_BUILD_SHA || 'dev'

function Release({
  label,
  version,
  build,
}: {
  label: string
  version: string
  build: string
}) {
  const { t } = useTranslation()
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular-nums">
        {t('profile.about.release', { version, build })}
      </dd>
    </div>
  )
}

/**
 * "About the app" at the bottom of the profile: the website's and the server's release
 * (a cached website older than the server shows here), what changed, the privacy
 * policy and the TMDB notice the TMDB API terms require.
 */
export function AboutCard() {
  const { t } = useTranslation()
  const health = useGetHealth()
  // A server of a release before versions (#188) answers without them: unknown.
  const server = health.data?.version ? health.data : undefined
  const changelog = import.meta.env.VITE_CHANGELOG_URL
  const differs =
    server !== undefined &&
    (server.version !== WEBSITE_VERSION ||
      (server.build !== WEBSITE_BUILD && WEBSITE_BUILD !== 'dev'))
  return (
    <footer
      aria-labelledby="about-title"
      className="space-y-4 border-t pt-4 text-sm"
    >
      <h2 id="about-title" className="font-medium">
        {t('profile.about.title')}
      </h2>
      <dl className="space-y-1">
        <Release
          label={t('profile.about.website')}
          version={WEBSITE_VERSION}
          build={WEBSITE_BUILD}
        />
        {server ? (
          <Release
            label={t('profile.about.server')}
            version={server.version}
            build={server.build}
          />
        ) : (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">
              {t('profile.about.server')}
            </dt>
            <dd>
              {health.isError || health.data ? t('profile.about.unknown') : '…'}
            </dd>
          </div>
        )}
      </dl>
      {differs ? (
        <p className="text-muted-foreground">{t('profile.about.differs')}</p>
      ) : null}
      <ul className="space-y-1">
        {changelog ? (
          <li>
            <a
              href={changelog}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
            >
              {t('profile.about.whatsNew')}
            </a>
          </li>
        ) : null}
        <li>
          <Link to="/privacy" className="underline underline-offset-4">
            {t('profile.about.privacy')}
          </Link>
        </li>
      </ul>
      <section className="space-y-2">
        <h3 className="font-medium">{t('tmdb.title')}</h3>
        <TmdbAttribution />
      </section>
    </footer>
  )
}
