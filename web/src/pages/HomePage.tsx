import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useCurrentUser } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { enabledSections } from '@/sections'

/** The summary: one card per enabled section, with today's workouts on the workouts card. */
export function HomePage() {
  const { t } = useTranslation()
  const sections = enabledSections(useCurrentUser().enabled_sections)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t('home.title')}</h1>
        <p className="text-muted-foreground">{t('app.tagline')}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.length === 0 ? (
          <Card className="sm:col-span-2 lg:col-span-3">
            <CardHeader>
              <CardTitle>{t('home.emptyTitle')}</CardTitle>
              <CardDescription>{t('home.emptyText')}</CardDescription>
              <div className="pt-2">
                <Button asChild variant="outline">
                  <Link to="/profile">{t('home.openProfile')}</Link>
                </Button>
              </div>
            </CardHeader>
          </Card>
        ) : null}
        {sections.map((section) => {
          const { icon: Icon, HomeSummary } = section
          return (
            <Link
              key={section.id}
              data-section={section.id}
              to={section.path}
              className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Card className="h-full transition-colors hover:bg-accent/40">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Icon className="size-5" />
                    {t(section.title)}
                  </CardTitle>
                  <CardDescription>{t(section.summary)}</CardDescription>
                </CardHeader>
                {HomeSummary ? (
                  <CardContent>
                    <HomeSummary />
                  </CardContent>
                ) : null}
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
